const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));

const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || '';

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

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'AiYDS - ' + config.hocaAdi,
    backgroundColor: '#0f1220',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.setMenuBarVisibility(false);
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) console.log('[renderer]', message);
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

// ---- IPC ----

ipcMain.handle('get-config', () => ({
  ...config,
  hasGeminiKey: !!GEMINI_KEY,
  hasElevenKey: !!ELEVEN_KEY
}));

// Avatari ilk seferde indirip onbellege al, yerel dosya URL'i dondur.
// Dosya adi URL'den turetilir; boylece config'te avatar degisince yenisi indirilir.
ipcMain.handle('get-avatar', async () => {
  const { pathToFileURL } = require('url');
  const fileName = new URL(config.avatarUrl).pathname.split('/').pop() || 'avatar.glb';
  const avatarPath = path.join(app.getPath('userData'), fileName);
  if (!fs.existsSync(avatarPath)) {
    const res = await fetch(config.avatarUrl);
    if (!res.ok) throw new Error('Avatar indirilemedi: HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(avatarPath, buf);
  }
  return pathToFileURL(avatarPath).href;
});

// ---- Ogrenci profili (seviye testi sonucu, plan, ilerleme) ----
const profilePath = () => path.join(app.getPath('userData'), 'profile.json');

ipcMain.handle('get-profile', () => {
  try {
    return JSON.parse(fs.readFileSync(profilePath(), 'utf8'));
  } catch {
    return null;
  }
});

ipcMain.handle('save-profile', (_e, profile) => {
  fs.writeFileSync(profilePath(), JSON.stringify(profile, null, 2));
  return true;
});

// ---- Sohbet gecmisi (kaldigi yerden devam icin) ----
const chatPath = () => path.join(app.getPath('userData'), 'chat.json');

ipcMain.handle('get-chat', () => {
  try {
    return JSON.parse(fs.readFileSync(chatPath(), 'utf8'));
  } catch {
    return [];
  }
});

ipcMain.handle('save-chat', (_e, historyArr) => {
  fs.writeFileSync(chatPath(), JSON.stringify(historyArr));
  return true;
});

// Gemini'den yapilandirilmis JSON cikti (soru uretimi, kelime kartlari)
ipcMain.handle('gen-json', async (_e, { prompt, schema }) => {
  if (!GEMINI_KEY) return { error: '.env dosyasina GEMINI_API_KEY eklemelisin.' };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${GEMINI_KEY}`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.9,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseSchema: schema
    }
  };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const errText = await res.text();
      return { error: `Gemini hatasi (${res.status}): ${errText.slice(0, 300)}` };
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
    if (!text) return { error: 'Gemini bos cevap dondu.' };
    try {
      return { data: JSON.parse(text) };
    } catch {
      return { error: 'Gemini gecersiz JSON dondu.' };
    }
  } catch (err) {
    return { error: 'Gemini baglanti hatasi: ' + err.message };
  }
});

// Gemini sohbet: history = [{role:'user'|'model', text:'...'}]
ipcMain.handle('chat', async (_e, history) => {
  if (!GEMINI_KEY) {
    return { error: '.env dosyasina GEMINI_API_KEY eklemelisin.' };
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${GEMINI_KEY}`;
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: history.map(m => ({ role: m.role, parts: [{ text: m.text }] })),
    generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
  };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const errText = await res.text();
      return { error: `Gemini hatasi (${res.status}): ${errText.slice(0, 300)}` };
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
    if (!text) return { error: 'Gemini bos cevap dondu.' };
    return { text };
  } catch (err) {
    return { error: 'Gemini baglanti hatasi: ' + err.message };
  }
});

// ElevenLabs TTS: zaman damgali ses (dudak senkronu icin)
ipcMain.handle('tts', async (_e, text) => {
  if (!ELEVEN_KEY) return { error: 'no-key' };
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${config.voiceId}/with-timestamps?output_format=mp3_44100_128`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': ELEVEN_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        model_id: config.elevenModel,
        voice_settings: { stability: 0.5, similarity_boost: 0.75 }
      })
    });
    if (!res.ok) {
      const errText = await res.text();
      return { error: `ElevenLabs hatasi (${res.status}): ${errText.slice(0, 300)}` };
    }
    const data = await res.json();
    return {
      audioBase64: data.audio_base64,
      alignment: data.alignment || null
    };
  } catch (err) {
    return { error: 'ElevenLabs baglanti hatasi: ' + err.message };
  }
});
