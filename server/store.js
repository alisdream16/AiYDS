// Kullanici verisi deposu: JSON dosyalari (Railway'de kalicilik icin DATA_DIR'i volume'a ver)
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const USERS_DIR = path.join(DATA_DIR, 'users');
const INDEX_PATH = path.join(DATA_DIR, 'index.json');

function ensure() {
  fs.mkdirSync(USERS_DIR, { recursive: true });
  if (!fs.existsSync(INDEX_PATH)) {
    fs.writeFileSync(INDEX_PATH, JSON.stringify({ users: {} }, null, 2));
  }
}

function readIndex() {
  ensure();
  try {
    return JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8').replace(/^﻿/, ''));
  } catch {
    return { users: {} };
  }
}

function writeIndex(idx) {
  ensure();
  fs.writeFileSync(INDEX_PATH, JSON.stringify(idx, null, 2));
}

function userDir(code) {
  return path.join(USERS_DIR, code);
}

function userExists(code) {
  if (!code) return false;
  const idx = readIndex();
  return !!idx.users[code];
}

function createUser(code, name) {
  const idx = readIndex();
  if (idx.users[code]) return false;
  idx.users[code] = { name: name || '', created: new Date().toISOString(), lastActive: null };
  writeIndex(idx);
  fs.mkdirSync(userDir(code), { recursive: true });
  return true;
}

function deleteUser(code) {
  const idx = readIndex();
  if (!idx.users[code]) return false;
  delete idx.users[code];
  writeIndex(idx);
  fs.rmSync(userDir(code), { recursive: true, force: true });
  return true;
}

function touch(code) {
  const idx = readIndex();
  if (idx.users[code]) {
    idx.users[code].lastActive = new Date().toISOString();
    writeIndex(idx);
  }
}

function readJson(code, file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(userDir(code), file), 'utf8').replace(/^﻿/, ''));
  } catch {
    return null;
  }
}

function writeJson(code, file, data) {
  fs.mkdirSync(userDir(code), { recursive: true });
  fs.writeFileSync(path.join(userDir(code), file), JSON.stringify(data));
}

function listUsers() {
  const idx = readIndex();
  return Object.entries(idx.users).map(([code, meta]) => {
    const profile = readJson(code, 'profile.json');
    const time = readJson(code, 'time.json');
    let qCorrect = 0, qTotal = 0;
    for (const st of Object.values(profile?.topicStats || {})) {
      qCorrect += st.correct;
      qTotal += st.total;
    }
    return {
      code,
      name: meta.name || profile?.userName || '',
      created: meta.created,
      lastActive: meta.lastActive,
      currentDay: profile?.currentDay ?? null,
      placementScore: profile?.placement?.overall ?? null,
      studyTotal: time?.total || 0,
      questionsAnswered: qTotal,
      accuracy: qTotal ? Math.round((qCorrect / qTotal) * 100) : null,
      vocabCount: profile?.vocabLearned?.length || 0
    };
  });
}

module.exports = { ensure, userExists, createUser, deleteUser, touch, readJson, writeJson, listUsers };
