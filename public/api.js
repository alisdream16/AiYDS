// Sunucu API istemcisi: giris kodu localStorage'da tutulur, her istekte header ile gider
function storedCode() {
  return localStorage.getItem('aiyds_code') || '';
}

async function req(method, url, body) {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-access-code': storedCode() },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  if (r.status === 401) {
    localStorage.removeItem('aiyds_code');
    location.reload();
    return new Promise(() => {}); // sayfa yenileniyor
  }
  return r.json();
}

export const api = {
  hasCode: () => !!storedCode(),

  async login(code) {
    const r = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code })
    });
    if (r.ok) {
      localStorage.setItem('aiyds_code', code.trim().toUpperCase());
      return { ok: true };
    }
    const data = await r.json().catch(() => ({}));
    return { ok: false, error: data.error || 'Giriş başarısız.' };
  },

  logout() {
    localStorage.removeItem('aiyds_code');
    location.reload();
  },

  getConfig: () => req('GET', '/api/config'),
  chat: (history, userName) => req('POST', '/api/chat-ai', { history, userName }),
  tts: (text) => req('POST', '/api/tts', { text }),
  stt: (audioBase64, mime) => req('POST', '/api/stt', { audioBase64, mime }),
  genJson: (prompt, schema) => req('POST', '/api/gen-json', { prompt, schema }),
  bankNext: (topicId, usedIds) => req('POST', '/api/bank-next', { topicId, usedIds }),
  heartbeat: () => req('POST', '/api/heartbeat'),
  stats: () => req('GET', '/api/stats'),
  getProfile: () => req('GET', '/api/profile'),
  saveProfile: (profile) => req('PUT', '/api/profile', profile),
  getChat: () => req('GET', '/api/chat'),
  saveChat: (historyArr) => req('PUT', '/api/chat', historyArr)
};
