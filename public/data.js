// YDS mufredati, seviye tespit sinavi ve 60 gunluk plan uretici

export const TOPICS = {
  tenses:       { name: 'Tenses (Zamanlar)',            desc: 'Ingilizce zamanlar: present/past/future, perfect ve continuous yapilar, zaman uyumu' },
  modals:       { name: 'Modals',                       desc: 'can, could, may, might, must, should, would, used to, need; gecmis modallar (must have V3 vb.)' },
  passive:      { name: 'Passive (Edilgen)',            desc: 'Edilgen cati: tum zamanlarda passive, modal passive, causative (have sth done)' },
  conditionals: { name: 'Conditionals (If)',            desc: 'If clause tipleri 0-1-2-3, mixed conditionals, unless, provided that, wish' },
  relative:     { name: 'Relative Clauses',             desc: 'who, which, whose, where, when, whom; reduced relative clauses' },
  nounclause:   { name: 'Noun Clauses',                 desc: 'that/what/whether clauses, dolayli anlatim, embedded questions' },
  conjunctions: { name: 'Bağlaçlar (Conjunctions)',     desc: 'although, however, because, so that, whereas, despite, in spite of, therefore ve digerleri' },
  prepositions: { name: 'Prepositions (Edatlar)',       desc: 'in/on/at, fiil+edat, isim+edat, sifat+edat kaliplari (depend on, interested in vb.)' },
  gerund:       { name: 'Gerund & Infinitive',          desc: 'V-ing ve to-V alan fiiller, edattan sonra gerund, amac bildiren to' },
  quantifiers:  { name: 'Quantifiers & Determiners',    desc: 'few/a few, little/a little, much/many, both/either/neither, all/every/each' },
  vocab:        { name: 'Kelime Bilgisi',               desc: 'YDS akademik kelime dagarcigi: fiiller, isimler, sifatlar, zarflar' },
  phrasal:      { name: 'Phrasal Verbs',                desc: 'YDS de sik cikan phrasal verbler: call off, put up with, carry out, bring about vb.' },
  sentence:     { name: 'Cümle Tamamlama',              desc: 'YDS cumle tamamlama sorulari: yarim cumleyi anlam ve gramer uyumuyla tamamlama stratejileri' },
  translation:  { name: 'Çeviri (TR-EN / EN-TR)',       desc: 'YDS ceviri sorulari: Ingilizce-Turkce ve Turkce-Ingilizce ceviri stratejileri' },
  reading:      { name: 'Paragraf Soruları',            desc: 'Okuma paragraflari: ana fikir, detay, cikarim sorulari ve hiz stratejileri' },
  dialogue:     { name: 'Diyalog Tamamlama',            desc: 'YDS diyalog tamamlama sorulari: baglama uygun karsilik secme' },
  restatement:  { name: 'Anlamca Yakın Cümle',          desc: 'Verilen cumleye anlamca en yakin cumleyi bulma stratejileri' },
  paratamam:    { name: 'Paragraf Tamamlama',           desc: 'Paragrafta bos birakilan yere uygun cumleyi secme' },
  irrelevant:   { name: 'Akışı Bozan Cümle',            desc: 'Paragrafin akisini bozan cumleyi bulma teknikleri' }
};

export const GRAMMAR_ORDER = ['tenses', 'modals', 'passive', 'conditionals', 'relative', 'nounclause', 'conjunctions', 'prepositions', 'gerund', 'quantifiers'];

