'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./lib/store');
const game = require('./lib/game');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'admin123';
const USER_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const MAX_BODY = 64 * 1024;

let db = null;

const SSE_CLIENTS = new Set();
const RATE_BUCKETS = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/svg+xml'
};

const STATIC_FILES = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/style.css': 'style.css',
  '/app.js': 'app.js',
  '/admin': 'admin.html',
  '/admin.html': 'admin.html',
  '/admin.css': 'admin.css',
  '/admin.js': 'admin.js',
  '/icon.svg': 'icon.svg',
  '/favicon.svg': 'icon.svg',
  '/favicon.ico': 'icon.svg',
  '/manifest.webmanifest': 'manifest.webmanifest',
  '/robots.txt': 'robots.txt'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'self'; form-action 'self'"
};

/* ------------------------------------------------------------------ */
/* Database inicialization                                             */
/* ------------------------------------------------------------------ */

function seedDatabase(now) {
  const cfg = db.config;
  const botDefs = [
    { username: 'bot_luna', name: 'Luna', avatar: '🦊', village: 3, built: 2, stars: 32, coins: 24500, spins: 48, shields: 2 },
    { username: 'bot_rafa', name: 'Rafa', avatar: '🐼', village: 2, built: 3, stars: 21, coins: 18200, spins: 35, shields: 1 },
    { username: 'bot_bia', name: 'Bia', avatar: '🦄', village: 4, built: 1, stars: 47, coins: 41000, spins: 62, shields: 3 },
    { username: 'bot_zeca', name: 'Zeca', avatar: '🐸', village: 2, built: 0, stars: 12, coins: 12800, spins: 27, shields: 0 }
  ];
  for (const def of botDefs) {
    const bot = game.newUser({ username: def.username, name: def.name, isBot: true, avatar: def.avatar }, cfg, now - 86400000);
    bot.village = def.village;
    bot.villageBuilt = [];
    for (let i = 0; i < game.ITEMS_PER_VILLAGE; i++) bot.villageBuilt.push(i < def.built ? game.BUILDS_PER_ITEM : 0);
    bot.stars = def.stars;
    bot.coins = def.coins;
    bot.spins = def.spins;
    bot.shields = def.shields;
    bot.lastSeenAt = now - 3600000;
    db.users[bot.id] = bot;
  }

  const seeded = game.seedDefaultEvents(db, now);
  game.addFeed(db, { type: 'system', icon: '🏰', text: 'O Reino da Sorte abriu os portões. Gire, construa e domine o ranking!' }, now);
  game.addFeed(db, { type: 'system', icon: '🍯', text: 'Evento "' + seeded.bar.name + '" no ar: colete giros, baús de cartas e o grande prêmio!' }, now - 1000);
  game.addFeed(db, { type: 'system', icon: '🏆', text: 'Torneio "' + seeded.tourney.name + '": giros + moedas para o pódio!' }, now - 2000);
}

async function initDb() {
  let loaded = null;
  let loadedFromRemote = false;
  if (store.isRemoteEnabled()) {
    let lastErr = null;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try { loaded = await store.loadRemoteDb(); lastErr = null; break; }
      catch (err) { lastErr = err; console.error('[db] Falha ao ler Upstash (tentativa ' + attempt + '/5):', err.message); await new Promise((r) => setTimeout(r, 2000)); }
    }
    if (lastErr) throw new Error('Não foi possível carregar o banco do Upstash: ' + lastErr.message);
    if (loaded) {
      loadedFromRemote = true;
      console.log('[db] Banco carregado do Upstash (' + Object.keys(loaded.users || {}).length + ' contas).');
    }
  }
  if (!loaded) {
    try { loaded = store.loadDbFile(); } catch (err) { console.error('[db] Falha ao ler banco existente, criando backup e recomeçando:', err.message); try { fs.copyFileSync(store.DB_FILE, store.DB_FILE + '.broken-' + Date.now()); } catch (e) {} }
  }
  const now = Date.now();
  if (loaded && loaded.users && loaded.config) {
    db = loaded;
    const beforeVersion = Math.max(0, Math.floor(Number((db.meta && db.meta.version) || 0)));
    if (beforeVersion < 2) game.migrateDatabase(db, now);
    const defaults = game.defaultConfig();
    db.config = Object.assign(defaults, db.config || {});
    if (!Array.isArray(db.config.symbols) || db.config.symbols.length !== game.SYMBOL_IDS.length || db.config.symbols.some((s) => !game.SYMBOL_IDS.includes(s.id))) db.config.symbols = defaults.symbols;
    db.config.symbols = db.config.symbols.map((s) => Object.assign({}, defaults.symbols.find((d) => d.id === s.id) || {}, s));
    if (!db.config.announcement) db.config.announcement = defaults.announcement;
    db.meta = Object.assign({ version: 2, createdAt: now, totalSpins: 0, totalCoinsWon: 0, tripleCounter: 0 }, db.meta || {});
    db.events = db.events || {};
    db.forcedSpins = Array.isArray(db.forcedSpins) ? db.forcedSpins : [];
    db.feed = Array.isArray(db.feed) ? db.feed : [];
    db.notifications = db.notifications || {};
    db.sessions = db.sessions || {};
    db.audit = Array.isArray(db.audit) ? db.audit : [];
    db.spinLogs = Array.isArray(db.spinLogs) ? db.spinLogs : [];
    db.dailyStats = db.dailyStats || {};
    for (const u of Object.values(db.users)) game.normalizeUser(u, db.config);
    let sessionsChanged = false;
    for (const [key, s] of Object.entries(db.sessions)) {
      if (!s || s.exp < now) { delete db.sessions[key]; sessionsChanged = true; }
    }
    const migrated = beforeVersion < 2;
    if (sessionsChanged || migrated || (store.isRemoteEnabled() && !loadedFromRemote)) saveDb();
    if (migrated) console.log('[db] Banco migrado para a versão 2 (Coin Master-like).');
    console.log('[db] Banco carregado (' + Object.keys(db.users).length + ' contas) — origem: ' + (loadedFromRemote ? 'Upstash' : store.DB_FILE) + '.');
    return;
  }

  const cfg = game.defaultConfig();
  db = {
    meta: { version: 2, createdAt: now, totalSpins: 0, totalCoinsWon: 0, tripleCounter: 0 },
    config: cfg,
    admin: { username: ADMIN_USER, passwordHash: store.hashPassword(ADMIN_PASS), passwordUpdatedAt: now },
    users: {},
    events: {},
    forcedSpins: [],
    feed: [],
    notifications: {},
    sessions: {},
    audit: [],
    spinLogs: [],
    dailyStats: {}
  };
  seedDatabase(now);
  saveDb();
  console.log('[db] Banco novo criado' + (store.isRemoteEnabled() ? ' e enviado para o Upstash.' : ' em ' + store.DB_FILE + '.'));
  console.log('[admin] Usuário inicial: ' + ADMIN_USER + (ADMIN_PASS === 'admin123' ? ' | senha padrão: admin123 (troque no painel!)' : ' | senha definida por ADMIN_PASSWORD'));
}

function saveDb() { store.saveDb(db); }

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function nowMs() { return Date.now(); }

function baseHeaders(extra) {
  return Object.assign({}, SECURITY_HEADERS, { 'Cache-Control': 'no-store' }, extra || {});
}

function sendJson(res, status, obj, extraHeaders) {
  if (res.writableEnded) return;
  const body = JSON.stringify(obj);
  res.writeHead(status, baseHeaders(Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, extraHeaders || {})));
  res.end(body);
}

function sendError(res, status, message, extra) {
  sendJson(res, status, Object.assign({ ok: false, error: message }, extra || {}));
}

function sendText(res, status, text, headers) {
  if (res.writableEnded) return;
  res.writeHead(status, baseHeaders(Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, headers || {})));
  res.end(text);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { tooLarge = true; return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return reject(Object.assign(new Error('Requisição muito grande.'), { status: 413 }));
      if (!chunks.length) return resolve({});
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!data || typeof data !== 'object' || Array.isArray(data)) return reject(Object.assign(new Error('Dados inválidos.'), { status: 400 }));
        resolve(data);
      } catch (err) {
        reject(Object.assign(new Error('JSON inválido.'), { status: 400 }));
      }
    });
    req.on('error', () => reject(Object.assign(new Error('Falha na requisição.'), { status: 400 })));
  });
}

