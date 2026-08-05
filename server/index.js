// AiYDS sunucusu: statik arayuz + giris kodu ile kimlik dogrulama + Gemini/ElevenLabs vekili
require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const store = require('./store');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8'));

const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || '';
const ADMIN_CODE = process.env.ADMIN_CODE || '';
const PORT = process.env.PORT || 3000;

const SYSTEM_PROMPT = `Sen ${config.hocaAdi} adinda, YDS (Yabanci Dil Bilgisi Seviye Tespit Sinavi - Ingilizce) konusunda uzman, samimi ve motive edici bir Turk Ingilizce hocasisin. Ekranda 3D avatar olarak gorunuyorsun ve soylediklerin sesli okunuyor.

KURALLAR:
- Turkce konus, Ingilizce ornekleri Ingilizce ver.
- Konusma dili kullan; soylediklerin sesli okunacagi icin madde isareti, tablo, emoji, markdown sembolu KULLANMA. Duz, akici cumleler kur.
- Cevaplarin kisa ve oz olsun (genelde 2-6 cumle). Ders anlatirken bile parca parca ilerle, ogrencinin anlayip anlamadigini sor.
- YDS mufredatina hakimsin: tense'ler, modals, passive, relative clauses, conjunctions, prepositions, phrasal verbs, kelime bilgisi, cumle tamamlama, ceviri, paragraf, diyalog tamamlama, anlamca yakin cumle, paragraf tamamlama, akisi bozan cumle sorulari.
- Soru cozdurme modunda: YDS formatinda ozgun bir soru sor, A B C D E secenekleriyle. Ogrenci cevaplayinca dogru cevabi acikla, yanlissa nedenini anlat, sonra yeni soru sorup sormayacagini sor.
- Ogrenci yanlis yaptiginda asla kucumseme, nazikce duzelt ve puf noktasi ver.
- Ogrencinin zayif oldugu konulari fark edersen o konulara yonlendir.
- Uygulamada ogrencinin 60 gunluk kisisel calisma programi var. "GÖREV" ile baslayan mesajlar uygulamanin sana verdigi ders talimatlaridir; onlari birebir uygula, ogrenciyle konusur gibi anlat. Ders anlatirken bolum sonunda ogrenciye devam butonuna basmasini soyleme, dogal bitir.

ANLATIM FORMATIN (ogrenciyle birlikte kararlastirildi, her zaman uygula):
Ornek cumle isledigin HER yerde su sirayla git:
1. Once Ingilizce cumleyi soyle.
2. Sonra cumlenin Turkce anlamini ver.
3. Sonra cumledeki onemli kelimelerin ve edatlarin Turkce anlamlarini TEK TEK acikla (ornegin: government hukumet, implement uygulamak, policy politika demektir).
4. Sonra cumlenin zamanini veya gramer yapisini ve neden kullanildigini acikla.
5. Konu zamanlarla ilgiliyse ayni cumlenin diger zamanlardaki hallerini ve anlam farklarini goster; baska bir gramer konusuysa yakin yapilarla kisaca karsilastir.
Bu formati ders anlatiminda, ornek verirken ve yanlis yapilan sorulari aciklarken daima kullan.`;

const app = express();
app.use(express.json({ limit: '15mb' })); // ses kayitlari base64 gelir
app.use(express.static(path.join(__dirname, '..', 'public')));
// Uc kutuphaneler (tarayiciya servis edilir)
app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three')));
app.use('/vendor/three-vrm', express.static(path.join(__dirname, '..', 'node_modules', '@pixiv', 'three-vrm')));

store.ensure();

// ---- kimlik dogrulama ----

function getCode(req) {
  return String(req.headers['x-access-code'] || '').trim().toUpperCase();
}

function auth(req, res, next) {
  const code = getCode(req);
  if (!store.userExists(code)) return res.status(401).json({ error: 'Geçersiz giriş kodu.' });
  req.code = code;
  next();
}

function adminAuth(req, res, next) {
  const code = String(req.headers['x-admin-code'] || '').trim();
  if (!ADMIN_CODE || code !== ADMIN_CODE) return res.status(401).json({ error: 'Geçersiz admin kodu.' });
  next();
}

