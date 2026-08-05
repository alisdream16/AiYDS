// AiYDS Hoca: giris kodu -> seviye testi -> 60 gunluk kisisel program -> ders/pratik/kelime + ilerleme takibi
import { Avatar } from './avatar.js';
import { api } from './api.js';
import { TOPICS, GRAMMAR_ORDER, PLACEMENT_QUESTIONS, buildPlan } from './data.js';

const chatEl = document.getElementById('chat');
const inputEl = document.getElementById('input');
const sendBtn = document.getElementById('send');
const statusEl = document.getElementById('hoca-status');
const nameEl = document.getElementById('hoca-name');
const warnEl = document.getElementById('stage-warn');
const dashEl = document.getElementById('dashboard');
const testOverlay = document.getElementById('test-overlay');
const testBox = document.getElementById('test-box');

let config = null;
let profile = null;
let history = [];
let busy = false;
const sessionQuestions = []; // ayni oturumda soru tekrarini onlemek icin
const avatar = new Avatar(document.getElementById('avatar-canvas'));

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

// ---------- genel yardimcilar ----------

function addMsg(cls, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + cls;
  div.textContent = text;
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
  return div;
}

function setStatus(text, speaking = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('speaking', speaking);
}

function showWarn(text) {
  warnEl.textContent = text;
  warnEl.classList.remove('hidden');
}

function switchView(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  document.getElementById('view-program').classList.toggle('hidden', name !== 'program');
  document.getElementById('view-chat').classList.toggle('hidden', name !== 'chat');
}

async function saveProfile() {
  await api.saveProfile(profile);
}

function cleanForTTS(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#>`~|]/g, '')
    .replace(/\bYDS\b/gi, 'Ye De Se') // kisaltma Ingilizce harflerle okunmasin
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSentences(text) {
  const parts = text.split(/(?<=[.!?…:])\s+/).filter(s => s.trim());
  const chunks = [];
  let cur = '';
  for (const p of parts) {
    cur = cur ? cur + ' ' + p : p;
    if (cur.length > 120) { chunks.push(cur); cur = ''; }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

// ---------- ses ----------

// Tek ses kurali: ayni anda yalnizca bir konusma calar. Yeni konusma
// baslarken onceki aninda susturulur (yanki / ust uste binme onlenir).
let speakGen = 0;      // her yeni konusmada artar; eski zincirler kendini iptal eder
let currentAudio = null;

function stopSpeaking() {
  speakGen++;
  if (currentAudio) {
    try { currentAudio.pause(); } catch {}
    currentAudio = null;
  }
  avatar.stopSpeech();
}

function playChunk(ttsResult, gen) {
  return new Promise(resolve => {
    if (gen !== speakGen) return resolve(); // bu konusma iptal edildi
    const audio = new Audio('data:audio/mpeg;base64,' + ttsResult.audioBase64);
    currentAudio = audio;
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      if (currentAudio === audio) currentAudio = null;
      avatar.stopSpeech();
      resolve();
    };
    audio.onended = done;
    audio.onpause = () => { if (!audio.ended) done(); }; // stopSpeaking ile susturuldu
    audio.onerror = () => {
      console.error('Ses calma hatasi:', audio.error);
      addMsg('system', 'Ses çalınamadı: ' + (audio.error?.message || 'bilinmeyen hata'));
      done();
    };
    avatar.startSpeech(() => audio.currentTime, ttsResult.alignment);
    audio.play().catch(err => {
      console.error('Ses baslatma hatasi:', err);
      addMsg('system', 'Ses başlatılamadı: ' + err.message);
      done();
    });
  });
}

let ttsWarned = false;
async function speak(text) {
  const clean = cleanForTTS(text);
  if (!clean) return;
  const chunks = splitSentences(clean);

  stopSpeaking();          // varsa onceki konusmayi sustur
  const gen = speakGen;    // bu konusmanin kimligi

  setStatus('konuşuyor...', true);
  let nextPromise = api.tts(chunks[0]);
  for (let i = 0; i < chunks.length; i++) {
    const result = await nextPromise;
    if (gen !== speakGen) break; // yeni bir konusma basladi, bu zinciri birak
    if (i + 1 < chunks.length) nextPromise = api.tts(chunks[i + 1]);
    if (result.error) {
      console.error('TTS hatasi:', result.error);
      if (!ttsWarned) {
        ttsWarned = true;
        addMsg('system', result.error === 'no-key'
          ? 'Ses için .env dosyasına ELEVENLABS_API_KEY eklemelisin.'
          : result.error);
      }
      break;
    }
    await playChunk(result, gen);
  }
  if (gen === speakGen) setStatus('hazır', false);
}

// ---------- Gemini sohbet ----------

// visibleText: sohbete yazilacak metin (null = gizli gorev talimati, sohbete yazilmaz)
async function askHoca(promptText, visibleText) {
  if (visibleText) addMsg('user', visibleText);
  history.push({ role: 'user', text: promptText });

  const thinking = addMsg('thinking', 'Hoca düşünüyor...');
  setStatus('düşünüyor...');

  const res = await api.chat(history.slice(-16), profile?.userName || pendingName || '');
  thinking.remove();

  if (res.error) {
    addMsg('system', res.error);
    history.pop();
    setStatus('hazır');
    return null;
  }
  history.push({ role: 'model', text: res.text });
  api.saveChat(history.slice(-80)); // kaldigi yerden devam icin kaydet
  addMsg('hoca', res.text);
  await speak(res.text);
  return res.text;
}

async function send(text) {
  if (busy || !text.trim()) return;
  busy = true;
  sendBtn.disabled = true;
  inputEl.value = '';
  await askHoca(text, text);
  busy = false;
  sendBtn.disabled = false;
  inputEl.focus();
}

// ---------- isim sorma ----------

let pendingName = '';

function askName(introText, onDone) {
  testOverlay.classList.remove('hidden');
  testBox.innerHTML = `
    <h2>Tanışalım 👋</h2>
    <p>${introText}</p>
    <input id="name-input" class="name-input" type="text" placeholder="Adın" maxlength="30" autocomplete="off" />
    <button class="primary-btn" id="name-btn">Devam</button>`;
  const input = document.getElementById('name-input');
  const submit = () => {
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    onDone(name.charAt(0).toUpperCase() + name.slice(1));
  };
  document.getElementById('name-btn').onclick = submit;
  input.onkeydown = e => { if (e.key === 'Enter') submit(); };
  input.focus();
  speak(`Merhaba, ben ${config.hocaAdi}! Başlamadan önce tanışalım, adın ne?`);
}

// ---------- seviye tespit sinavi ----------

function startPlacementTest() {
  askName(`Ben ${config.hocaAdi}. Seni 60 günlük hızlandırılmış programla YDS'den <b>80+</b> alır hale getireceğim. Önce adını öğrenebilir miyim?`, (name) => {
    pendingName = name;
    renderTestIntro();
  });
}

function renderTestIntro() {
  testBox.innerHTML = `
    <h2>Memnun oldum, ${pendingName}! 🤝</h2>
    <p>Önce seviyeni görmem lazım. Şimdi sana YDS formatında <b>18 soruluk</b> kısa bir seviye tespit testi yapacağım.
    Bilmediğin soruda şıkkı tahmin etme, boş bırakmak yerine "Bilmiyorum" dersen zayıf konularını daha doğru tespit ederim.</p>
    <p>Sonuca göre sana özel <b>60 günlük hızlandırılmış çalışma programını</b> hazırlayacağım.</p>
    <button class="primary-btn" id="start-test-btn">Teste Başla</button>`;
  document.getElementById('start-test-btn').onclick = () => {
    speak(`Memnun oldum ${pendingName}! Önce seviyeni görmek için sana kısa bir test yapacağım. Hazırsan başlayalım, heyecan yapma, bu sadece yol haritamızı çizmek için.`);
    renderTestQuestion(0, []);
  };
}

function renderTestQuestion(idx, answers) {
  const q = PLACEMENT_QUESTIONS[idx];
  testBox.innerHTML = `
    <div class="q-count">Soru ${idx + 1} / ${PLACEMENT_QUESTIONS.length} — ${TOPICS[q.topicId].name}</div>
    ${q.passage ? `<div class="passage">${q.passage}</div>` : ''}
    <div class="q-text">${q.q}</div>
    <div id="test-options"></div>`;
  const optsEl = document.getElementById('test-options');
  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = `${LETTERS[i]}) ${opt}`;
    btn.onclick = () => next(i);
    optsEl.appendChild(btn);
  });
  const skip = document.createElement('button');
  skip.className = 'option-btn';
  skip.style.opacity = '0.7';
  skip.textContent = '🤷 Bilmiyorum';
  skip.onclick = () => next(-1);
  optsEl.appendChild(skip);

  function next(answer) {
    answers.push(answer);
    if (idx + 1 < PLACEMENT_QUESTIONS.length) renderTestQuestion(idx + 1, answers);
    else finishPlacementTest(answers);
  }
}

