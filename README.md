# AiYDS — Yapay Zeka YDS Hocası 🎓

Ekranında duran, sesli konuşan, dudak senkronlu 3D avatar "Yedis Hoca" ile YDS'ye hazırlık uygulaması.

## Özellikler

- **3D Avatar**: Gerçekçi insan görünümlü model, ElevenLabs zaman damgalarıyla gerçek dudak senkronu, göz kırpma ve doğal kafa hareketleri
- **Seviye Tespit Testi**: İlk açılışta 18 soruluk YDS formatında test, konu bazlı analiz
- **Kişisel 60 Günlük Program**: Test sonucuna göre otomatik oluşturulur, zayıf konulara ekstra tekrar günleri (hedef: YDS 80+)
- **Günlük Görevler**: 3 bölümlük detaylı konu anlatımı + 20 soruluk pratik + günün 5 kelimesi
- **Özel Anlatım Formatı**: Her örnek cümlede sırayla — cümle → Türkçe anlamı → kelimelerin anlamları → gramer/zaman → diğer zamanlarla karşılaştırma
- **Gelişim Takibi**: Konu bazlı başarı yüzdeleri, yanlış analizi, öğrenilen kelime listesi
- **Kaldığın Yerden Devam**: Sohbet geçmişi, yarım kalan ders/pratik ve tüm ilerleme kalıcı

## Teknolojiler

| Bileşen | Teknoloji |
|---|---|
| Beyin | Google Gemini (`gemini-flash-latest`) |
| Ses | ElevenLabs TTS (`with-timestamps` ile dudak senkronu) |
| Avatar | Three.js + GLB/VRM (morph target tabanlı viseme animasyonu) |
| Uygulama | Electron |

## Mimari

Çok kullanıcılı web uygulaması: kullanıcılar **giriş koduyla** panele erişir; her kullanıcının seviyesi, planı, ilerlemesi ve sohbeti sunucuda ayrı saklanır — hangi cihazdan girerse girsin kaldığı yerden devam eder. API anahtarları yalnızca sunucudadır, tarayıcıya gitmez.

- `server/` — Express API: giriş kodu doğrulama, kullanıcı verisi, Gemini/ElevenLabs vekili, admin uçları
- `public/` — arayüz (Three.js avatar, program, sohbet, giriş ekranı)
- `/admin.html` — yönetim paneli: giriş kodu üretme, kullanıcı listesi/silme (ADMIN_CODE ile)

## Kurulum

```bash
npm install
```

Kök dizinde `.env` dosyası oluştur (`.env.example`'ı kopyala):

```
GEMINI_API_KEY=...      # https://aistudio.google.com/apikey
ELEVENLABS_API_KEY=...  # https://elevenlabs.io -> API Keys
ADMIN_CODE=...          # admin paneli icin gizli kod
```

Çalıştır:

```bash
npm start        # web sunucusu (http://localhost:3000)
npm run desktop  # masaustu penceresi (yerel sunucuyu acar)
```

## Railway'e Deploy

1. Repoyu Railway'e bağla (`npm start` otomatik algılanır)
2. Variables: `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `ADMIN_CODE`
3. Kullanıcı verilerinin deploy'lar arasında silinmemesi için bir **Volume** ekle (örn. `/data`) ve `DATA_DIR=/data` değişkenini tanımla
4. `https://<domain>/admin.html` üzerinden giriş kodları üret, kullanıcılara dağıt

## Yapılandırma

`config.json` üzerinden avatar (GLB/VRM URL), hoca adı, ElevenLabs ses kimliği ve Gemini modeli değiştirilebilir.