function ipOf(req) {
  if (TRUST_PROXY) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (fwd) return fwd;
  }
  return req.socket.remoteAddress || 'desconhecido';
}

function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let arr = RATE_BUCKETS.get(key);
  if (!arr) { arr = []; RATE_BUCKETS.set(key, arr); }
  while (arr.length && arr[0] <= now - windowMs) arr.shift();
  if (arr.length >= limit) return false;
  arr.push(now);
  if (RATE_BUCKETS.size > 4000) {
    for (const [k, v] of RATE_BUCKETS) {
      if (!v.length || v[v.length - 1] < now - 3600000) RATE_BUCKETS.delete(k);
    }
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Auth & sessions                                                     */
/* ------------------------------------------------------------------ */

function bearerToken(req) {
  const h = String(req.headers.authorization || '');
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}

function authFromToken(token) {
  if (!token) return null;
  const key = store.hashToken(token);
  const s = db.sessions[key];
  if (!s) return null;
  if (s.exp < Date.now()) { delete db.sessions[key]; return null; }
  if (s.role === 'admin') {
    if (s.userId !== db.admin.username) return null;
    return { role: 'admin', sessionKey: key, admin: db.admin };
  }
  const user = db.users[s.userId];
  if (!user) { delete db.sessions[key]; return null; }
  return { role: 'user', user, sessionKey: key, banned: !!user.banned };
}

function authFromRequest(req) { return authFromToken(bearerToken(req)); }

function createSession(role, userId, ttlMs) {
  const token = store.randomToken();
  db.sessions[store.hashToken(token)] = { role, userId: userId || null, exp: Date.now() + ttlMs, createdAt: Date.now() };
  return token;
}

function invalidateUserSessions(userId, exceptKey) {
  for (const [key, s] of Object.entries(db.sessions)) {
    if (s.role === 'user' && s.userId === userId && key !== exceptKey) delete db.sessions[key];
  }
}

function sanitizeName(raw, fallback, min = 2, max = 24) {
  const name = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < min || name.length > max) return null;
  return name;
}

function requireUser(req, res) {
  const auth = authFromRequest(req);
  if (!auth || auth.role !== 'user') { sendError(res, 401, 'Faça login para continuar.'); return null; }
  if (auth.banned) {
    sendError(res, 403, 'Sua conta está suspensa.' + (auth.user.banReason ? ' Motivo: ' + auth.user.banReason : ''), { banned: true });
    return null;
  }
  return auth;
}

function requireAdmin(req, res) {
  const auth = authFromRequest(req);
  if (!auth || auth.role !== 'admin') { sendError(res, 401, 'Acesso restrito ao administrador.'); return null; }
  return auth;
}

/* ------------------------------------------------------------------ */
/* SSE realtime                                                        */
/* ------------------------------------------------------------------ */

function onlineUserIds() {
  const set = new Set();
  for (const c of SSE_CLIENTS) if (c.role === 'user') set.add(c.userId);
  return set;
}
function onlineCount() { return onlineUserIds().size; }

function sseSend(client, payload) {
  try {
    if (!client.res.writableEnded) client.res.write('data: ' + JSON.stringify(payload) + '\n\n');
  } catch (err) { /* conexão caiu */ }
}

function broadcast(payload, opts) {
  const o = opts || {};
  for (const c of SSE_CLIENTS) {
    if (c.role === 'admin' && o.admins === false) continue;
    if (c.role === 'user' && o.players === false) continue;
    sseSend(c, payload);
  }
}

function sendToUser(userId, payload) {
  for (const c of SSE_CLIENTS) if (c.role === 'user' && c.userId === userId) sseSend(c, payload);
}

function notifyAdmins(payload) {
  for (const c of SSE_CLIENTS) if (c.role === 'admin') sseSend(c, payload);
}

function broadcastPresence() {
  broadcast({ type: 'presence', online: onlineCount() });
}

function closeUserConnections(userId, reason) {
  for (const c of Array.from(SSE_CLIENTS)) {
    if (c.role === 'user' && c.userId === userId) {
      sseSend(c, { type: 'logout', reason: reason || 'Sua sessão foi encerrada.' });
      try { c.res.end(); } catch (err) {}
      SSE_CLIENTS.delete(c);
    }
  }
  broadcastPresence();
}

function handleStream(req, res, urlObj) {
  const token = urlObj.searchParams.get('token');
  const auth = authFromToken(token);
  if (!auth) return sendError(res, 401, 'Sessão inválida.');
  if (auth.role === 'user' && auth.banned) return sendError(res, 403, 'Conta suspensa.', { banned: true });
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff'
  });
  res.write(': conectado ao Reino da Sorte\n\n');
  const client = { res, role: auth.role, userId: auth.role === 'user' ? auth.user.id : null };
  SSE_CLIENTS.add(client);
  if (auth.role === 'user') auth.user.lastSeenAt = Date.now();
  sseSend(client, { type: 'hello', online: onlineCount() });
  broadcastPresence();
  notifyAdmins({ type: 'refresh', scope: 'presence' });

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    SSE_CLIENTS.delete(client);
    if (client.role === 'user') { broadcastPresence(); notifyAdmins({ type: 'refresh', scope: 'presence' }); }
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
  res.on('error', cleanup);
}

/* ------------------------------------------------------------------ */
/* Events & feed sync helpers                                          */
/* ------------------------------------------------------------------ */

function syncEvents(now) {
  const result = game.processEvents(db, now || Date.now());
  if (result.changed) {
    saveDb();
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    if (result.started.length || result.ended.length) {
      broadcast({ type: 'refresh', reason: 'event' });
      for (const item of (db.feed || []).slice(0, 4)) {
        if (item.type === 'event' && now - item.ts < 5000) broadcast({ type: 'feed', item });
      }
    }
  }
  return result;
}

function feedIds() { return new Set((db.feed || []).map((f) => f.id)); }

function broadcastNewFeed(ids) {
  const fresh = (db.feed || []).filter((f) => !ids.has(f.id)).reverse();
  for (const item of fresh) broadcast({ type: 'feed', item });
}

function audit(auth, action, details, now) {
  const item = {
    id: 'a_' + game.rid(4), ts: now || Date.now(),
    admin: auth && auth.admin ? auth.admin.username : 'sistema',
    action, details: details || ''
  };
  db.audit.unshift(item);
  if (db.audit.length > 400) db.audit.length = 400;
  return item;
}

/* ------------------------------------------------------------------ */
/* Serializers                                                         */
/* ------------------------------------------------------------------ */

function adminUserSummary(user, now, onlineSet) {
  const info = game.villageInfo(user, db.config);
  return {
    id: user.id, username: user.username, name: user.name, avatar: user.avatar,
    isBot: !!user.isBot, isGuest: !!user.isGuest, vip: !!user.vip, banned: !!user.banned,
    banReason: user.banReason || '', note: user.note || '',
    coins: user.coins, spins: user.spins, stars: user.stars, shields: user.shields,
    betIndex: user.betIndex, village: user.village, villageBuilt: user.villageBuilt.slice(),
    villageName: info.name, builtCount: info.builtCount,
    createdAt: user.createdAt, lastSeenAt: user.lastSeenAt, lastLoginAt: user.lastLoginAt,
    lastSpinAt: user.lastSpinAt || 0, lastDailyDate: user.lastDailyDate || null,
    online: onlineSet ? onlineSet.has(user.id) : false,
    stats: game.clone(user.stats),
    eventProgress: game.clone(user.eventProgress || {})
  };
}

function adminEventView(ev, now) {
  const ranking = game.eventLeaderboard(db, ev);
  return {
    id: ev.id, name: ev.name, description: ev.description || '', emoji: ev.emoji || '🎉',
    type: ev.type, status: ev.status, goal: ev.goal || 0, rate: ev.rate || 1,
    rewardType: ev.rewardType || 'spins', rewardAmount: ev.rewardAmount || 0,
    prizeType: ev.prizeType || 'spins', prizes: Array.isArray(ev.prizes) ? ev.prizes.slice() : [],
    prizeCoins: Array.isArray(ev.prizeCoins) ? ev.prizeCoins.slice() : [0, 0, 0],
    milestones: Array.isArray(ev.milestones) ? ev.milestones.map((m) => Object.assign({}, m)) : [],
    color: ev.color || '#ffb347', startsAt: ev.startsAt || null, endsAt: ev.endsAt || null,
    createdAt: ev.createdAt || null, createdBy: ev.createdBy || '', endedAt: ev.endedAt || null,
    settledAt: ev.settledAt || null, settled: !!ev.settled,
    participants: ranking.length, leaderboard: ranking.slice(0, 20),
    results: ev.results || null,
    activeNow: ev.status === 'active' && now >= (ev.startsAt || 0) && (!ev.endsAt || now < ev.endsAt)
  };
}