async function finishPlacementTest(answers) {
  // konu bazli puanlama
  const byTopic = {};
  let correctCount = 0;
  PLACEMENT_QUESTIONS.forEach((q, i) => {
    const t = byTopic[q.topicId] || (byTopic[q.topicId] = { correct: 0, total: 0 });
    t.total++;
    if (answers[i] === q.correct) { t.correct++; correctCount++; }
  });
  const topicScores = {};
  for (const [tid, s] of Object.entries(byTopic)) topicScores[tid] = Math.round((s.correct / s.total) * 100);
  const overall = Math.round((correctCount / PLACEMENT_QUESTIONS.length) * 100);

  profile = {
    createdAt: new Date().toISOString(),
    userName: pendingName,
    placement: { answers, overall, topicScores },
    plan: buildPlan(topicScores),
    currentDay: 1,
    completed: {},
    topicStats: {},
    vocabLearned: []
  };
  await saveProfile();

  const weak = Object.entries(topicScores).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([tid]) => TOPICS[tid].name);
  const strong = Object.entries(topicScores).sort((a, b) => b[1] - a[1]).slice(0, 2).filter(([, s]) => s >= 60).map(([tid]) => TOPICS[tid].name);

  testBox.innerHTML = `
    <h2>Test Tamamlandı! 🎉</h2>
    <p>Sonuç: <b>${correctCount} / ${PLACEMENT_QUESTIONS.length}</b> doğru (%${overall})</p>
    <p>Zayıf konuların: <b>${weak.join(', ')}</b></p>
    ${strong.length ? `<p>İyi olduğun konular: <b>${strong.join(', ')}</b></p>` : ''}
    <p>Sana özel 60 günlük programını hazırladım. Zayıf konularına ekstra tekrar günleri koydum. Her gün: konu anlatımı + soru pratiği + 5 yeni kelime.</p>
    <button class="primary-btn" id="close-test-btn">Programımı Gör</button>`;
  document.getElementById('close-test-btn').onclick = () => {
    testOverlay.classList.add('hidden');
    renderDashboard();
    switchView('program');
  };

  speak(`Testin bitti ${profile.userName}, sonucun yüzde ${overall}. ${weak.length ? 'En çok ' + weak[0] + ' konusunda zorlanmışsın, ama merak etme.' : ''} Sana özel altmış günlük hızlandırılmış programını hazırladım. Her gün konu anlatımı, soru pratiği ve beş yeni kelime var. Düzenli çalışırsan seksenin üzerine çıkarız. Hadi ilk günden başlayalım!`);
}