// ---- Seviye tespit sinavi (18 soru, YDS formati) ----
export const PLACEMENT_QUESTIONS = [
  { topicId: 'tenses', q: 'By the time you arrive home, I ____ dinner.',
    options: ['will have prepared', 'have prepared', 'prepared', 'am preparing', 'had prepared'], correct: 0 },
  { topicId: 'tenses', q: 'Since 2010, the number of students taking the YDS exam ____ steadily.',
    options: ['increased', 'has increased', 'increases', 'had increased', 'is increasing'], correct: 1 },
  { topicId: 'modals', q: 'You ____ have seen Mark at the party; he was abroad at that time.',
    options: ['must', "can't", 'should', 'might', "needn't"], correct: 1 },
  { topicId: 'modals', q: 'Students ____ submit their essays by Friday; otherwise, they will lose points.',
    options: ['might', 'could', 'must', 'would', 'used to'], correct: 2 },
  { topicId: 'passive', q: 'The new bridge ____ by the end of next year.',
    options: ['will complete', 'has completed', 'is completing', 'will have been completed', 'completed'], correct: 3 },
  { topicId: 'conditionals', q: 'If the government ____ more funds to education last year, schools ____ better equipped now.',
    options: ['allocated / will be', 'had allocated / would be', 'allocates / would have been', 'would allocate / were', 'has allocated / would be'], correct: 1 },
  { topicId: 'relative', q: 'The researcher ____ study was published last month has been invited to the conference.',
    options: ['who', 'which', 'whose', 'whom', 'that'], correct: 2 },
  { topicId: 'relative', q: 'The city ____ I grew up has changed enormously over the past decade.',
    options: ['which', 'where', 'who', 'whose', 'when'], correct: 1 },
  { topicId: 'conjunctions', q: '____ the weather was freezing, the match went ahead as planned.',
    options: ['Because', 'In case', 'Although', 'As long as', 'Unless'], correct: 2 },
  { topicId: 'conjunctions', q: 'He took notes during the lecture ____ he could review them later.',
    options: ['so that', 'even though', 'as if', 'until', 'whereas'], correct: 0 },
  { topicId: 'prepositions', q: "The success of the project largely depends ____ the team's cooperation.",
    options: ['in', 'at', 'from', 'on', 'with'], correct: 3 },
  { topicId: 'prepositions', q: 'She has been interested ____ astronomy since her childhood.',
    options: ['on', 'in', 'about', 'for', 'to'], correct: 1 },
  { topicId: 'gerund', q: 'The committee postponed ____ a final decision until next month.',
    options: ['to make', 'make', 'making', 'made', 'to making'], correct: 2 },
  { topicId: 'quantifiers', q: '____ of the applicants were qualified, so the position remained vacant.',
    options: ['A little', 'Few', 'Much', 'Every', 'Either'], correct: 1 },
  { topicId: 'vocab', q: 'The company decided to ____ its operations to three new countries next year.',
    options: ['collapse', 'refuse', 'expand', 'obey', 'postpone'], correct: 2 },
  { topicId: 'vocab', q: 'Regular exercise has a ____ effect on both physical and mental health.',
    options: ['harmful', 'reluctant', 'beneficial', 'fragile', 'accidental'], correct: 2 },
  { topicId: 'phrasal', q: 'The meeting was ____ because the manager was seriously ill.',
    options: ['put on', 'called off', 'taken after', 'run into', 'looked up'], correct: 1 },
  { topicId: 'reading',
    passage: 'Honey never spoils. Archaeologists have found pots of honey in ancient Egyptian tombs that are over three thousand years old and still perfectly edible. This durability is due to honey\'s low moisture content and acidic pH, which together prevent bacteria from growing.',
    q: 'It can be understood from the passage that honey remains edible mainly because ____.',
    options: ['it is stored in special pots', 'its chemical properties stop bacterial growth', 'archaeologists preserve it carefully', 'it is kept in cool, dark tombs', 'it contains a large amount of water'], correct: 1 }
];

// ---- 60 gunluk plan ----
function t(id, count) { return count ? { id, count } : { id }; }