function adminForcedView(f, now) {
  const target = f.userId ? db.users[f.userId] : null;
  return {
    id: f.id, userId: f.userId || null, userName: target ? target.name : 'Todos os jogadores',
    symbols: f.symbols.slice(), remaining: f.remaining, initial: f.initial || f.remaining,
    note: f.note || '', createdAt: f.createdAt, createdBy: f.createdBy || 'admin'
  };
}

function buildAdminOverview(now) {
  const users = Object.values(db.users);
  const real = users.filter((u) => !u.isBot);
  const bots = users.filter((u) => u.isBot);
  const today = game.dateKey(now);
  const ds = db.dailyStats[today] || { spins: 0, coinsWon: 0, coinsSpent: 0, newUsers: 0, eventClaims: 0 };
  const chart = [];
  for (let i = 6; i >= 0; i--) {
    const t = now - i * 86400000;
    const key = game.dateKey(t);
    const d = db.dailyStats[key] || { spins: 0, coinsWon: 0, coinsSpent: 0, newUsers: 0, eventClaims: 0 };
    chart.push({ date: key, spins: d.spins, coinsWon: d.coinsWon, newUsers: d.newUsers, coinsSpent: d.coinsSpent });
  }
  const events = Object.values(db.events)
    .sort((a, b) => ((b.status === 'active' ? 1 : 0) - (a.status === 'active' ? 1 : 0)) || (b.createdAt || 0) - (a.createdAt || 0))
    .map((ev) => adminEventView(ev, now));
  const activeEventCount = events.filter((e) => e.activeNow).length;
  const sumCoins = (list) => list.reduce((sum, u) => sum + (u.coins || 0), 0);
  const tripleEvery = Math.max(0, Math.floor(Number(db.config.tripleEverySpins) || 0));
  const tripleSince = Math.max(0, Math.floor(Number(db.meta.tripleCounter) || 0));
  return {
    ok: true, serverTime: now, config: game.publicConfig(db.config),
    tripleCounter: {
      every: tripleEvery, since: tripleSince,
      until: tripleEvery > 0 ? Math.max(0, tripleEvery - tripleSince) : null,
      symbol: 'event'
    },
    stats: {
      totalPlayers: real.length, totalBots: bots.length, online: onlineCount(),
      guests: real.filter((u) => u.isGuest).length, banned: users.filter((u) => u.banned).length,
      vip: users.filter((u) => u.vip).length,
      newToday: ds.newUsers, spinsToday: ds.spins, coinsWonToday: ds.coinsWon, coinsSpentToday: ds.coinsSpent,
      claimsToday: ds.eventClaims, activeEvents: activeEventCount,
      totalSpins: db.meta.totalSpins || 0, totalCoinsWon: db.meta.totalCoinsWon || 0,
      coinsInCirculation: sumCoins(users), coinsRealPlayers: sumCoins(real), coinsBots: sumCoins(bots),
      totalAccounts: users.length
    },
    chart,
    events,
    forcedSpins: (db.forcedSpins || []).map((f) => adminForcedView(f, now)),
    feed: (db.feed || []).slice(0, 60),
    audit: (db.audit || []).slice(0, 100),
    spinLogs: (db.spinLogs || []).slice(0, 40)
  };
}

function eventInputFromBody(body) {
  const keys = ['name', 'description', 'emoji', 'type', 'goal', 'rate', 'rewardType', 'rewardAmount', 'prizeType', 'prizes', 'prizeCoins', 'milestones', 'color', 'startsAt', 'endsAt'];
  const out = {};
  for (const k of keys) if (k in body) out[k] = body[k];
  return out;
}

/* ------------------------------------------------------------------ */
/* Player API handlers                                                 */
/* ------------------------------------------------------------------ */