// ---------- dashboard ----------

function taskState(day) {
  return profile.completed[String(day)] || {};
}

function masteryOf(tid) {
  const st = profile.topicStats[tid];
  const placement = profile.placement.topicScores[tid];
  if (st && st.total >= 3) return Math.round((st.correct / st.total) * 100);
  if (placement !== undefined) return placement;
  return null;
}

// ---------- calisma suresi ve istatistikler ----------

let studyTime = { total: 0, today: 0 };

function fmtDur(sec) {
  if (!sec || sec < 60) return '0 dk';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h} sa ${m} dk` : `${m} dk`;
}

function overallStats() {
  let c = 0, t = 0;
  for (const st of Object.values(profile.topicStats || {})) { c += st.correct; t += st.total; }
  return { q: t, acc: t ? Math.round((c / t) * 100) : null, vocab: (profile.vocabLearned || []).length };
}

function buildStatsHtml() {
  const s = overallStats();
  return `
    <div class="stats-grid">
      <div class="stat-box"><div class="s-val" id="st-today">${fmtDur(studyTime.today)}</div><div class="s-label">Bugün çalışma</div></div>
      <div class="stat-box"><div class="s-val" id="st-total">${fmtDur(studyTime.total)}</div><div class="s-label">Toplam çalışma</div></div>
      <div class="stat-box"><div class="s-val">${s.q}${s.acc !== null ? ` (%${s.acc})` : ''}</div><div class="s-label">Soru (doğruluk)</div></div>
      <div class="stat-box"><div class="s-val">${s.vocab}</div><div class="s-label">Öğrenilen kelime</div></div>
    </div>`;
}

function updateStatsCard() {
  const t1 = document.getElementById('st-today');
  const t2 = document.getElementById('st-total');
  if (t1) t1.textContent = fmtDur(studyTime.today);
  if (t2) t2.textContent = fmtDur(studyTime.total);
}

// dakikada bir: uygulama acik ve sekme gorunurken sure isle
setInterval(async () => {
  if (document.visibilityState !== 'visible' || !api.hasCode() || !profile) return;
  try {
    const r = await api.heartbeat();
    if (r && !r.error) { studyTime = { total: r.total, today: r.today }; updateStatsCard(); }
  } catch {}
}, 60000);

function buildMasteryHtml() {
  let html = '';
  const shown = [...GRAMMAR_ORDER, 'vocab', 'phrasal', 'sentence', 'translation', 'reading'];
  for (const tid of shown) {
    const m = masteryOf(tid);
    if (m === null) continue;
    const color = m >= 70 ? '#2b8a3e' : m >= 40 ? '#e8a33d' : '#b44646';
    html += `
      <div class="mastery-row">
        <span class="m-name">${TOPICS[tid].name}</span>
        <div class="m-track"><div class="m-fill" style="width:${m}%;background:${color}"></div></div>
        <span class="m-pct">%${m}</span>
      </div>`;
  }
  return html || '<div class="sub" style="color:#7a83a8;font-size:13px">Soru çözdükçe burada konu bazlı gelişimin görünecek.</div>';
}

function renderDashboard() {
  const dayIdx = profile.currentDay;
  const today = profile.plan[dayIdx - 1];
  const done = taskState(dayIdx);
  const pct = Math.round(((dayIdx - 1) / 60) * 100);

  // gun tamamlandiysa yeni konu ertesi gune kadar kilitli (mufredat temposu)
  const ns = profile.nextSession;
  if (ns && ns.forDay === dayIdx && ns.date === localDateStr()) {
    let masteryHtml = buildMasteryHtml();
    dashEl.innerHTML = `
      <div class="dash-header">
        <h2>Gün ${dayIdx} / 60 — yarın başlıyor</h2>
        <div class="sub">Hedef: YDS 80+ • Genel ilerleme %${pct}</div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.max(pct, 2)}%"></div></div>
      </div>
      ${buildStatsHtml()}
      <div class="task-card">
        <div class="task-label">🌙 Bugünün dersi tamamlandı!<small>Yarın saat ${ns.time}'da yeni konumuz: <b>${today.title}</b>. O zamana kadar bugün öğrendiklerini kendi kendine tekrar et — istersen Sohbet sekmesinden bana soru da sorabilirsin.</small></div>
      </div>
      <div class="mastery-section">
        <h3>Konu Hakimiyetin</h3>
        ${masteryHtml}
      </div>`;
    return;
  }

  const taskLabel = {
    lesson: { label: '📘 Konu Anlatımı', sub: 'Hoca dersi tane tane, örneklerle anlatır' },
    practice: { label: '✍️ Soru Pratiği', sub: '' },
    vocab: { label: '🔤 Günün Kelimeleri', sub: 'Yeni YDS kelimeleri, örnek cümlelerle' }
  };

  let tasksHtml = '';
  const tp = profile.taskProgress;
  for (const task of today.tasks) {
    const info = taskLabel[task.id];
    const isDone = !!done[task.id];
    const sub = task.id === 'practice' ? `${task.count} soru çöz` : info.sub;
    const resuming = !isDone && tp && tp.day === dayIdx && tp.taskId === task.id;
    const btnText = isDone ? '✔ Bitti'
      : resuming ? (task.id === 'practice' ? `Devam (${tp.done}/${task.count})` : `Devam (${tp.part + 1}/3)`)
      : 'Başla';
    tasksHtml += `
      <div class="task-card ${isDone ? 'done' : ''}">
        <div class="task-label">${info.label}<small>${sub}</small></div>
        <button class="task-btn ${isDone ? 'done-btn' : ''}" data-task="${task.id}" ${isDone ? 'disabled' : ''}>
          ${btnText}
        </button>
      </div>`;
  }

  const allDone = today.tasks.every(task => done[task.id]);
  const isLastDay = dayIdx >= 60;
  const masteryHtml = buildMasteryHtml();

  dashEl.innerHTML = `
    <div class="dash-header">
      <h2>Gün ${dayIdx} / 60 — ${today.title}</h2>
      <div class="sub">Hedef: YDS 80+ • Genel ilerleme %${pct}</div>
      <div class="progress-track"><div class="progress-fill" style="width:${Math.max(pct, 2)}%"></div></div>
    </div>
    ${buildStatsHtml()}
    ${tasksHtml}
    <button class="complete-day-btn" id="complete-day" ${allDone && !isLastDay ? '' : 'disabled'}>
      ${isLastDay ? '🏁 Program tamamlandı!' : allDone ? 'Günü Tamamla → Gün ' + (dayIdx + 1) : 'Günü bitirmek için tüm görevleri tamamla'}
    </button>
    <div class="mastery-section">
      <h3>Konu Hakimiyetin</h3>
      ${masteryHtml || '<div class="sub" style="color:#7a83a8;font-size:13px">Soru çözdükçe burada konu bazlı gelişimin görünecek.</div>'}
    </div>`;

  dashEl.querySelectorAll('.task-btn:not([disabled])').forEach(btn => {
    btn.onclick = () => runTask(btn.dataset.task, today);
  });
  const cd = document.getElementById('complete-day');
  if (cd && !cd.disabled) {
    cd.onclick = async () => {
      profile.currentDay = Math.min(60, profile.currentDay + 1);
      await saveProfile();
      askNextSessionTime();
    };
  }
}

// ---------- gun kapanisi: yarinki randevu saati ----------

function localDateStr(d = new Date()) {
  return d.toLocaleDateString('sv'); // YYYY-MM-DD
}

function spokenTime(time) {
  const [h, m] = time.split(':').map(Number);
  if (m === 0) return `${h}`;
  if (m === 30) return `${h} buçuk`;
  return `${h} ${m}`;
}

function askNextSessionTime() {
  const nextTitle = profile.plan[profile.currentDay - 1]?.title || 'yeni konu';
  testOverlay.classList.remove('hidden');
  testBox.innerHTML = `
    <h2>Bugünlük bu kadar! 🎉</h2>
    <p>Bugünün konusunu bitirdin, tebrikler. Yarına kadar bugün öğrendiğin kelimeleri ve örnek cümleleri kendi kendine tekrar et — asıl kalıcılık o tekrarda.</p>
    <p>Yarınki konumuz: <b>${nextTitle}</b></p>
    <p><b>Yarın saat kaçta çalışalım?</b></p>
    <div id="time-quick" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"></div>
    <div style="display:flex;gap:10px;align-items:center">
      <input type="time" id="next-time" value="19:00" class="name-input" style="margin-bottom:0;flex:1" />
      <button class="primary-btn" id="next-time-btn">Sözleştik!</button>
    </div>`;

  const finish = async (time) => {
    profile.nextSession = { forDay: profile.currentDay, time, date: localDateStr() };
    await saveProfile();
    testOverlay.classList.add('hidden');
    renderDashboard();
    speak(`Süper, sözleştik ${profile.userName}! Yarın saat ${spokenTime(time)}'da burada olacağım, yeni konumuzla seni bekliyorum. O zamana kadar bugünkü kelimeleri kendi kendine tekrar et. Görüşmek üzere!`);
  };

  const quick = document.getElementById('time-quick');
  for (const t of ['09:00', '13:00', '18:00', '21:00']) {
    const b = document.createElement('button');
    b.className = 'option-btn';
    b.style.width = 'auto';
    b.textContent = t;
    b.onclick = () => finish(t);
    quick.appendChild(b);
  }
  document.getElementById('next-time-btn').onclick = () => {
    const t = document.getElementById('next-time').value;
    if (t) finish(t);
  };
}