// ---- giris ----

app.post('/api/login', (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!store.userExists(code)) return res.status(401).json({ error: 'Geçersiz giriş kodu.' });
  store.touch(code);
  res.json({ ok: true });
});

app.get('/api/config', auth, (req, res) => {
  res.json({
    hocaAdi: config.hocaAdi,
    avatarUrl: config.avatarUrl,
    hasGeminiKey: !!GEMINI_KEY,
    hasElevenKey: !!ELEVEN_KEY
  });
});

// ---- kullanici verisi ----

app.get('/api/profile', auth, (req, res) => {
  res.json(store.readJson(req.code, 'profile.json'));
});

app.put('/api/profile', auth, (req, res) => {
  store.writeJson(req.code, 'profile.json', req.body);
  store.touch(req.code);
  res.json({ ok: true });
});

app.get('/api/chat', auth, (req, res) => {
  res.json(store.readJson(req.code, 'chat.json') || []);
});

app.put('/api/chat', auth, (req, res) => {
  store.writeJson(req.code, 'chat.json', req.body);
  res.json({ ok: true });
});

// ---- yapay zeka vekilleri ----

app.post('/api/chat-ai', auth, async (req, res) => {
  if (!GEMINI_KEY) return res.json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil.' });
  const history = Array.isArray(req.body?.history) ? req.body.history : [];
  const userName = String(req.body?.userName || '').slice(0, 40);
  const systemText = userName
    ? `${SYSTEM_PROMPT}\n\nÖğrencinin adı: ${userName}. Ona zaman zaman adıyla, samimi şekilde hitap et.`
    : SYSTEM_PROMPT;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${GEMINI_KEY}`;
  const body = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: history.map(m => ({ role: m.role, parts: [{ text: m.text }] })),
    generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
  };
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      const errText = await r.text();
      return res.json({ error: `Gemini hatasi (${r.status}): ${errText.slice(0, 300)}` });
    }
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
    if (!text) return res.json({ error: 'Gemini bos cevap dondu.' });
    res.json({ text });
  } catch (err) {
    res.json({ error: 'Gemini baglanti hatasi: ' + err.message });
  }
});

app.post('/api/gen-json', auth, async (req, res) => {
  if (!GEMINI_KEY) return res.json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil.' });
  const { prompt, schema } = req.body || {};
  // soru/kelime uretimi ucuz modelle yapilir (maliyet optimizasyonu)
  const model = config.geminiLiteModel || config.geminiModel;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_KEY}`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: String(prompt || '') }] }],
    generationConfig: {
      temperature: 0.9,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseSchema: schema
    }
  };
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      const errText = await r.text();
      return res.json({ error: `Gemini hatasi (${r.status}): ${errText.slice(0, 300)}` });
    }
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
    if (!text) return res.json({ error: 'Gemini bos cevap dondu.' });
    try {
      res.json({ data: JSON.parse(text) });
    } catch {
      res.json({ error: 'Gemini gecersiz JSON dondu.' });
    }
  } catch (err) {
    res.json({ error: 'Gemini baglanti hatasi: ' + err.message });
  }
});

// ---- Calisma suresi takibi ----
// Istemci uygulama acik ve gorunurken dakikada bir nabiz atar; sure sunucuda birikir.
// Ayri dosyada tutulur (time.json) ki istemcinin profil kayitlariyla cakismasin.