async function handlePlayerApi(req, res, pathname, urlObj) {
  const method = req.method;
  const now = nowMs();

  if (method === 'GET' && pathname === '/api/public/info') {
    const c = db.config;
    return sendJson(res, 200, {
      ok: true, gameName: c.gameName, tagline: c.tagline, accentColor: c.accentColor,
      maintenance: c.maintenance, maintenanceMessage: c.maintenanceMessage,
      registrationOpen: c.registrationOpen, serverTime: now
    });
  }

  if (method === 'GET' && pathname === '/api/health') {
    const st = store.remoteInfo();
    return sendJson(res, 200, { ok: true, status: 'online', players: Object.keys(db.users).length, online: onlineCount(), uptime: Math.round(process.uptime()), storage: { mode: st.mode, pending: st.pending, lastSyncAt: st.lastSyncAt, lastError: st.lastError } });
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const ip = ipOf(req);
    if (!rateLimit('register:' + ip, 12, 10 * 60 * 1000)) return sendError(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
    if (!db.config.registrationOpen) return sendError(res, 403, 'Os cadastros estão temporariamente fechados pelo administrador.');
    const body = await readJson(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return sendError(res, 400, 'O usuário deve ter de 3 a 20 caracteres, usando letras, números ou _ (sem espaços).');
    if (password.length < 6 || password.length > 72) return sendError(res, 400, 'A senha deve ter entre 6 e 72 caracteres.');
    const lower = username.toLowerCase();
    if (lower.startsWith('bot_')) return sendError(res, 400, 'Este nome de usuário é reservado.');
    if (Object.values(db.users).some((u) => u.usernameLower === lower)) return sendError(res, 409, 'Este nome de usuário já está em uso.');
    const displayName = sanitizeName(body.name, username, 2, 24) || username;
    const user = game.newUser({
      username, name: displayName, passwordHash: store.hashPassword(password),
      avatar: game.AVATARS[crypto.randomInt(0, game.AVATARS.length)]
    }, db.config, now);
    db.users[user.id] = user;
    const token = createSession('user', user.id, USER_SESSION_MS);
    game.ensureDailyStats(db, now).newUsers += 1;
    game.addFeed(db, { type: 'join', icon: '👋', actorId: user.id, actorName: user.name, text: user.name + ' entrou no reino! Deseje boas-vindas.' }, now);
    saveDb();
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, { ok: true, token, user: game.publicUser(user, db.config, now) });
  }

  if (method === 'POST' && pathname === '/api/auth/guest') {
    const ip = ipOf(req);
    if (!rateLimit('guest:' + ip, 8, 10 * 60 * 1000)) return sendError(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
    if (!db.config.registrationOpen) return sendError(res, 403, 'Os cadastros estão temporariamente fechados pelo administrador.');
    let username = '';
    do { username = 'convidado_' + game.rid(3); } while (Object.values(db.users).some((u) => u.usernameLower === username));
    const name = 'Convidado ' + crypto.randomInt(1000, 9999);
    const user = game.newUser({ username, name, passwordHash: null, isGuest: true, avatar: game.AVATARS[crypto.randomInt(0, game.AVATARS.length)] }, db.config, now);
    db.users[user.id] = user;
    const token = createSession('user', user.id, USER_SESSION_MS);
    game.ensureDailyStats(db, now).newUsers += 1;
    game.addFeed(db, { type: 'join', icon: '👋', actorId: user.id, actorName: user.name, text: user.name + ' entrou no reino como convidado.' }, now);
    saveDb();
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, { ok: true, token, user: game.publicUser(user, db.config, now) });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const ip = ipOf(req);
    if (!rateLimit('login:' + ip, 30, 10 * 60 * 1000)) return sendError(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
    const body = await readJson(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = Object.values(db.users).find((u) => u.usernameLower === username && !u.isBot);
    if (!user || !user.passwordHash || !store.verifyPassword(password, user.passwordHash)) return sendError(res, 401, 'Usuário ou senha inválidos.');
    if (user.banned) return sendError(res, 403, 'Sua conta está suspensa.' + (user.banReason ? ' Motivo: ' + user.banReason : ''), { banned: true });
    const token = createSession('user', user.id, USER_SESSION_MS);
    user.lastLoginAt = now;
    user.lastSeenAt = now;
    saveDb();
    notifyAdmins({ type: 'refresh', scope: 'presence' });
    return sendJson(res, 200, { ok: true, token, user: game.publicUser(user, db.config, now) });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const auth = authFromRequest(req);
    if (auth && auth.role === 'user') { delete db.sessions[auth.sessionKey]; saveDb(); }
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/stream') {
    return handleStream(req, res, urlObj);
  }

  const auth = requireUser(req, res);
  if (!auth) return;
  const user = auth.user;
  const cfg = db.config;

  if (method === 'GET' && pathname === '/api/game/state') {
    syncEvents(now);
    const regenerated = game.applySpinRegen(user, cfg, now);
    const seenChanged = !user.lastSeenAt || now - user.lastSeenAt > 30000;
    user.lastSeenAt = now;
    if (regenerated > 0 || seenChanged) saveDb();
    return sendJson(res, 200, game.buildState(db, user, cfg, now, onlineCount()));
  }

  if (method === 'PATCH' && pathname === '/api/me') {
    const body = await readJson(req);
    let changed = false;
    if ('name' in body) {
      const name = sanitizeName(body.name, user.name, 2, 24);
      if (!name) return sendError(res, 400, 'O nome deve ter entre 2 e 24 caracteres.');
      user.name = name; changed = true;
    }
    if ('avatar' in body) {
      if (!game.AVATARS.includes(body.avatar)) return sendError(res, 400, 'Avatar inválido.');
      user.avatar = body.avatar; changed = true;
    }
    if (changed) {
      user.lastSeenAt = now; saveDb();
      notifyAdmins({ type: 'refresh', scope: 'overview' });
    }
    return sendJson(res, 200, game.buildState(db, user, cfg, now, onlineCount()));
  }

  if (method === 'POST' && pathname === '/api/notifications/read') {
    const list = (db.notifications && db.notifications[user.id]) || [];
    let changed = false;
    for (const n of list) if (!n.read) { n.read = true; changed = true; }
    if (changed) saveDb();
    return sendJson(res, 200, { ok: true, unread: 0 });
  }

  if (method === 'POST' && pathname === '/api/game/spin') {
    if (cfg.maintenance) return sendError(res, 503, cfg.maintenanceMessage || 'Servidor em manutenção.', { maintenance: true });
    if (!rateLimit('spin:' + user.id, 150, 60 * 1000)) return sendError(res, 429, 'Você está girando rápido demais. Respire e tente de novo!');
    if (now - (user.lastSpinAt || 0) < 90) return sendError(res, 429, 'Aguarde um instante entre os giros.');
    const body = await readJson(req);
    const bet = Number(body.bet);
    const ids = feedIds();
    const result = game.spin(db, cfg, user, bet, now);
    if (result.error) {
      if (result.code === 'maintenance') return sendError(res, 503, result.error, { maintenance: true });
      if (result.code === 'pending_action') return sendError(res, 409, result.error, { pendingAction: result.pendingAction || null });
      return sendError(res, 400, result.error);
    }
    user.lastSeenAt = now;
    saveDb();
    broadcastNewFeed(ids);
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, {
      ok: true, outcome: result.outcome,
      state: game.buildState(db, user, cfg, now, onlineCount())
    });
  }

  if (method === 'POST' && pathname === '/api/game/action') {
    if (cfg.maintenance) return sendError(res, 503, cfg.maintenanceMessage || 'Servidor em manutenção.', { maintenance: true });
    if (!rateLimit('action:' + user.id, 120, 60 * 1000)) return sendError(res, 429, 'Muitas ações em pouco tempo.');
    const body = await readJson(req);
    const ids = feedIds();
    const result = game.resolvePendingAction(db, cfg, user, body, now);
    if (result.error) {
      if (result.code === 'maintenance') return sendError(res, 503, result.error, { maintenance: true });
      const status = result.code === 'no_pending' || result.code === 'expired' ? 409 : 400;
      return sendError(res, status, result.error, { code: result.code, state: game.buildState(db, user, cfg, now, onlineCount()) });
    }
    user.lastSeenAt = now;
    saveDb();
    broadcastNewFeed(ids);
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, {
      ok: true, result: result.result,
      state: game.buildState(db, user, cfg, now, onlineCount())
    });
  }

  if (method === 'POST' && pathname === '/api/game/pending/cancel') {
    game.cancelPendingAction(user);
    saveDb();
    return sendJson(res, 200, { ok: true, state: game.buildState(db, user, cfg, now, onlineCount()) });
  }

  if (method === 'POST' && pathname === '/api/game/pet/tiger') {
    const body = await readJson(req);
    const result = game.toggleTiger(user, typeof body.active === 'boolean' ? body.active : undefined);
    saveDb();
    return sendJson(res, 200, { ok: true, tigerActive: result.tigerActive, state: game.buildState(db, user, cfg, now, onlineCount()) });
  }

  if (method === 'POST' && pathname === '/api/game/loki') {
    if (cfg.maintenance) return sendError(res, 503, cfg.maintenanceMessage || 'Servidor em manutenção.', { maintenance: true });
    if (!rateLimit('loki:' + user.id, 30, 60 * 1000)) return sendError(res, 429, 'Calma! A Roda de Loki precisa descansar.');
    const ids = feedIds();
    const result = game.spinLokiWheel(db, cfg, user, now);
    if (result.error) {
      const status = result.code === 'cooldown' ? 429 : 400;
      return sendError(res, status, result.error, { code: result.code, readyAt: result.readyAt || 0 });
    }
    user.lastSeenAt = now;
    saveDb();
    broadcastNewFeed(ids);
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, {
      ok: true, index: result.index, prize: result.prize, readyAt: result.readyAt,
      state: game.buildState(db, user, cfg, now, onlineCount())
    });
  }

  if (method === 'POST' && pathname === '/api/game/bet') {
    if (cfg.maintenance) return sendError(res, 503, cfg.maintenanceMessage || 'Servidor em manutenção.', { maintenance: true });
    const body = await readJson(req);
    const idx = Number(body.index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= cfg.bets.length) return sendError(res, 400, 'Aposta inválida.');
    user.betIndex = idx;
    saveDb();
    return sendJson(res, 200, game.buildState(db, user, cfg, now, onlineCount()));
  }

  if (method === 'POST' && pathname === '/api/game/build') {
    if (cfg.maintenance) return sendError(res, 503, cfg.maintenanceMessage || 'Servidor em manutenção.', { maintenance: true });
    if (!rateLimit('build:' + user.id, 120, 60 * 1000)) return sendError(res, 429, 'Muitas construções em pouco tempo.');
    const ids = feedIds();
    const result = game.buildItem(db, cfg, user, now);
    if (result.error) {
      if (result.code === 'maintenance') return sendError(res, 503, result.error, { maintenance: true });
      return sendError(res, 400, result.error);
    }
    user.lastSeenAt = now;
    saveDb();
    broadcastNewFeed(ids);
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, {
      ok: true, builtIndex: result.builtIndex, cost: result.cost, item: result.item,
      progress: result.progress, itemCompleted: result.itemCompleted, starsGain: result.starsGain,
      completed: result.completed, state: game.buildState(db, user, cfg, now, onlineCount())
    });
  }

  if (method === 'POST' && pathname === '/api/game/daily') {
    const result = game.claimDaily(db, cfg, user, now);
    if (result.error) {
      if (result.code === 'maintenance') return sendError(res, 503, result.error, { maintenance: true });
      return sendError(res, 409, result.error);
    }
    saveDb();
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, {
      ok: true, rewards: result.rewards, streak: result.streak,
      state: game.buildState(db, user, cfg, now, onlineCount())
    });
  }

  let m = /^\/api\/events\/([a-zA-Z0-9_]+)\/claim$/.exec(pathname);
  if (method === 'POST' && m) {
    syncEvents(now);
    const ev = db.events[m[1]];
    const ids = feedIds();
    const result = game.claimEvent(db, cfg, ev, user, now);
    if (result.error) {
      if (result.code === 'maintenance') return sendError(res, 503, result.error, { maintenance: true });
      return sendError(res, 400, result.error);
    }
    saveDb();
    broadcastNewFeed(ids);
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, {
      ok: true, reward: result.reward,
      state: game.buildState(db, user, cfg, now, onlineCount())
    });
  }

  return sendError(res, 404, 'Rota não encontrada.');
}