async function markTaskDone(taskId) {
  const key = String(profile.currentDay);
  if (!profile.completed[key]) profile.completed[key] = {};
  profile.completed[key][taskId] = true;
  await saveProfile();
  renderDashboard();
}

function runTask(taskId, today) {
  if (busy) return;
  switchView('chat');
  if (taskId === 'lesson') startLesson(today);
  else if (taskId === 'practice') startPractice(today);
  else if (taskId === 'vocab') startVocab(today);
}

// ---------- ders akisi (3 bolum) ----------

const LESSON_PARTS = [
  'Bölüm 1/3: Konunun mantığını ve temel kurallarını sıfırdan, tane tane anlat. En az 2 örnek cümleyi kararlaştırılan formatla işle: cümle, Türkçe anlamı, kelimelerin anlamları tek tek, gramer yapısı, gerekirse diğer zamanlarla/yapılarla karşılaştırma.',
  'Bölüm 2/3: Konuyu derinleştir: alt kurallar, istisnalar ve yeni örnek cümleler. Her örneği yine aynı formatla işle (cümle, anlamı, kelimeler, yapı, karşılaştırma).',
  'Bölüm 3/3: Bu konu YDS\'de nasıl sorulur? Tipik soru kalıpları, tuzaklar ve püf noktaları; bir örnek soru kalıbını formatla incele. Kısa bir özetle bitir ve öğrenciye şimdi pratik yapacağınızı söyle.'
];