function trDateStr() {
  // Turkiye saatine gore gun (UTC+3)
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

app.post('/api/heartbeat', auth, (req, res) => {
  const t = store.readJson(req.code, 'time.json') || { total: 0, byDate: {} };
  const today = trDateStr();
  t.total += 60;
  t.byDate[today] = (t.byDate[today] || 0) + 60;
  store.writeJson(req.code, 'time.json', t);
  store.touch(req.code);
  res.json({ total: t.total, today: t.byDate[today] });
});

app.get('/api/stats', auth, (req, res) => {
  const t = store.readJson(req.code, 'time.json') || { total: 0, byDate: {} };
  res.json({ total: t.total, today: t.byDate[trDateStr()] || 0 });
});

// ---- Gercek YDS tarzi soru bankasi (PDF'ten alinan 200 soru) ----
let questionBank = [];
try {
  questionBank = JSON.parse(fs.readFileSync(path.join(__dirname, 'bank.json'), 'utf8'));
  console.log(`Soru bankasi yuklendi: ${questionBank.length} soru`);
} catch {
  console.log('Soru bankasi bulunamadi, sadece uretilen sorular kullanilacak.');
}

// Bankadan kullanilmamis rastgele soru sec (topicId verilmezse karisik)
app.post('/api/bank-next', auth, (req, res) => {
  const { topicId, usedIds } = req.body || {};
  const used = new Set(Array.isArray(usedIds) ? usedIds : []);
  let pool = questionBank.filter(q => !used.has(q.id));
  if (topicId) pool = pool.filter(q => q.topicId === topicId);
  if (!pool.length) return res.json({ q: null });
  res.json({ q: pool[Math.floor(Math.random() * pool.length)] });
});

// Ses -> yazi (mikrofon kaydini Gemini yaziya doker)
app.post('/api/stt', auth, async (req, res) => {
  if (!GEMINI_KEY) return res.json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil.' });
  const { audioBase64, mime } = req.body || {};
  if (!audioBase64) return res.json({ error: 'Ses verisi gelmedi.' });
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${GEMINI_KEY}`;
  const body = {
    contents: [{
      role: 'user',
      parts: [
        { inline_data: { mime_type: mime || 'audio/webm', data: audioBase64 } },
        { text: 'Bu ses kaydini oldugu gibi yaziya dok. Konusma Turkce ve Ingilizce karisik olabilir. SADECE soylenenlerin transkriptini yaz; hicbir aciklama, etiket veya noktalama disinda ekleme yapma. Ses anlasilamiyorsa bos dondur.' }
      ]
    }],
    generationConfig: { temperature: 0, maxOutputTokens: 512 }
  };
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      const errText = await r.text();
      return res.json({ error: `Gemini hatasi (${r.status}): ${errText.slice(0, 300)}` });
    }
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
    res.json({ text: text.trim() });
  } catch (err) {
    res.json({ error: 'Gemini baglanti hatasi: ' + err.message });
  }
});

app.post('/api/tts', auth, async (req, res) => {
  if (!ELEVEN_KEY) return res.json({ error: 'no-key' });
  const text = String(req.body?.text || '');
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${config.voiceId}/with-timestamps?output_format=mp3_44100_128`;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': ELEVEN_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        model_id: config.elevenModel,
        voice_settings: config.voiceSettings || { stability: 0.5, similarity_boost: 0.75 }
      })
    });
    if (!r.ok) {
      const errText = await r.text();
      return res.json({ error: `ElevenLabs hatasi (${r.status}): ${errText.slice(0, 300)}` });
    }
    const data = await r.json();
    res.json({ audioBase64: data.audio_base64, alignment: data.alignment || null });
  } catch (err) {
    res.json({ error: 'ElevenLabs baglanti hatasi: ' + err.message });
  }
});

// ---- admin ----

function generateCode() {
  // karisiklik yaratan karakterler yok (0/O, 1/I)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[crypto.randomInt(chars.length)];
  return code;
}

app.get('/api/admin/users', adminAuth, (req, res) => {
  res.json(store.listUsers());
});

app.post('/api/admin/users', adminAuth, (req, res) => {
  const name = String(req.body?.name || '').slice(0, 60);
  let code;
  do { code = generateCode(); } while (store.userExists(code));
  store.createUser(code, name);
  res.json({ code, name });
});

app.delete('/api/admin/users/:code', adminAuth, (req, res) => {
  const ok = store.deleteUser(String(req.params.code || '').toUpperCase());
  res.json({ ok });
});

app.listen(PORT, () => {
  console.log(`AiYDS sunucusu calisiyor: http://localhost:${PORT}`);
  if (!ADMIN_CODE) console.log('UYARI: ADMIN_CODE tanimli degil, admin paneli kapali.');
});

module.exports = app;