/* ------------------------------------------------------------------ */
/* Admin API handlers                                                  */
/* ------------------------------------------------------------------ */

async function handleAdminApi(req, res, pathname, now) {
  const method = req.method;

  if (method === 'POST' && pathname === '/api/admin/login') {
    const ip = ipOf(req);
    if (!rateLimit('adminlogin:' + ip, 15, 10 * 60 * 1000)) return sendError(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
    const body = await readJson(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const okUser = username.toLowerCase() === String(db.admin.username).toLowerCase();
    const okPass = store.verifyPassword(password, db.admin.passwordHash);
    if (!okUser || !okPass) return sendError(res, 401, 'Usuário ou senha de administrador inválidos.');
    const token = createSession('admin', db.admin.username, ADMIN_SESSION_MS);
    saveDb();
    return sendJson(res, 200, { ok: true, token, admin: { username: db.admin.username } });
  }

  const auth = requireAdmin(req, res);
  if (!auth) return;

  if (method === 'POST' && pathname === '/api/admin/logout') {
    delete db.sessions[auth.sessionKey]; saveDb();
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/password') {
    const body = await readJson(req);
    const current = String(body.currentPassword || '');
    const next = String(body.newPassword || '');
    if (!store.verifyPassword(current, db.admin.passwordHash)) return sendError(res, 403, 'A senha atual está incorreta.');
    if (next.length < 8 || next.length > 72) return sendError(res, 400, 'A nova senha deve ter entre 8 e 72 caracteres.');
    db.admin.passwordHash = store.hashPassword(next);
    db.admin.passwordUpdatedAt = now;
    for (const key of Object.keys(db.sessions)) {
      const s = db.sessions[key];
      if (s.role === 'admin' && key !== auth.sessionKey) delete db.sessions[key];
    }
    audit(auth, 'Senha do administrador alterada', 'Outras sessões administrativas foram encerradas.', now);
    saveDb();
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/overview') {
    syncEvents(now);
    return sendJson(res, 200, buildAdminOverview(now));
  }

  if (method === 'GET' && pathname === '/api/admin/audit') {
    return sendJson(res, 200, { ok: true, audit: (db.audit || []).slice(0, 300) });
  }

  if (method === 'PATCH' && pathname === '/api/admin/config') {
    const body = await readJson(req);
    const result = game.applyConfigPatch(db.config, body);
    if (result.error) return sendError(res, 400, result.error);
    const before = db.config;
    const changedKeys = Object.keys(body).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(result.config[k]));
    if (!changedKeys.length) return sendJson(res, 200, { ok: true, config: game.publicConfig(db.config), changed: [] });
    db.config = result.config;
    if (before.maintenance !== db.config.maintenance) {
      game.addFeed(db, {
        type: 'system', icon: db.config.maintenance ? '🛠️' : '✅',
        text: db.config.maintenance ? 'O reino entrou em manutenção. Voltamos logo!' : 'Manutenção concluída! O reino está aberto novamente.'
      }, now);
    }
    audit(auth, 'Configurações atualizadas', 'Campos: ' + changedKeys.join(', '), now);
    saveDb();
    broadcast({ type: 'refresh', reason: db.config.maintenance !== before.maintenance ? 'maintenance' : 'config' });
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, { ok: true, config: game.publicConfig(db.config), changed: changedKeys });
  }

  if (method === 'POST' && pathname === '/api/admin/broadcast') {
    const body = await readJson(req);
    const title = sanitizeName(body.title, '', 2, 60);
    const rawText = String(body.text == null ? '' : body.text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    const icon = String(body.icon || '📣').trim().slice(0, 8) || '📣';
    if (!title) return sendError(res, 400, 'O título da transmissão deve ter entre 2 e 60 caracteres.');
    if (rawText.length < 1 || rawText.length > 240) return sendError(res, 400, 'A mensagem deve ter entre 1 e 240 caracteres.');
    let count = 0;
    for (const u of Object.values(db.users)) {
      if (u.isBot || u.banned) continue;
      game.notify(db, u.id, { title, text: rawText, icon, type: 'broadcast' }, now);
      count++;
    }
    const feedItem = game.addFeed(db, { type: 'broadcast', icon, text: title + ': ' + rawText }, now);
    audit(auth, 'Transmissão enviada', title + ' | ' + rawText, now);
    saveDb();
    broadcast({ type: 'broadcast', title, text: rawText, icon });
    broadcast({ type: 'feed', item: feedItem });
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, { ok: true, recipients: count });
  }

  if (method === 'GET' && pathname === '/api/admin/users') {
    const q = String(urlObjSearch(req) || '').trim().toLowerCase();
    const filter = String(new URL(req.url, 'http://localhost').searchParams.get('filter') || 'all');
    const onlineSet = onlineUserIds();
    let list = Object.values(db.users).map((u) => adminUserSummary(u, now, onlineSet));
    if (q) list = list.filter((u) => (u.name + ' ' + u.username + ' ' + u.id).toLowerCase().includes(q));
    if (filter === 'real') list = list.filter((u) => !u.isBot);
    else if (filter === 'bots') list = list.filter((u) => u.isBot);
    else if (filter === 'online') list = list.filter((u) => u.online);
    else if (filter === 'banned') list = list.filter((u) => u.banned);
    else if (filter === 'guests') list = list.filter((u) => u.isGuest);
    else if (filter === 'vip') list = list.filter((u) => u.vip);
    list.sort((a, b) => (Number(b.online) - Number(a.online)) || ((b.lastSeenAt || 0) - (a.lastSeenAt || 0)) || ((b.createdAt || 0) - (a.createdAt || 0)));
    return sendJson(res, 200, { ok: true, users: list, total: list.length, online: onlineSet.size, filter, query: q });
  }

  let m = /^\/api\/admin\/users\/([a-zA-Z0-9_]+)$/.exec(pathname);
  if (m && method === 'PATCH') return adminPatchUser(req, res, auth, m[1], now);
  if (m && method === 'DELETE') return adminDeleteUser(req, res, auth, m[1], now);
  m = /^\/api\/admin\/users\/([a-zA-Z0-9_]+)\/grant$/.exec(pathname);
  if (m && method === 'POST') return adminGrantUser(req, res, auth, m[1], now);
  m = /^\/api\/admin\/users\/([a-zA-Z0-9_]+)\/reset$/.exec(pathname);
  if (m && method === 'POST') return adminResetUser(req, res, auth, m[1], now);
  m = /^\/api\/admin\/users\/([a-zA-Z0-9_]+)\/notify$/.exec(pathname);
  if (m && method === 'POST') return adminNotifyUser(req, res, auth, m[1], now);

  if (method === 'POST' && pathname === '/api/admin/forced') return adminCreateForced(req, res, auth, now);
  m = /^\/api\/admin\/forced\/([a-zA-Z0-9_]+)$/.exec(pathname);
  if (m && method === 'DELETE') {
    const entry = (db.forcedSpins || []).find((f) => f.id === m[1]);
    if (!entry) return sendError(res, 404, 'Giro forçado não encontrado.');
    db.forcedSpins = db.forcedSpins.filter((f) => f.id !== m[1]);
    audit(auth, 'Giro forçado removido', adminForcedView(entry, now).userName + ' | ' + entry.symbols.join(', '), now);
    saveDb();
    notifyAdmins({ type: 'refresh', scope: 'overview' });
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/events') return adminCreateEvent(req, res, auth, now);
  m = /^\/api\/admin\/events\/([a-zA-Z0-9_]+)$/.exec(pathname);
  if (m && method === 'PATCH') return adminPatchEvent(req, res, auth, m[1], now);
  if (m && method === 'DELETE') return adminDeleteEvent(res, auth, m[1], now);
  m = /^\/api\/admin\/events\/([a-zA-Z0-9_]+)\/activate$/.exec(pathname);
  if (m && method === 'POST') return adminActivateEvent(res, auth, m[1], now);
  m = /^\/api\/admin\/events\/([a-zA-Z0-9_]+)\/end$/.exec(pathname);
  if (m && method === 'POST') return adminEndEvent(res, auth, m[1], now);
  m = /^\/api\/admin\/events\/([a-zA-Z0-9_]+)\/grant$/.exec(pathname);
  if (m && method === 'POST') return adminGrantEvent(req, res, auth, m[1], now);

  return sendError(res, 404, 'Rota administrativa não encontrada.');
}

function urlObjSearch(req) {
  try { return new URL(req.url, 'http://localhost').searchParams.get('q') || ''; } catch (err) { return ''; }
}

function parseOptionalInt(value, min, max, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min || n > max) return { error: label + ' inválido (use um inteiro de ' + min + ' a ' + max + ').' };
  return { value: n };
}