async function startLesson(today) {
  busy = true;
  const topicName = today.topicId ? TOPICS[today.topicId].name : today.title;
  const topicDesc = today.topicId ? TOPICS[today.topicId].desc : '';
  const theme = today.theme ? ` Tema: ${today.theme}.` : '';

  // yarim kalan ders varsa kaldigi bolumden devam et
  const tp = profile.taskProgress;
  let startPart = 0;
  if (tp && tp.day === profile.currentDay && tp.taskId === 'lesson') startPart = tp.part;

  addMsg('system', startPart > 0
    ? `📘 Derse kaldığın yerden devam: ${topicName} (Bölüm ${startPart + 1}/3)`
    : `📘 Ders başlıyor: ${topicName}`);

  for (let part = startPart; part < LESSON_PARTS.length; part++) {
    const prompt = `GÖREV - DERS ANLATIMI. Konu: ${topicName} (${topicDesc}).${theme} Öğrencinin bu konudaki seviyesi: %${masteryOf(today.topicId) ?? 50}. ${LESSON_PARTS[part]} Konuşma diliyle, madde işareti ve sembol kullanmadan anlat.`;
    const res = await askHoca(prompt, null);
    if (res === null) { busy = false; return; } // hata olduysa cik

    profile.taskProgress = { day: profile.currentDay, taskId: 'lesson', part: part + 1 };
    await saveProfile();

    if (part < LESSON_PARTS.length - 1) {
      await waitContinue(`Devam et → (${part + 2}/3)`);
    }
  }

  busy = false;
  delete profile.taskProgress;
  await markTaskDone('lesson');
  addMsg('system', '✅ Ders tamamlandı!');
}

function waitContinue(label) {
  return new Promise(resolve => {
    const btn = document.createElement('button');
    btn.className = 'continue-btn';
    btn.textContent = label;
    btn.onclick = () => { btn.remove(); resolve(); };
    chatEl.appendChild(btn);
    chatEl.scrollTop = chatEl.scrollHeight;
  });
}

// ---------- soru pratigi ----------

const QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    passage: { type: 'string', description: 'Sadece paragraf sorusu ise kisa paragraf, degilse bos birak' },
    question: { type: 'string' },
    options: { type: 'array', items: { type: 'string' }, minItems: 5, maxItems: 5 },
    correctIndex: { type: 'integer', minimum: 0, maximum: 4 },
    sentenceMeaning: { type: 'string', description: 'Dogru cevap yerlestirilmis cumlenin Turkce cevirisi' },
    vocabNotes: { type: 'string', description: 'Cumledeki onemli kelimelerin Turkce anlamlari, kisa' },
    explanation: { type: 'string', description: 'Dogru cevabin nedeni, Turkce 2-3 cumle' },
    optionAnalysis: { type: 'array', items: { type: 'string' }, minItems: 5, maxItems: 5, description: 'Her sik icin neden dogru/yanlis, sik sirasiyla, Turkce' },
    tenseComparison: { type: 'string', description: 'Konu zaman/gramer ise ayni cumlenin diger zamanlarla kullanimi ve anlam farklari; degilse bos' }
  },
  required: ['question', 'options', 'correctIndex', 'sentenceMeaning', 'vocabNotes', 'explanation', 'optionAnalysis']
};

function questionPrompt(topicId) {
  const recent = sessionQuestions.slice(-8).map(q => `- ${q}`).join('\n');
  const mixed = !topicId;
  const topic = mixed ? 'YDS mufredatindan karisik (gramer, kelime veya okuma)' : `${TOPICS[topicId].name}: ${TOPICS[topicId].desc}`;
  const level = topicId ? (masteryOf(topicId) ?? 50) : 50;
  const diff = level >= 70 ? 'zor' : level >= 40 ? 'orta' : 'kolay-orta';
  return `Gercek cikmis YDS (OSYM) sorularinin tarzini ve kaliplarini birebir taklit eden OZGUN bir coktan secmeli Ingilizce soru uret. Konu: ${topic}. Zorluk: ${diff}. Soru cumlesi OSYM tarzinda akademik icerikli olsun (bilim, tarih, cevre, saglik, teknoloji, toplum). 5 secenek, tek dogru cevap; celdiriciler OSYM'nin tipik tuzaklari gibi olsun. Tum aciklama alanlarini TURKCE yaz: sentenceMeaning = dogru cevap yerlestirilmis cumlenin tam Turkce cevirisi; vocabNotes = cumledeki onemli kelimelerin anlamlari (or: implement uygulamak, policy politika); explanation = dogru cevabin neden dogru oldugu; optionAnalysis = 5 sikkin her biri icin neden dogru ya da neden yanlis oldugu (sik sirasiyla); tenseComparison = konu zaman/gramer ise ayni cumlenin diger zamanlarla/yapilarla kullanimi ve anlam farki, degilse bos birak.${recent ? `\nSu sorulari tekrar etme:\n${recent}` : ''}`;
}

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s ?? '';
  return d.innerHTML;
}

// Banka sorusu icin Turkce analiz uretimi (soru ekrandayken arka planda hazirlanir)
const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    sentenceMeaning: QUESTION_SCHEMA.properties.sentenceMeaning,
    vocabNotes: QUESTION_SCHEMA.properties.vocabNotes,
    explanation: QUESTION_SCHEMA.properties.explanation,
    optionAnalysis: QUESTION_SCHEMA.properties.optionAnalysis,
    tenseComparison: QUESTION_SCHEMA.properties.tenseComparison
  },
  required: ['sentenceMeaning', 'vocabNotes', 'explanation', 'optionAnalysis']
};