export function buildPlan(topicScores) {
  const plan = [];
  const push = (obj) => plan.push({ day: plan.length + 1, ...obj });
  const score = (tid) => topicScores[tid] ?? 50;

  // Faz 1 (gun 1-20): gramer konulari, her konuya 2 gun
  for (const tid of GRAMMAR_ORDER) {
    push({ topicId: tid, type: 'lesson', title: `${TOPICS[tid].name} — Ders`,
      tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });
    push({ topicId: tid, type: 'practice', title: `${TOPICS[tid].name} — Pekiştirme`,
      tasks: [t('practice', 12), t('vocab', 5)] });
  }

  // Gun 21-24: en zayif 4 gramer konusunun tekrari
  const weakGrammar = [...GRAMMAR_ORDER].sort((a, b) => score(a) - score(b)).slice(0, 4);
  for (const tid of weakGrammar) {
    push({ topicId: tid, type: 'review', title: `${TOPICS[tid].name} — Zayıf Konu Tekrarı`,
      tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });
  }

  // Faz 2 (gun 25-30): tematik kelime gunleri
  const themes = ['Akademik Fiiller', 'Akademik İsimler', 'Sıfatlar ve Zarflar', 'Bilim ve Teknoloji', 'Sağlık ve Çevre', 'Tarih ve Toplum'];
  for (const theme of themes) {
    push({ topicId: 'vocab', type: 'lesson', title: `Kelime Günü: ${theme}`, theme,
      tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });
  }

  // Gun 31-32: phrasal verbs
  push({ topicId: 'phrasal', type: 'lesson', title: 'Phrasal Verbs — Ders', tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });
  push({ topicId: 'phrasal', type: 'practice', title: 'Phrasal Verbs — Pekiştirme', tasks: [t('practice', 12), t('vocab', 5)] });

  // Gun 33-36: cumle tamamlama
  push({ topicId: 'sentence', type: 'lesson', title: 'Cümle Tamamlama — Strateji', tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });
  push({ topicId: 'sentence', type: 'practice', title: 'Cümle Tamamlama — Pratik', tasks: [t('practice', 20), t('vocab', 5)] });
  push({ topicId: 'sentence', type: 'lesson', title: 'Cümle Tamamlama — İleri Taktikler', tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });
  push({ topicId: 'sentence', type: 'practice', title: 'Cümle Tamamlama — Yoğun Pratik', tasks: [t('practice', 20), t('vocab', 5)] });

  // Faz 3 (gun 37-52): soru tipleri
  const skillBlocks = [
    ['translation', 'Çeviri', ['Strateji', 'Pratik', 'Yoğun Pratik']],
    ['reading', 'Paragraf', ['Strateji', 'Pratik', 'Hız Teknikleri', 'Yoğun Pratik']],
    ['dialogue', 'Diyalog Tamamlama', ['Strateji', 'Pratik']],
    ['restatement', 'Anlamca Yakın Cümle', ['Strateji', 'Pratik']],
    ['paratamam', 'Paragraf Tamamlama', ['Strateji', 'Pratik']]
  ];
  for (const [tid, label, days] of skillBlocks) {
    for (let i = 0; i < days.length; i++) {
      const isLesson = days[i] !== 'Pratik' && days[i] !== 'Yoğun Pratik';
      push({ topicId: tid, type: isLesson ? 'lesson' : 'practice', title: `${label} — ${days[i]}`,
        tasks: isLesson ? [t('lesson'), t('practice', 20), t('vocab', 5)] : [t('practice', 20), t('vocab', 5)] });
    }
  }
  push({ topicId: 'irrelevant', type: 'lesson', title: 'Akışı Bozan Cümle — Strateji ve Pratik',
    tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });

  // Gun 51-52: genel zayif konu tekrari (plan olusturulurken en zayif 2 konu)
  const allScored = Object.keys(TOPICS).filter(k => topicScores[k] !== undefined);
  const weakAll = allScored.sort((a, b) => score(a) - score(b)).slice(0, 2);
  for (const tid of (weakAll.length ? weakAll : ['tenses', 'vocab'])) {
    push({ topicId: tid, type: 'review', title: `${TOPICS[tid].name} — Genel Tekrar`,
      tasks: [t('lesson'), t('practice', 20), t('vocab', 5)] });
  }

  // Faz 4 (gun 53-60): deneme + tekrar donusumlu
  for (let i = 0; i < 4; i++) {
    push({ topicId: null, type: 'mock', title: `Deneme Sınavı ${i + 1} (Karışık 15 Soru)`,
      tasks: [t('practice', 15)] });
    if (i < 3) {
      push({ topicId: null, type: 'review', title: 'Deneme Analizi ve Zayıf Konu Tekrarı',
        tasks: [t('lesson'), t('practice', 20)] });
    }
  }
  push({ topicId: null, type: 'review', title: 'Final: Genel Tekrar ve Sınav Günü Stratejileri',
    tasks: [t('lesson'), t('vocab', 5)] });

  return plan;
}