/* ----------------------------- Admin users ----------------------------- */

async function adminPatchUser(req, res, auth, userId, now) {
  const user = db.users[userId];
  if (!user) return sendError(res, 404, 'Jogador não encontrado.');
  const body = await readJson(req);
  const cfg = db.config;
  const updates = {};
  const errors = [];
  if ('name' in body) {
    const name = sanitizeName(body.name, user.name, 2, 24);
    if (!name) errors.push('Nome inválido (2 a 24 caracteres).'); else updates.name = name;
  }
  if ('avatar' in body) {
    if (!game.AVATARS.includes(body.avatar)) errors.push('Avatar inválido.'); else updates.avatar = body.avatar;
  }
  for (const [key, label, min, max] of [
    ['coins', 'Moedas', 0, 1000000000000], ['spins', 'Giros', 0, 1000000000],
    ['stars', 'Estrelas', 0, 1000000000], ['shields', 'Escudos', 0, cfg.maxShields],
    ['betIndex', 'Índice de aposta', 0, cfg.bets.length - 1], ['village', 'Vila', 1, 100000]
  ]) {
    if (!(key in body)) continue;
    const r = parseOptionalInt(body[key], min, max, label);
    if (r.error) errors.push(r.error); else updates[key] = r.value;
  }
  if ('banned' in body) {
    if (typeof body.banned !== 'boolean') errors.push('Valor de banimento inválido.'); else updates.banned = body.banned;
  }
  if ('vip' in body) {
    if (typeof body.vip !== 'boolean') errors.push('Valor de VIP inválido.'); else updates.vip = body.vip;
  }
  if ('banReason' in body) {
    const v = String(body.banReason || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (v.length > 140) errors.push('O motivo do banimento pode ter no máximo 140 caracteres.'); else updates.banReason = v;
  }
  if ('note' in body) {
    const v = String(body.note || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (v.length > 300) errors.push('A anotação pode ter no máximo 300 caracteres.'); else updates.note = v;
  }
  if ('villageBuilt' in body) {
    if (!Array.isArray(body.villageBuilt) || body.villageBuilt.length !== game.ITEMS_PER_VILLAGE) errors.push('A lista de construções precisa ter 5 posições.');
    else {
      const steps = [];
      for (const v of body.villageBuilt) {
        if (typeof v === 'boolean') { steps.push(v ? game.BUILDS_PER_ITEM : 0); continue; }
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || n > game.BUILDS_PER_ITEM) { errors.push('Cada construção deve ter de 0 a ' + game.BUILDS_PER_ITEM + ' etapas.'); break; }
        steps.push(n);
      }
      if (steps.length === game.ITEMS_PER_VILLAGE) updates.villageBuilt = steps;
    }
  }
  if (errors.length) return sendError(res, 400, errors[0]);

  const changed = [];
  const wasBanned = !!user.banned;
  for (const key of Object.keys(updates)) {
    if (JSON.stringify(user[key]) !== JSON.stringify(updates[key])) changed.push(key);
  }
  if (!changed.length) {
    const summary = adminUserSummary(user, now, onlineUserIds());
    return sendJson(res, 200, { ok: true, user: summary, changed: [] });
  }
  const villageChanged = changed.includes('village') && !changed.includes('villageBuilt') && updates.village !== user.village;
  const nextBuilt = villageChanged ? new Array(game.ITEMS_PER_VILLAGE).fill(0)
    : (updates.villageBuilt !== undefined ? updates.villageBuilt : user.villageBuilt);
  if (nextBuilt.filter((p) => Number(p) >= game.BUILDS_PER_ITEM).length >= game.ITEMS_PER_VILLAGE) {
    return sendError(res, 400, 'Não deixe os 5 itens concluídos: o 5º item conclui a vila. Reduza alguma etapa ou aumente o número da vila.');
  }
  for (const key of changed) user[key] = updates[key];
  if (villageChanged) user.villageBuilt = nextBuilt.slice();
  user.lastSeenAt = user.lastSeenAt || now;

  let jailed = false;
  if (user.banned && !wasBanned) {
    invalidateUserSessions(user.id);
    closeUserConnections(user.id, 'Sua conta foi suspensa.' + (user.banReason ? ' Motivo: ' + user.banReason : ''));
    jailed = true;
  } else if (!user.banned) {
    sendToUser(user.id, { type: 'refresh', reason: 'admin', toast: '🛠️ Um administrador atualizou sua conta.' });
  }
  const detail = changed.map((k) => k === 'villageBuilt' ? 'villageBuilt=[' + user.villageBuilt.map((b) => String(Number(b) || 0)).join(',') + ']' : k + '=' + String(user[k]).slice(0, 40)).join(', ');
  audit(auth, user.banned && !wasBanned ? 'Jogador banido' : (wasBanned && !user.banned ? 'Jogador desbanido' : 'Jogador editado'), user.name + ' (@' + user.username + '): ' + detail, now);
  saveDb();
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, user: adminUserSummary(user, now, onlineUserIds()), changed, bannedNow: jailed });
}

async function adminDeleteUser(req, res, auth, userId, now) {
  const user = db.users[userId];
  if (!user) return sendError(res, 404, 'Jogador não encontrado.');
  invalidateUserSessions(user.id);
  closeUserConnections(user.id, 'Sua conta foi removida pelo administrador.');
  delete db.users[userId];
  if (db.notifications) delete db.notifications[userId];
  db.forcedSpins = (db.forcedSpins || []).filter((f) => f.userId !== userId);
  for (const ev of Object.values(db.events)) {
    if (ev.results) ev.results = ev.results.filter((r) => r.userId !== userId);
  }
  audit(auth, 'Jogador excluído', user.name + ' (@' + user.username + ' | ' + user.id + ')', now);
  saveDb();
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true });
}

async function adminGrantUser(req, res, auth, userId, now) {
  const user = db.users[userId];
  if (!user) return sendError(res, 404, 'Jogador não encontrado.');
  const body = await readJson(req);
  const cfg = db.config;
  const additions = {};
  const errors = [];
  for (const [key, label, max] of [['coins', 'Moedas', 1000000000000], ['spins', 'Giros', 1000000000], ['stars', 'Estrelas', 1000000000], ['shields', 'Escudos', 1000]]) {
    if (!(key in body)) continue;
    const r = parseOptionalInt(body[key], 0, max, label);
    if (r.error) errors.push(r.error); else if (r.value > 0) additions[key] = r.value;
  }
  if (errors.length) return sendError(res, 400, errors[0]);
  const title = body.title != null ? sanitizeName(body.title, '', 2, 60) : null;
  const rawText = body.text != null ? String(body.text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (body.title != null && !title) return sendError(res, 400, 'Título inválido (2 a 60 caracteres).');
  if (rawText.length > 240) return sendError(res, 400, 'A mensagem pode ter no máximo 240 caracteres.');
  if (!Object.keys(additions).length && !rawText && !title) return sendError(res, 400, 'Informe pelo menos um valor para enviar.');

  const parts = [];
  let actualShields = 0;
  if (additions.coins) { user.coins += additions.coins; parts.push('🪙 +' + game.fmtBR(additions.coins) + ' moedas'); }
  if (additions.spins) { user.spins += additions.spins; parts.push('⚡ +' + game.fmtBR(additions.spins) + ' giros'); }
  if (additions.stars) { user.stars += additions.stars; parts.push('⭐ +' + game.fmtBR(additions.stars) + ' estrelas'); }
  if (additions.shields) {
    const before = user.shields;
    user.shields = Math.min(cfg.maxShields, user.shields + additions.shields);
    actualShields = user.shields - before;
    if (actualShields > 0) parts.push('🛡️ +' + actualShields + ' escudo(s)');
  }
  const notifTitle = title || 'Presente do administrador';
  const notifText = rawText || (parts.length ? parts.join(' · ') : 'Você recebeu uma mensagem do administrador.');
  const icon = String(body.icon || '🎁').trim().slice(0, 8) || '🎁';
  if (!user.isBot && !user.banned) {
    game.notify(db, user.id, { title: notifTitle, text: notifText, icon, type: 'gift' }, now);
    sendToUser(user.id, { type: 'notify', title: notifTitle, text: notifText, icon });
    sendToUser(user.id, { type: 'refresh', reason: 'admin' });
  }
  audit(auth, 'Presente enviado', user.name + ' (@' + user.username + '): ' + (parts.join(', ') || notifTitle), now);
  saveDb();
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, user: adminUserSummary(user, now, onlineUserIds()), given: additions, shieldsGiven: actualShields });
}