function analysisPrompt(q) {
  const opts = q.options.map((o, i) => `${LETTERS[i]}) ${o}`).join(' ');
  return `Su YDS sorusunu TURKCE analiz et.${q.passage ? ` Paragraf: ${q.passage}` : ''} Soru: ${q.question} Siklar: ${opts} Dogru cevap: ${LETTERS[q.correctIndex]}. Alanlar: sentenceMeaning = dogru cevap yerlestirilmis cumlenin tam Turkce cevirisi; vocabNotes = cumledeki onemli kelimelerin Turkce anlamlari; explanation = dogru cevabin neden dogru oldugu (2-3 cumle); optionAnalysis = 5 sikkin her biri icin neden dogru ya da neden yanlis (sik sirasiyla); tenseComparison = soru zaman/gramer testi ise ayni cumlenin diger zamanlarla kullanimi, degilse bos.`;
}

function renderQuestionCard(q, num, total) {
  return new Promise(resolve => {
    const card = document.createElement('div');
    card.className = 'q-card';
    card.innerHTML = `
      <div class="q-title">Soru ${num}/${total}</div>
      ${q.passage ? `<div class="passage">${esc(q.passage)}</div>` : ''}
      <div class="q-text"></div>
      <div class="q-opts"></div>`;
    card.querySelector('.q-text').textContent = q.question;
    const optsEl = card.querySelector('.q-opts');
    q.options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn';
      btn.textContent = `${LETTERS[i]}) ${opt}`;
      btn.onclick = () => {
        optsEl.querySelectorAll('button').forEach(b => b.disabled = true);
        optsEl.children[q.correctIndex].classList.add('correct');
        if (i !== q.correctIndex) btn.classList.add('wrong');
        resolve({ answer: i, card });
      };
      optsEl.appendChild(btn);
    });
    chatEl.appendChild(card);
    chatEl.scrollTop = chatEl.scrollHeight;
  });
}

// Soru sonrasi tam Turkce analiz kutusu (anlam, kelimeler, sik analizi, zaman karsilastirmasi)
function appendQuestionDetail(card, q) {
  const lines = [];
  if (q.sentenceMeaning) lines.push(`<div><b>📖 Anlam:</b> ${esc(q.sentenceMeaning)}</div>`);
  if (q.vocabNotes) lines.push(`<div><b>🔤 Kelimeler:</b> ${esc(q.vocabNotes)}</div>`);
  if (q.explanation) lines.push(`<div><b>✅ Doğru cevap ${LETTERS[q.correctIndex]}:</b> ${esc(q.explanation)}</div>`);
  if (q.optionAnalysis?.length === 5) {
    lines.push('<div><b>🔍 Şık analizi:</b><br>' + q.optionAnalysis.map((a, i) => `<b>${LETTERS[i]})</b> ${esc(a)}`).join('<br>') + '</div>');
  }
  if (q.tenseComparison) lines.push(`<div><b>⏱ Diğer zamanlarla:</b> ${esc(q.tenseComparison)}</div>`);
  if (!lines.length) return;
  const detail = document.createElement('div');
  detail.className = 'q-detail';
  detail.innerHTML = lines.join('');
  card.appendChild(detail);
  chatEl.scrollTop = chatEl.scrollHeight;
}

async function startPractice(today) {
  busy = true;
  const task = today.tasks.find(x => x.id === 'practice');
  const total = task.count;
  const topicId = today.topicId;
  const label = topicId ? TOPICS[topicId].name : 'Karışık YDS';

  // yarim kalan pratik varsa kaldigi sorudan devam et
  const tp = profile.taskProgress;
  let startFrom = 0;
  let correct = 0;
  if (tp && tp.day === profile.currentDay && tp.taskId === 'practice') {
    startFrom = tp.done;
    correct = tp.correct;
  }

  addMsg('system', startFrom > 0
    ? `✍️ Pratiğe kaldığın yerden devam: ${label} (Soru ${startFrom + 1}/${total})`
    : `✍️ Soru pratiği başlıyor: ${label} (${total} soru)`);

  for (let i = startFrom; i < total; i++) {
    setStatus('soru hazırlanıyor...');

    // Sorularin yarisi gercek YDS tarzi soru bankasindan, yarisi uretilir
    let q = null;
    let analysisPromise = null;
    if (i % 2 === 0) {
      const br = await api.bankNext(topicId, profile.usedBankIds || []);
      if (br.q) {
        q = br.q;
        // analiz, ogrenci soruyu okurken arka planda hazirlanir
        analysisPromise = api.genJson(analysisPrompt(q), ANALYSIS_SCHEMA);
      }
    }
    if (!q) {
      const res = await api.genJson(questionPrompt(topicId), QUESTION_SCHEMA);
      if (res.error) { addMsg('system', res.error); busy = false; setStatus('hazır'); return; }
      q = res.data;
    }
    sessionQuestions.push(q.question);
    setStatus('hazır');

    const { answer: myAnswer, card } = await renderQuestionCard(q, i + 1, total);
    const isCorrect = myAnswer === q.correctIndex;

    if (q.id) {
      profile.usedBankIds = [...(profile.usedBankIds || []), q.id];
    }
    if (analysisPromise) {
      const ar = await analysisPromise;
      if (!ar.error && ar.data) Object.assign(q, ar.data);
    }
    appendQuestionDetail(card, q);

    // istatistik guncelle (karisik deneme sorulari konu istatistigine yazilmaz)
    if (topicId) {
      const st = profile.topicStats[topicId] || (profile.topicStats[topicId] = { correct: 0, total: 0 });
      st.total++;
      if (isCorrect) st.correct++;
    }
    if (isCorrect) correct++;
    profile.taskProgress = { day: profile.currentDay, taskId: 'practice', done: i + 1, correct };
    await saveProfile();

    if (isCorrect) {
      const praise = ['Doğru, aferin!', 'Evet, çok güzel!', 'Harika, doğru cevap!'][i % 3];
      await speak(`${praise} ${q.explanation || ''}`);
    } else {
      // yanlis cevap: kararlastirilan formatla sesli anlatim (analiz kutusu zaten ekranda)
      const parts = [
        `Yanlış oldu, doğru cevap ${LETTERS[q.correctIndex]} şıkkıydı.`,
        q.sentenceMeaning ? `Cümlenin anlamı: ${q.sentenceMeaning}` : '',
        q.vocabNotes ? `Kelimelere bakalım: ${q.vocabNotes}.` : '',
        q.explanation || '',
        q.optionAnalysis?.[myAnswer] ? `Senin işaretlediğin ${LETTERS[myAnswer]} şıkkı ise şu yüzden olmaz: ${q.optionAnalysis[myAnswer]}` : '',
        q.tenseComparison || ''
      ].filter(Boolean).join(' ');
      await speak(parts);
    }
  }

  const pct = Math.round((correct / total) * 100);
  busy = false;
  delete profile.taskProgress;
  await markTaskDone('practice');
  addMsg('system', `✅ Pratik bitti: ${correct}/${total} doğru (%${pct})`);
  const closing = pct >= 70
    ? `Pratik bitti, ${total} soruda ${correct} doğru yaptın. Gayet iyi gidiyorsun!`
    : `Pratik bitti, ${total} soruda ${correct} doğru. Bu konuyu biraz daha çalışacağız, önemli değil, yanlışlar öğrenmenin parçası.`;
  await speak(closing);
  renderDashboard();
}

