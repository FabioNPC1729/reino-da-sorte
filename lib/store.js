'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const REMOTE_URL = String(process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const REMOTE_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const REMOTE_KEY = String(process.env.UPSTASH_DB_KEY || 'reino-da-sorte:db').trim();
const REMOTE_ENABLED = !!(REMOTE_URL && REMOTE_TOKEN);
const REMOTE_TIMEOUT_MS = 12000;

let remoteTimer = null;
let remoteLoop = null;
let remotePending = null;
let remoteLastSyncAt = 0;
let remoteLastError = null;

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadDbFile() {
  if (!fs.existsSync(DB_FILE)) return null;
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  if (!raw.trim()) return null;
  return JSON.parse(raw);
}

function isRemoteEnabled() { return REMOTE_ENABLED; }

function remoteInfo() {
  return {
    mode: REMOTE_ENABLED ? 'upstash' : 'local',
    key: REMOTE_ENABLED ? REMOTE_KEY : null,
    pending: !!remotePending,
    lastSyncAt: remoteLastSyncAt || null,
    lastError: remoteLastError || null
  };
}

async function fetchRemote(method, pathname, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REMOTE_TIMEOUT_MS);
  try {
    const headers = { Authorization: 'Bearer ' + REMOTE_TOKEN };
    if (body !== undefined) headers['Content-Type'] = 'text/plain; charset=utf-8';
    const res = await fetch(REMOTE_URL + pathname, { method, headers, body, signal: ctrl.signal });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error('Upstash HTTP ' + res.status + (text ? ' — ' + text.slice(0, 160) : ''));
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function loadRemoteDb() {
  if (!REMOTE_ENABLED) return null;
  const data = await fetchRemote('GET', '/get/' + encodeURIComponent(REMOTE_KEY));
  if (!data || data.result == null) return null;
  const raw = typeof data.result === 'string' ? data.result : JSON.stringify(data.result);
  if (!raw.trim()) return null;
  return JSON.parse(raw);
}

function scheduleRemoteFlush(delayMs) {
  if (!REMOTE_ENABLED || !remotePending) return;
  if (remoteTimer) return;
  remoteTimer = setTimeout(() => {
    remoteTimer = null;
    flushRemote().catch((err) => { remoteLastError = err.message; });
  }, Math.max(0, delayMs || 0));
  if (remoteTimer.unref) remoteTimer.unref();
}

function flushRemote() {
  if (!REMOTE_ENABLED) return Promise.resolve(false);
  if (remoteLoop) return remoteLoop;
  remoteLoop = (async () => {
    try {
      while (remotePending) {
        const json = remotePending;
        remotePending = null;
        try {
          await fetchRemote('POST', '/set/' + encodeURIComponent(REMOTE_KEY), json);
          remoteLastSyncAt = Date.now();
          remoteLastError = null;
        } catch (err) {
          if (!remotePending) remotePending = json;
          remoteLastError = err.message;
          console.error('[db] Falha ao sincronizar com o Upstash:', err.message);
          scheduleRemoteFlush(4000);
          return false;
        }
      }
      return true;
    } finally {
      remoteLoop = null;
      if (remotePending) scheduleRemoteFlush(300);
    }
  })();
  return remoteLoop;
}

function saveDb(db) {
  ensureDataDir();
  const json = JSON.stringify(db);
  const tmp = DB_FILE + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, json);
  fs.renameSync(tmp, DB_FILE);
  if (REMOTE_ENABLED) {
    remotePending = json;
    flushRemote().catch((err) => { remoteLastError = err.message; });
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return 'scrypt$' + salt + '$' + hash;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const calc = crypto.scryptSync(String(password), parts[1], 64);
    const expected = Buffer.from(parts[2], 'hex');
    return expected.length === calc.length && crypto.timingSafeEqual(calc, expected);
  } catch (err) {
    return false;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}

module.exports = {
  DATA_DIR,
  DB_FILE,
  ensureDataDir,
  loadDbFile,
  saveDb,
  isRemoteEnabled,
  loadRemoteDb,
  flushRemote,
  remoteInfo,
  hashPassword,
  verifyPassword,
  hashToken,
  randomToken
};