async function adminResetUser(req, res, auth, userId, now) {
  const user = db.users[userId];
  if (!user) return sendError(res, 404, 'Jogador não encontrado.');
  game.resetUserProgress(user, db.config, now);
  if (!user.isBot && !user.banned) {
    game.notify(db, user.id, { title: 'Progresso reiniciado', text: 'Um administrador reiniciou o progresso da sua conta. Boa sorte na nova jornada!', icon: '🔄', type: 'admin' }, now);
    sendToUser(user.id, { type: 'refresh', reason: 'admin', toast: '🔄 Seu progresso foi reiniciado pelo administrador.' });
  }
  audit(auth, 'Progresso reiniciado', user.name + ' (@' + user.username + ')', now);
  saveDb();
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, user: adminUserSummary(user, now, onlineUserIds()) });
}

async function adminNotifyUser(req, res, auth, userId, now) {
  const user = db.users[userId];
  if (!user) return sendError(res, 404, 'Jogador não encontrado.');
  const body = await readJson(req);
  const title = sanitizeName(body.title, '', 2, 60);
  const rawText = String(body.text == null ? '' : body.text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const icon = String(body.icon || '📩').trim().slice(0, 8) || '📩';
  if (!title) return sendError(res, 400, 'O título deve ter entre 2 e 60 caracteres.');
  if (rawText.length < 1 || rawText.length > 240) return sendError(res, 400, 'A mensagem deve ter entre 1 e 240 caracteres.');
  if (user.isBot) return sendError(res, 400, 'Bots não recebem notificações.');
  game.notify(db, user.id, { title, text: rawText, icon, type: 'admin' }, now);
  if (!user.banned) sendToUser(user.id, { type: 'notify', title, text: rawText, icon });
  audit(auth, 'Notificação enviada', user.name + ' (@' + user.username + '): ' + title, now);
  saveDb();
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true });
}

/* ----------------------------- Admin roleta ----------------------------- */

async function adminCreateForced(req, res, auth, now) {
  const body = await readJson(req);
  const targetRaw = body.userId == null ? 'all' : String(body.userId);
  let userId = null;
  if (targetRaw !== 'all' && targetRaw !== '') {
    const target = db.users[targetRaw];
    if (!target) return sendError(res, 404, 'Jogador alvo não encontrado.');
    userId = target.id;
  }
  let symbols = null;
  let preset = String(body.preset || '');
  if (preset === 'custom') {
    if (!Array.isArray(body.symbols) || body.symbols.length !== 3 || body.symbols.some((s) => !game.SYMBOL_IDS.includes(s))) {
      return sendError(res, 400, 'Escolha 3 símbolos válidos para o giro personalizado.');
    }
    symbols = body.symbols.slice();
    preset = 'custom';
  } else {
    const p = game.FORCE_PRESETS[preset];
    if (!p) return sendError(res, 400, 'Resultado forçado inválido.');
    symbols = p.symbols.slice();
  }
  const countRaw = body.count == null ? 1 : body.count;
  const r = parseOptionalInt(countRaw, 1, 100, 'Quantidade de giros');
  if (r.error) return sendError(res, 400, r.error);
  const note = String(body.note || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 100);
  const entry = {
    id: 'fs_' + game.rid(5), userId, symbols, remaining: r.value, initial: r.value,
    preset, note, createdAt: now, createdBy: auth.admin.username
  };
  db.forcedSpins.push(entry);
  const targetLabel = userId ? db.users[userId].name + ' (@' + db.users[userId].username + ')' : 'Todos os jogadores';
  audit(auth, 'Giro forçado criado', targetLabel + ' | ' + preset + ' [' + symbols.join(',') + '] x' + r.value + (note ? ' | ' + note : ''), now);
  saveDb();
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, forced: adminForcedView(entry, now) });
}

/* ----------------------------- Admin eventos ----------------------------- */

async function adminCreateEvent(req, res, auth, now) {
  const body = await readJson(req);
  const action = ['draft', 'schedule', 'activate'].includes(body.action) ? body.action : 'draft';
  const fields = eventInputFromBody(body);
  const check = game.normalizeEventFields(fields, null);
  if (check.error) return sendError(res, 400, check.error);
  const f = check.event;

  if (action === 'activate') {
    if (f.endsAt != null && f.endsAt <= now) return sendError(res, 400, 'A data de término precisa estar no futuro.');
    f.startsAt = now;
  } else if (action === 'schedule') {
    if (f.startsAt == null) return sendError(res, 400, 'Informe a data e hora de início para agendar.');
    if (f.startsAt <= now) return sendError(res, 400, 'Para agendar, escolha uma data de início no futuro. Para começar agora, use "Ativar agora".');
    if (f.endsAt != null && f.endsAt <= f.startsAt) return sendError(res, 400, 'O término precisa ser depois do início.');
  }
  const status = action === 'activate' ? 'active' : (action === 'schedule' ? 'scheduled' : 'draft');
  const ev = game.createEvent(db, f, auth.admin.username, now);
  ev.status = status;
  if (status === 'active') {
    game.addFeed(db, { type: 'event', icon: ev.emoji || '🎉', text: 'Evento "' + ev.name + '" começou! Participe agora.' }, now);
  }
  audit(auth, 'Evento criado', ev.name + ' (' + (ev.type === 'progress' ? 'meta ' + ev.goal + ' pts' : 'torneio') + ', ' + status + ')', now);
  saveDb();
  if (status === 'active') broadcast({ type: 'refresh', reason: 'event' });
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, event: adminEventView(ev, now) });
}

async function adminPatchEvent(req, res, auth, eventId, now) {
  const ev = db.events[eventId];
  if (!ev) return sendError(res, 404, 'Evento não encontrado.');
  if (ev.status === 'ended') return sendError(res, 409, 'Eventos encerrados não podem ser editados. Crie um novo evento.');
  const body = await readJson(req);
  const fields = eventInputFromBody(body);
  const check = game.normalizeEventFields(fields, ev);
  if (check.error) return sendError(res, 400, check.error);
  const nf = check.event;
  if (ev.status === 'active') {
    if (nf.endsAt != null && nf.endsAt <= now) return sendError(res, 400, 'A data de término de um evento ativo precisa estar no futuro.');
    if (nf.startsAt != null && nf.startsAt > now) nf.startsAt = ev.startsAt || now;
    if (nf.startsAt == null) nf.startsAt = ev.startsAt || now;
  }
  if (ev.status === 'scheduled') {
    if (nf.startsAt == null) return sendError(res, 400, 'Um evento agendado precisa de data de início.');
    if (nf.endsAt != null && nf.endsAt <= nf.startsAt) return sendError(res, 400, 'O término precisa ser depois do início.');
  }
  const changed = [];
  for (const key of Object.keys(nf)) {
    if (JSON.stringify(ev[key]) !== JSON.stringify(nf[key])) { ev[key] = nf[key]; changed.push(key); }
  }
  audit(auth, 'Evento editado', ev.name + ' | Campos: ' + (changed.join(', ') || 'nenhuma alteração'), now);
  saveDb();
  broadcast({ type: 'refresh', reason: 'event' });
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, event: adminEventView(ev, now), changed });
}