// ---------- gunun kelimeleri ----------

const VOCAB_SCHEMA = {
  type: 'object',
  properties: {
    words: {
      type: 'array', minItems: 5, maxItems: 5,
      items: {
        type: 'object',
        properties: {
          word: { type: 'string' },
          meaning: { type: 'string', description: 'Turkce anlami' },
          example: { type: 'string', description: 'Ingilizce ornek cumle' },
          exampleTr: { type: 'string', description: 'Ornek cumlenin Turkcesi' }
        },
        required: ['word', 'meaning', 'example', 'exampleTr']
      }
    }
  },
  required: ['words']
};

async function startVocab(today) {
  busy = true;
  addMsg('system', '🔤 Günün kelimeleri hazırlanıyor...');
  setStatus('kelimeler hazırlanıyor...');

  const learned = profile.vocabLearned.slice(-120).join(', ');
  const theme = today.theme ? ` Tema: ${today.theme}.` : '';
  const prompt = `YDS'de sik cikan, akademik metinlerde gecen 5 yeni Ingilizce kelime sec.${theme} Her biri icin Turkce anlam, Ingilizce ornek cumle ve Turkcesini ver.${learned ? ` Su kelimeleri SECME (daha once ogretildi): ${learned}` : ''}`;
  const res = await api.genJson(prompt, VOCAB_SCHEMA);
  setStatus('hazır');
  if (res.error) { addMsg('system', res.error); busy = false; return; }

  const words = res.data.words;
  const card = document.createElement('div');
  card.className = 'vocab-card';
  card.innerHTML = words.map(w => `
    <div class="v-item">
      <span class="v-word">${w.word}</span> — ${w.meaning}<br>
      "${w.example}"<em>${w.exampleTr}</em>
    </div>`).join('');
  chatEl.appendChild(card);
  chatEl.scrollTop = chatEl.scrollHeight;

  profile.vocabLearned.push(...words.map(w => w.word));
  await saveProfile();

  const speech = 'Bugünün kelimelerine bakalım. ' + words.map(w =>
    `${w.word}: ${w.meaning}. Örnek: ${w.example}. Yani, ${w.exampleTr}.`).join(' ');
  await speak(speech);

  busy = false;
  await markTaskDone('vocab');
  addMsg('system', '✅ Kelimeler tamamlandı!');
}

// ---------- baslangic ----------

async function init() {
  config = await api.getConfig();
  nameEl.textContent = config.hocaAdi;
  setStatus('avatar yükleniyor...');

  const warnings = [];
  if (!config.hasGeminiKey) warnings.push('GEMINI_API_KEY eksik — .env dosyasına ekle.');
  if (!config.hasElevenKey) warnings.push('ELEVENLABS_API_KEY eksik — hoca sessiz çalışacak.');
  if (warnings.length) showWarn(warnings.join(' '));

  profile = await api.getProfile();
  try {
    const st = await api.stats();
    if (st && !st.error) studyTime = { total: st.total, today: st.today };
  } catch {}
  if (profile?.placement) {
    // plan sablonu guncellenmis olabilir: plani yeniden kur, ilerlemeyi koru
    profile.plan = buildPlan(profile.placement.topicScores);
    await saveProfile();
  }
  if (profile) {
    renderDashboard();
    // onceki sohbeti geri yukle (gizli GÖREV talimatlari gosterilmez)
    history = (await api.getChat()) || [];
    for (const m of history.slice(-30)) {
      if (m.role === 'user' && m.text.startsWith('GÖREV')) continue;
      addMsg(m.role === 'user' ? 'user' : 'hoca', m.text);
    }
  }

  try {
    setStatus('avatar yükleniyor...');
    await avatar.load(config.avatarUrl);
    setStatus('hazır');
  } catch (err) {
    console.error('Avatar yukleme hatasi:', err);
    setStatus('avatar yüklenemedi');
    showWarn('Avatar yüklenemedi (ilk açılışta internet gerekli): ' + err.message);
  }

  if (!profile) {
    startPlacementTest();
    return;
  }

  // eski kullanicilarda isim yoksa bir defalik sor
  if (!profile.userName) {
    await new Promise(resolve => {
      askName(`Ben ${config.hocaAdi}. Seni daha yakından tanımak istiyorum, adını öğrenebilir miyim?`, async (name) => {
        profile.userName = name;
        await saveProfile();
        testOverlay.classList.add('hidden');
        resolve();
      });
    });
  }

  // kaldigi yerden karsilama
  const isim = profile.userName;
  const today = profile.plan[profile.currentDay - 1];
  const done = taskState(profile.currentDay);
  const remaining = today.tasks.filter(x => !done[x.id]).length;
  const tp = profile.taskProgress;
  const ns = profile.nextSession;
  let greet;
  if (ns && ns.forDay === profile.currentDay && ns.date === localDateStr()) {
    // gunu bugun bitirdi, yeni konu yarin acilacak
    greet = `Bugünün dersini zaten bitirdin ${isim}, helal olsun! Yarın saat ${spokenTime(ns.time)}'da ${today.title} konusuyla devam edeceğiz. O zamana kadar bugün öğrendiklerini tekrar et, istersen bana buradan soru da sorabilirsin.`;
    addMsg('hoca', greet);
    await speak(greet);
    return;
  }
  if (ns && ns.forDay === profile.currentDay && ns.date !== localDateStr() && ns.time) {
    // randevu gunu geldi: saate gore karsila
    const [h, m] = ns.time.split(':').map(Number);
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const apptMin = h * 60 + m;
    let punctual;
    if (Math.abs(nowMin - apptMin) <= 45) punctual = 'Tam sözleştiğimiz saatte geldin, aferin sana, disiplin böyle olur!';
    else if (nowMin < apptMin) punctual = `Saat ${spokenTime(ns.time)}'da sözleşmiştik ama erken gelmişsin, bu çalışkanlığı sevdim!`;
    else punctual = `Saat ${spokenTime(ns.time)}'da sözleşmiştik, biraz geciktin ama hiç dert değil, önemli olan gelmen.`;
    greet = `Hoş geldin ${isim}! ${punctual} Bugünkü konumuz: ${today.title}. Hazırsan başlayalım!`;
    delete profile.nextSession;
    await saveProfile();
    addMsg('hoca', greet);
    await speak(greet);
    return;
  }
  if (remaining === 0) {
    greet = profile.currentDay >= 60
      ? `Tekrar hoş geldin ${isim}! Altmış günlük programı tamamladın, artık tekrar ve deneme modundayız.`
      : `Tekrar hoş geldin ${isim}! Gün ${profile.currentDay} görevlerinin hepsi bitmişti. Günü tamamlayıp yeni güne geçebiliriz.`;
  } else if (tp && tp.day === profile.currentDay) {
    greet = tp.taskId === 'practice'
      ? `Tekrar hoş geldin ${isim}! Gün ${profile.currentDay} programında ${today.title} çalışıyorduk. Soru pratiğinde ${tp.done} soru çözmüştün, kaldığın yerden devam edelim mi?`
      : `Tekrar hoş geldin ${isim}! Gün ${profile.currentDay} programında ${today.title} dersinin ortasındaydık. Kaldığımız bölümden devam edelim mi?`;
  } else {
    greet = `Tekrar hoş geldin ${isim}! Gün ${profile.currentDay} programındayız: ${today.title}. Bugün ${remaining} görevin var, hazırsan başlayalım.`;
  }
  addMsg('hoca', greet);
  await speak(greet);
}

sendBtn.addEventListener('click', () => send(inputEl.value));
inputEl.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    send(inputEl.value);
  }
});
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});
document.getElementById('logout-btn').addEventListener('click', () => {
  if (confirm('Çıkış yapmak istediğine emin misin? İlerlemen hesabında saklanır, kodunla tekrar girebilirsin.')) {
    api.logout();
  }
});

// ---------- sesli soru sorma (mikrofon) ----------

const micBtn = document.getElementById('mic');
let recorder = null;
let recChunks = [];

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1]);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

micBtn.addEventListener('click', async () => {
  // kayit devam ediyorsa durdur
  if (recorder && recorder.state === 'recording') {
    recorder.stop();
    return;
  }
  if (busy) return;
  try {
    stopSpeaking(); // hoca konusuyorsa sustur, sesi kayda karismasin
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    recChunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => { if (e.data.size) recChunks.push(e.data); };
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      micBtn.classList.remove('recording');
      micBtn.textContent = '🎤';
      setStatus('sesin yazıya dökülüyor...');
      const blob = new Blob(recChunks, { type: recorder.mimeType || 'audio/webm' });
      const b64 = await blobToBase64(blob);
      const r = await api.stt(b64, blob.type);
      setStatus('hazır');
      if (r.error) { addMsg('system', r.error); return; }
      if (r.text) send(r.text);
      else addMsg('system', 'Sesini anlayamadım, tekrar dener misin?');
    };
    recorder.start();
    micBtn.classList.add('recording');
    micBtn.textContent = '⏹';
    setStatus('dinliyorum... (bitince tekrar bas)');
  } catch (err) {
    console.error('Mikrofon hatasi:', err);
    addMsg('system', 'Mikrofona erişilemedi: ' + err.message);
  }
});

// ---------- giris kapisi ----------

function showLogin() {
  const overlay = document.getElementById('login-overlay');
  const codeInput = document.getElementById('login-code');
  const errEl = document.getElementById('login-error');
  overlay.classList.remove('hidden');

  async function tryLogin() {
    const code = codeInput.value.trim();
    if (!code) return;
    errEl.classList.add('hidden');
    const r = await api.login(code);
    if (r.ok) {
      overlay.classList.add('hidden');
      init();
    } else {
      errEl.textContent = r.error;
      errEl.classList.remove('hidden');
    }
  }

  document.getElementById('login-btn').onclick = tryLogin;
  codeInput.onkeydown = e => { if (e.key === 'Enter') tryLogin(); };
  codeInput.focus();
}

if (api.hasCode()) init();
else showLogin();