function adminActivateEvent(res, auth, eventId, now) {
  const ev = db.events[eventId];
  if (!ev) return sendError(res, 404, 'Evento não encontrado.');
  if (ev.status === 'ended') return sendError(res, 409, 'Este evento já foi encerrado. Crie um novo.');
  if (ev.status === 'active') return sendError(res, 400, 'Este evento já está ativo.');
  if (ev.endsAt != null && ev.endsAt <= now) return sendError(res, 400, 'A data de término está no passado. Edite o evento e ajuste a data.');
  ev.status = 'active';
  ev.startsAt = now;
  ev.settled = false;
  ev.endedAt = null;
  ev.results = null;
  game.addFeed(db, { type: 'event', icon: ev.emoji || '🎉', text: 'Evento "' + ev.name + '" começou! Participe agora.' }, now);
  audit(auth, 'Evento ativado', ev.name, now);
  saveDb();
  broadcast({ type: 'refresh', reason: 'event' });
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, event: adminEventView(ev, now) });
}

function adminEndEvent(res, auth, eventId, now) {
  const ev = db.events[eventId];
  if (!ev) return sendError(res, 404, 'Evento não encontrado.');
  if (ev.status === 'ended') return sendError(res, 409, 'Este evento já foi encerrado.');
  if (ev.status !== 'active') return sendError(res, 400, 'Só é possível encerrar um evento que está ativo.');
  const settlement = game.settleEvent(db, ev, now);
  audit(auth, 'Evento encerrado', ev.name + (settlement.winners.length ? ' | Vencedores: ' + settlement.winners.map((w) => w.rank + 'º ' + w.name + ' (+' + w.amount + ')').join(', ') : ''), now);
  saveDb();
  broadcast({ type: 'refresh', reason: 'event' });
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, event: adminEventView(ev, now), settlement });
}

function adminDeleteEvent(res, auth, eventId, now) {
  const ev = db.events[eventId];
  if (!ev) return sendError(res, 404, 'Evento não encontrado.');
  if (ev.status === 'active') return sendError(res, 409, 'Encerre o evento antes de excluí-lo.');
  delete db.events[eventId];
  for (const u of Object.values(db.users)) if (u.eventProgress) delete u.eventProgress[eventId];
  audit(auth, 'Evento excluído', ev.name + ' (' + ev.status + ')', now);
  saveDb();
  broadcast({ type: 'refresh', reason: 'event' });
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true });
}

async function adminGrantEvent(req, res, auth, eventId, now) {
  syncEvents(now);
  const ev = db.events[eventId];
  if (!ev) return sendError(res, 404, 'Evento não encontrado.');
  if (ev.status !== 'active') return sendError(res, 409, 'Só é possível dar pontos a um evento ativo.');
  const body = await readJson(req);
  const r = parseOptionalInt(body.points, 1, 1000000000, 'Pontos');
  if (r.error) return sendError(res, 400, r.error);
  const targetRaw = body.userId == null ? 'all' : String(body.userId);
  let targets = [];
  if (targetRaw === 'all' || targetRaw === '') {
    targets = Object.values(db.users).filter((u) => !u.isBot && !u.banned);
  } else {
    const u = db.users[targetRaw];
    if (!u) return sendError(res, 404, 'Jogador não encontrado.');
    if (u.isBot) return sendError(res, 400, 'Bots não participam de eventos.');
    if (u.banned) return sendError(res, 400, 'Jogador banido não participa de eventos.');
    targets = [u];
  }
  if (!targets.length) return sendError(res, 400, 'Nenhum jogador elegível para receber pontos.');
  for (const u of targets) {
    game.grantEventPoints(db, ev, u, r.value, now);
    game.notify(db, u.id, {
      title: 'Pontos de evento recebidos!',
      text: '+' + game.fmtBR(r.value) + ' pontos no evento "' + ev.name + '".',
      icon: '⭐', type: 'event'
    }, now);
    sendToUser(u.id, { type: 'refresh', reason: 'event', toast: '⭐ +' + game.fmtBR(r.value) + ' pontos no evento "' + ev.name + '"!' });
  }
  game.addFeed(db, { type: 'event', icon: '⭐', text: 'Administrador distribuiu +' + game.fmtBR(r.value) + ' pontos no evento "' + ev.name + '" para ' + (targets.length === 1 ? targets[0].name : targets.length + ' jogadores') + '.' }, now);
  audit(auth, 'Pontos de evento doados', ev.name + ' | +' + r.value + ' pts para ' + (targets.length === 1 ? targets[0].name : targets.length + ' jogadores'), now);
  saveDb();
  broadcast({ type: 'refresh', reason: 'event' });
  notifyAdmins({ type: 'refresh', scope: 'overview' });
  return sendJson(res, 200, { ok: true, recipients: targets.length, event: adminEventView(ev, now) });
}

/* ------------------------------------------------------------------ */
/* Static files                                                        */
/* ------------------------------------------------------------------ */

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { return sendText(res, 405, 'Método não permitido.'); }
  const rel = STATIC_FILES[pathname];
  if (!rel) return sendText(res, 404, 'Página não encontrada.');
  const filePath = path.join(PUBLIC_DIR, rel);
  fs.readFile(filePath, (err, data) => {
    if (err) return sendText(res, 404, 'Arquivo não encontrado.');
    const ext = path.extname(rel).toLowerCase();
    res.writeHead(200, Object.assign({}, SECURITY_HEADERS, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Content-Length': data.length
    }));
    if (req.method === 'HEAD') return res.end();
    res.end(data);
  });
}

/* ------------------------------------------------------------------ */
/* Main router                                                         */
/* ------------------------------------------------------------------ */

async function handleRequest(req, res) {
  let urlObj;
  try { urlObj = new URL(req.url, 'http://localhost'); } catch (err) { return sendText(res, 400, 'Requisição inválida.'); }
  const pathname = urlObj.pathname;
  const now = nowMs();

  if (pathname.startsWith('/api/')) {
    try {
      if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) {
        if (pathname === '/api/admin/stream') return handleStream(req, res, urlObj);
        return await handleAdminApi(req, res, pathname, now);
      }
      if (pathname === '/api/stream') return handleStream(req, res, urlObj);
      return await handlePlayerApi(req, res, pathname, urlObj);
    } catch (err) {
      const status = err && err.status ? err.status : 500;
      if (status >= 500) console.error('[erro]', req.method, pathname, err && err.stack ? err.stack : err);
      if (!res.headersSent) return sendError(res, status, status >= 500 ? 'Erro interno do servidor.' : err.message);
      try { res.end(); } catch (e) {}
      return;
    }
  }

  if (req.method === 'OPTIONS') { res.writeHead(204, baseHeaders()); return res.end(); }
  return serveStatic(req, res, pathname);
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

const server = http.createServer((req, res) => { handleRequest(req, res); });
server.timeout = 0;
server.requestTimeout = 0;
server.headersTimeout = 30000;
server.keepAliveTimeout = 65000;

let shuttingDown = false;

async function start() {
  await initDb();
  try {
    const now = Date.now();
    const r = game.processEvents(db, now);
    if (r.changed) saveDb();
  } catch (err) { console.error('[boot] Falha ao processar eventos:', err.message); }

  setInterval(() => {
    for (const c of SSE_CLIENTS) {
      try { if (!c.res.writableEnded) c.res.write(': ping\n\n'); } catch (err) {}
    }
  }, 25000).unref();

  setInterval(() => {
    try {
      const now = Date.now();
      const r = game.processEvents(db, now);
      if (r.changed) {
        saveDb();
        notifyAdmins({ type: 'refresh', scope: 'overview' });
        broadcast({ type: 'refresh', reason: 'event' });
      }
    } catch (err) { console.error('[tick]', err.message); }
  }, 10000).unref();

  server.listen(PORT, HOST, () => {
    console.log('==============================================');
    console.log('  ' + db.config.gameName + ' — servidor online');
    console.log('  Jogo:   http://localhost:' + PORT + '/');
    console.log('  Admin:  http://localhost:' + PORT + '/admin');
    console.log('  Dados:  ' + (store.isRemoteEnabled() ? 'Upstash Redis (' + store.remoteInfo().key + ') + cache local ' + store.DB_FILE : store.DB_FILE));
    console.log('==============================================');
  });
}

start().catch((err) => {
  console.error('[boot] Falha fatal na inicialização:', err && err.message ? err.message : err);
  process.exit(1);
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  try { saveDb(); } catch (err) {}
  const flush = store.isRemoteEnabled() ? store.flushRemote().catch((err) => console.error('[db] Falha ao sincronizar no shutdown:', err.message)) : Promise.resolve();
  Promise.race([flush, new Promise((r) => setTimeout(r, 2000))]).finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 2500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
