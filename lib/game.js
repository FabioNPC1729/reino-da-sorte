'use strict';

const crypto = require('crypto');

const ITEMS_PER_VILLAGE = 5;

const VILLAGE_THEMES = [
  { name: 'Aldeia do Amanhecer', items: [
    { emoji: '🏡', name: 'Cabana' }, { emoji: '🌳', name: 'Carvalho' }, { emoji: '🏪', name: 'Lojinha' },
    { emoji: '⛲', name: 'Fonte' }, { emoji: '🗿', name: 'Estátua' }
  ] },
  { name: 'Porto dos Piratas', items: [
    { emoji: '⚓', name: 'Ancoradouro' }, { emoji: '🏴‍☠️', name: 'Bandeira' }, { emoji: '🛖', name: 'Taverna' },
    { emoji: '🦜', name: 'Papagaio' }, { emoji: '🚢', name: 'Galeão' }
  ] },
  { name: 'Vale dos Dragões', items: [
    { emoji: '🥚', name: 'Ovo de dragão' }, { emoji: '🔥', name: 'Fogueira' }, { emoji: '🏰', name: 'Torre' },
    { emoji: '🗡️', name: 'Forja' }, { emoji: '🐉', name: 'Dragão' }
  ] },
  { name: 'Cidade das Nuvens', items: [
    { emoji: '☁️', name: 'Nuvem' }, { emoji: '🎠', name: 'Carrossel' }, { emoji: '🌈', name: 'Arco-íris' },
    { emoji: '🏯', name: 'Templo' }, { emoji: '🎡', name: 'Roda-gigante' }
  ] },
  { name: 'Deserto Dourado', items: [
    { emoji: '🌵', name: 'Cacto' }, { emoji: '⛺', name: 'Tenda' }, { emoji: '🐪', name: 'Camelo' },
    { emoji: '🏺', name: 'Relíquia' }, { emoji: '🏛️', name: 'Palácio' }
  ] },
  { name: 'Floresta Encantada', items: [
    { emoji: '🍄', name: 'Cogumelo' }, { emoji: '🦉', name: 'Coruja' }, { emoji: '🌸', name: 'Árvore mágica' },
    { emoji: '🧚', name: 'Fada' }, { emoji: '🏰', name: 'Castelo' }
  ] },
  { name: 'Ilha do Tesouro', items: [
    { emoji: '🏝️', name: 'Ilha' }, { emoji: '🦀', name: 'Caranguejo' }, { emoji: '🪙', name: 'Baú' },
    { emoji: '🧭', name: 'Bússola' }, { emoji: '💎', name: 'Tesouro' }
  ] },
  { name: 'Reino Estelar', items: [
    { emoji: '🌙', name: 'Lua' }, { emoji: '⭐', name: 'Estrela' }, { emoji: '🪐', name: 'Planeta' },
    { emoji: '🚀', name: 'Foguete' }, { emoji: '👑', name: 'Coroa' }
  ] }
];

const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐙', '🐵', '🐯', '🐰', '🦄', '🐲', '🐷', '🦉', '🐨', '🐺'];

const SYMBOL_DEFAULTS = [
  { id: 'coin', name: 'Moedas', emoji: '💰', weight: 30, payout: 80, pairPayout: 4, enabled: true },
  { id: 'hammer', name: 'Ataque', emoji: '🔨', weight: 20, payout: 10, pairPayout: 0, enabled: true },
  { id: 'pig', name: 'Roubo', emoji: '🐷', weight: 14, payout: 8, pairPayout: 0, enabled: true },
  { id: 'shield', name: 'Escudo', emoji: '🛡️', weight: 14, payout: 0, pairPayout: 0, enabled: true },
  { id: 'energy', name: 'Giros', emoji: '⚡', weight: 16, payout: 10, pairPayout: 0, enabled: true },
  { id: 'chest', name: 'Cofre', emoji: '🎁', weight: 6, payout: 120, pairPayout: 0, enabled: true }
];
const SYMBOL_IDS = SYMBOL_DEFAULTS.map((s) => s.id);

const DEFAULT_BETS = [1, 2, 3, 5, 10, 15, 20, 30, 50, 100, 250, 400, 600, 1000, 6000, 20000];

const FORCE_PRESETS = {
  coin: { label: '3x Moedas (prêmio grande)', symbols: ['coin', 'coin', 'coin'] },
  pair: { label: '2x Moedas (prêmio pequeno)', symbols: ['coin', 'coin', 'hammer'] },
  hammer: { label: '3x Martelo (ataque)', symbols: ['hammer', 'hammer', 'hammer'] },
  pig: { label: '3x Porco (roubo)', symbols: ['pig', 'pig', 'pig'] },
  shield: { label: '3x Escudo', symbols: ['shield', 'shield', 'shield'] },
  energy: { label: '3x Energia (giros)', symbols: ['energy', 'energy', 'energy'] },
  chest: { label: '3x Cofre (jackpot)', symbols: ['chest', 'chest', 'chest'] },
  none: { label: 'Sem prêmio', symbols: ['hammer', 'pig', 'shield'] }
};

const CONFIG_NUM_FIELDS = [
  ['initialCoins', 'Moedas iniciais', 0, 1000000000, true],
  ['initialSpins', 'Giros iniciais', 0, 1000000, true],
  ['initialShields', 'Escudos iniciais', 0, 20, true],
  ['maxShields', 'Máximo de escudos', 1, 20, true],
  ['defaultBetIndex', 'Aposta padrão', 0, 19, true],
  ['spinCap', 'Limite de giros da recarga', 1, 1000000, true],
  ['spinRegenSeconds', 'Segundos por giro recarregado', 0, 86400, true],
  ['dailyBonusCoins', 'Moedas do bônus diário', 0, 1000000000, true],
  ['dailyBonusSpins', 'Giros do bônus diário', 0, 100000, true],
  ['itemBaseCost', 'Custo base da construção', 1, 1000000000, true],
  ['itemCostGrowth', 'Crescimento do custo', 1.01, 5, false],
  ['villageCompleteCoins', 'Moedas ao completar vila', 0, 1000000000, true],
  ['villageCompleteStars', 'Estrelas ao completar vila', 0, 1000000, true],
  ['attackStealPct', 'Ataque: % do cofre roubada', 0, 0.5, false],
  ['raidStealPct', 'Roubo: % do cofre roubada', 0, 0.5, false],
  ['attackStealCapMult', 'Ataque: teto por aposta', 0, 10000, true],
  ['raidStealCapMult', 'Roubo: teto por aposta', 0, 10000, true],
  ['payoutMultiplier', 'Multiplicador global de prêmios', 0.1, 20, false]
];

let dateFmt = null;
function dateKey(now) {
  if (!dateFmt) {
    dateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
    });
  }
  const parts = {};
  for (const p of dateFmt.formatToParts(new Date(now))) parts[p.type] = p.value;
  return parts.year + '-' + parts.month + '-' + parts.day;
}
function yesterdayKey(now) { return dateKey(now - 86400000); }

function rid(bytes = 4) { return crypto.randomBytes(bytes).toString('hex'); }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function fmtBR(n) { return Math.round(Number(n) || 0).toLocaleString('pt-BR'); }
function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function intIn(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function defaultConfig() {
  return {
    gameName: 'Reino da Sorte',
    tagline: 'Gire, construa e domine o reino',
    accentColor: '#ffc94a',
    maintenance: false,
    maintenanceMessage: 'Estamos fazendo melhorias mágicas no reino. Voltamos em instantes!',
    registrationOpen: true,
    initialCoins: 5000,
    initialSpins: 100,
    initialShields: 1,
    maxShields: 5,
    bets: DEFAULT_BETS.slice(),
    defaultBetIndex: 3,
    spinCap: 100,
    spinRegenSeconds: 60,
    dailyBonusCoins: 1000,
    dailyBonusSpins: 20,
    itemBaseCost: 500,
    itemCostGrowth: 1.35,
    villageCompleteCoins: 2500,
    villageCompleteStars: 10,
    attackStealPct: 0.08,
    raidStealPct: 0.25,
    attackStealCapMult: 60,
    raidStealCapMult: 120,
    payoutMultiplier: 1,
    symbols: SYMBOL_DEFAULTS.map((s) => Object.assign({}, s)),
    announcement: { active: false, text: 'Bem-vindo ao Reino da Sorte! Gire, construa sua vila e desafie outros jogadores.' }
  };
}

function publicConfig(cfg) { return clone(cfg); }

function applyConfigPatch(cfg, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { error: 'Dados de configuração inválidos.' };
  const next = clone(cfg);
  const p = patch;

  for (const key of ['maintenance', 'registrationOpen']) {
    if (key in p) {
      if (typeof p[key] !== 'boolean') return { error: 'Valor inválido para ' + key + '.' };
      next[key] = p[key];
    }
  }
  if ('gameName' in p) {
    const v = String(p.gameName || '').trim();
    if (v.length < 2 || v.length > 32) return { error: 'O nome do jogo precisa ter entre 2 e 32 caracteres.' };
    next.gameName = v;
  }
  if ('tagline' in p) {
    const v = String(p.tagline || '').trim();
    if (v.length > 90) return { error: 'A frase de destaque pode ter no máximo 90 caracteres.' };
    next.tagline = v;
  }
  if ('accentColor' in p) {
    if (!/^#[0-9a-fA-F]{6}$/.test(String(p.accentColor || ''))) return { error: 'Cor de destaque inválida.' };
    next.accentColor = String(p.accentColor).toLowerCase();
  }
  if ('maintenanceMessage' in p) {
    const v = String(p.maintenanceMessage || '').trim();
    if (!v || v.length > 220) return { error: 'A mensagem de manutenção precisa ter entre 1 e 220 caracteres.' };
    next.maintenanceMessage = v;
  }
  if ('announcement' in p) {
    const a = p.announcement;
    if (!a || typeof a !== 'object') return { error: 'Aviso inválido.' };
    const text = String(a.text == null ? next.announcement.text : a.text).trim();
    const active = 'active' in a ? !!a.active : next.announcement.active;
    if (text.length > 240) return { error: 'O aviso pode ter no máximo 240 caracteres.' };
    if (active && !text) return { error: 'Escreva o texto do aviso antes de ativá-lo.' };
    next.announcement = { active, text };
  }

  for (const [key, label, min, max, isInt] of CONFIG_NUM_FIELDS) {
    if (!(key in p)) continue;
    const n = Number(p[key]);
    if (!Number.isFinite(n) || n < min || n > max || (isInt && !Number.isInteger(n))) {
      return { error: label + ': valor inválido (use ' + min + ' a ' + max + ').' };
    }
    next[key] = n;
  }

  if ('bets' in p) {
    if (!Array.isArray(p.bets)) return { error: 'Lista de apostas inválida.' };
    const bets = p.bets.map(Number).filter((n) => Number.isFinite(n)).map((n) => Math.floor(n));
    if (bets.length < 2 || bets.length > 20) return { error: 'A lista de apostas precisa ter entre 2 e 20 opções.' };
    if (bets.some((n) => n < 1 || n > 1000000000)) return { error: 'As apostas devem estar entre 1 e 1.000.000.000.' };
    const unique = Array.from(new Set(bets)).sort((a, b) => a - b);
    if (unique.length !== bets.length) return { error: 'Não repita valores na lista de apostas.' };
    next.bets = unique;
  }
  if ('symbols' in p) {
    if (!Array.isArray(p.symbols)) return { error: 'Símbolos inválidos.' };
    const byId = {};
    for (const s of next.symbols) byId[s.id] = s;
    for (const raw of p.symbols) {
      if (!raw || !SYMBOL_IDS.includes(raw.id)) continue;
      const s = byId[raw.id];
      if ('weight' in raw) {
        const w = Number(raw.weight);
        if (!Number.isFinite(w) || w < 0 || w > 1000) return { error: 'Peso inválido para ' + s.name + '.' };
        s.weight = Math.round(w);
      }
      if ('payout' in raw) {
        const w = Number(raw.payout);
        if (!Number.isFinite(w) || w < 0 || w > 1000000) return { error: 'Prêmio inválido para ' + s.name + '.' };
        s.payout = Math.round(w);
      }
      if ('pairPayout' in raw && raw.id === 'coin') {
        const w = Number(raw.pairPayout);
        if (!Number.isFinite(w) || w < 0 || w > 1000000) return { error: 'Prêmio de par inválido.' };
        s.pairPayout = Math.round(w);
      }
      if ('enabled' in raw) {
        if (typeof raw.enabled !== 'boolean') return { error: 'Ativação inválida para ' + s.name + '.' };
        s.enabled = raw.enabled;
      }
      if ('emoji' in raw) {
        const e = String(raw.emoji || '').trim();
        if (!e || Array.from(e).length > 8) return { error: 'Emoji inválido para ' + s.name + '.' };
        s.emoji = e;
      }
      if ('name' in raw) {
        const n = String(raw.name || '').trim();
        if (n.length < 1 || n.length > 24) return { error: 'Nome inválido para o símbolo ' + raw.id + '.' };
        s.name = n;
      }
    }
    next.symbols = SYMBOL_IDS.map((id) => byId[id]);
    const active = next.symbols.filter((s) => s.enabled && s.weight > 0);
    if (!active.length) return { error: 'Ative pelo menos um símbolo com peso maior que zero.' };
  }

  if (next.initialShields > next.maxShields) return { error: 'Os escudos iniciais não podem passar do máximo de escudos.' };
  if (!('defaultBetIndex' in p)) next.defaultBetIndex = Math.min(next.defaultBetIndex, next.bets.length - 1);
  if (!Number.isInteger(next.defaultBetIndex) || next.defaultBetIndex < 0 || next.defaultBetIndex >= next.bets.length) {
    return { error: 'A aposta padrão precisa apontar para uma opção válida da lista de apostas.' };
  }
  return { config: next };
}

function emptyStats() {
  return {
    spins: 0, coinsWon: 0, attacks: 0, raids: 0, chests: 0, stolen: 0,
    timesAttacked: 0, timesRaided: 0, biggestWin: 0, eventClaims: 0, villageCompletions: 0
  };
}

function newUser({ username, name, passwordHash = null, isBot = false, isGuest = false, avatar }, cfg, now = Date.now()) {
  const built = [];
  for (let i = 0; i < ITEMS_PER_VILLAGE; i++) built.push(false);
  return {
    id: 'u_' + rid(6),
    username: username,
    usernameLower: username.toLowerCase(),
    passwordHash: passwordHash,
    name: name,
    avatar: avatar || AVATARS[0],
    isBot: !!isBot,
    isGuest: !!isGuest,
    vip: false,
    banned: false,
    banReason: '',
    note: '',
    createdAt: now,
    lastSeenAt: now,
    lastLoginAt: now,
    coins: cfg.initialCoins,
    spins: cfg.initialSpins,
    stars: 0,
    shields: Math.min(cfg.initialShields, cfg.maxShields),
    betIndex: cfg.defaultBetIndex,
    village: 1,
    villageBuilt: built,
    eventProgress: {},
    lastSpinAt: 0,
    lastRefillAt: now,
    lastDailyDate: null,
    dailyStreak: 0,
    stats: emptyStats()
  };
}

function normalizeUser(user, cfg) {
  user.coins = Math.max(0, Math.round(num(user.coins, 0)));
  user.spins = Math.max(0, Math.round(num(user.spins, 0)));
  user.stars = Math.max(0, Math.round(num(user.stars, 0)));
  user.shields = Math.max(0, Math.round(num(user.shields, cfg.maxShields)));
  user.village = Math.max(1, Math.floor(num(user.village, 1)));
  user.betIndex = intIn(user.betIndex, 0, Math.max(0, cfg.bets.length - 1), cfg.defaultBetIndex);
  if (!Array.isArray(user.villageBuilt) || user.villageBuilt.length !== ITEMS_PER_VILLAGE) {
    const old = Array.isArray(user.villageBuilt) ? user.villageBuilt : [];
    user.villageBuilt = [];
    for (let i = 0; i < ITEMS_PER_VILLAGE; i++) user.villageBuilt.push(!!old[i]);
  } else {
    user.villageBuilt = user.villageBuilt.map(Boolean);
  }
  if (!user.eventProgress || typeof user.eventProgress !== 'object') user.eventProgress = {};
  user.stats = Object.assign(emptyStats(), user.stats || {});
  if (!user.lastRefillAt) user.lastRefillAt = Date.now();
  if (!user.avatar) user.avatar = AVATARS[0];
  if (typeof user.note !== 'string') user.note = '';
  return user;
}

function effectiveDailyStreak(user, now) {
  if (!user.lastDailyDate) return 0;
  if (user.lastDailyDate === dateKey(now) || user.lastDailyDate === yesterdayKey(now)) return user.dailyStreak || 0;
  return 0;
}

function nextRefillAt(user, cfg) {
  if (!cfg.spinRegenSeconds || cfg.spinRegenSeconds <= 0) return null;
  if (user.spins >= cfg.spinCap) return null;
  return (user.lastRefillAt || Date.now()) + cfg.spinRegenSeconds * 1000;
}

function publicUser(user, cfg, now = Date.now()) {
  const streak = effectiveDailyStreak(user, now);
  const nextStreak = streak + 1;
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    avatar: user.avatar,
    isGuest: !!user.isGuest,
    vip: !!user.vip,
    coins: user.coins,
    spins: user.spins,
    stars: user.stars,
    shields: user.shields,
    betIndex: user.betIndex,
    village: user.village,
    villageBuilt: user.villageBuilt.slice(),
    createdAt: user.createdAt,
    stats: clone(user.stats),
    eventProgress: clone(user.eventProgress),
    lastDailyDate: user.lastDailyDate || null,
    today: dateKey(now),
    dailyAvailable: user.lastDailyDate !== dateKey(now),
    dailyStreak: streak,
    dailyNextStreak: nextStreak,
    dailyShieldReward: nextStreak % 7 === 0 ? 1 : 0,
    regenSeconds: cfg.spinRegenSeconds,
    nextRefillAt: nextRefillAt(user, cfg)
  };
}

function villageInfo(user, cfg) {
  const idx = (user.village - 1) % VILLAGE_THEMES.length;
  const cycle = Math.floor((user.village - 1) / VILLAGE_THEMES.length) + 1;
  const theme = VILLAGE_THEMES[idx];
  const builtCount = user.villageBuilt.filter(Boolean).length;
  const totalBuilt = (user.village - 1) * ITEMS_PER_VILLAGE + builtCount;
  const cost = Math.round(cfg.itemBaseCost * Math.pow(cfg.itemCostGrowth, totalBuilt));
  return {
    number: user.village,
    name: theme.name,
    cycle: cycle,
    items: theme.items.map((item, i) => ({ emoji: item.emoji, name: item.name, built: !!user.villageBuilt[i] })),
    builtCount: builtCount,
    totalItems: ITEMS_PER_VILLAGE,
    nextItemCost: builtCount >= ITEMS_PER_VILLAGE ? null : cost,
    nextItemIndex: user.villageBuilt.findIndex((b) => !b),
    totalBuilt: totalBuilt
  };
}

function ensureDailyStats(db, now) {
  if (!db.dailyStats || typeof db.dailyStats !== 'object') db.dailyStats = {};
  const key = dateKey(now);
  if (!db.dailyStats[key]) db.dailyStats[key] = { spins: 0, coinsWon: 0, coinsSpent: 0, newUsers: 0, eventClaims: 0 };
  return db.dailyStats[key];
}

function addFeed(db, data, now = Date.now()) {
  const item = Object.assign({ id: 'f_' + rid(4), ts: now }, data);
  if (!Array.isArray(db.feed)) db.feed = [];
  db.feed.unshift(item);
  if (db.feed.length > 100) db.feed.length = 100;
  return item;
}

function notify(db, userId, data, now = Date.now()) {
  if (!userId) return null;
  if (!db.notifications || typeof db.notifications !== 'object') db.notifications = {};
  const item = Object.assign({ id: 'n_' + rid(4), ts: now, read: false, icon: '🔔', type: 'info' }, data);
  if (!Array.isArray(db.notifications[userId])) db.notifications[userId] = [];
  db.notifications[userId].unshift(item);
  if (db.notifications[userId].length > 50) db.notifications[userId].length = 50;
  return item;
}

function applySpinRegen(user, cfg, now = Date.now()) {
  if (!cfg.spinRegenSeconds || cfg.spinRegenSeconds <= 0) return 0;
  if (user.spins >= cfg.spinCap) return 0;
  if (!user.lastRefillAt || user.lastRefillAt > now) user.lastRefillAt = now;
  const interval = cfg.spinRegenSeconds * 1000;
  const ticks = Math.floor((now - user.lastRefillAt) / interval);
  if (ticks <= 0) return 0;
  const add = Math.min(ticks, cfg.spinCap - user.spins);
  user.spins += add;
  user.lastRefillAt += ticks * interval;
  if (user.spins >= cfg.spinCap) user.lastRefillAt = now;
  return add;
}

function activeEvents(db, now) {
  if (!db.events) return [];
  return Object.values(db.events)
    .filter((ev) => ev.status === 'active' && now >= (ev.startsAt || 0) && (!ev.endsAt || now < ev.endsAt))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

function applyReward(user, type, amount, cfg) {
  const value = Math.max(0, Math.round(Number(amount) || 0));
  if (value <= 0) return 0;
  if (type === 'coins') { user.coins += value; return value; }
  if (type === 'spins') { user.spins += value; return value; }
  if (type === 'shield') {
    const before = user.shields;
    user.shields = Math.min(cfg.maxShields, user.shields + value);
    return user.shields - before;
  }
  return 0;
}

function rollSymbols(cfg) {
  const pool = cfg.symbols.filter((s) => s.enabled && s.weight > 0);
  const list = pool.length ? pool : [cfg.symbols.find((s) => s.id === 'coin')];
  const total = list.reduce((sum, s) => sum + s.weight, 0);
  const out = [];
  for (let i = 0; i < 3; i++) {
    let roll = crypto.randomInt(0, Math.max(1, Math.round(total)));
    let chosen = list[list.length - 1];
    for (const s of list) {
      if (roll < s.weight) { chosen = s; break; }
      roll -= s.weight;
    }
    out.push(chosen.id);
  }
  return out;
}

function takeForced(db, userId) {
  if (!Array.isArray(db.forcedSpins)) db.forcedSpins = [];
  let entry = db.forcedSpins.find((f) => f.remaining > 0 && f.userId === userId);
  if (!entry) entry = db.forcedSpins.find((f) => f.remaining > 0 && f.userId === null);
  if (!entry) return null;
  const out = { id: entry.id, symbols: entry.symbols.slice(), note: entry.note || '' };
  entry.remaining -= 1;
  if (entry.remaining <= 0) db.forcedSpins = db.forcedSpins.filter((f) => f.id !== entry.id);
  return out;
}

function pickTarget(db, attacker, cfg, now) {
  const weekAgo = now - 7 * 86400000;
  const candidates = Object.values(db.users).filter((u) =>
    u.id !== attacker.id && !u.banned && (u.isBot || (u.lastSeenAt || 0) >= weekAgo)
  );
  if (!candidates.length) return null;
  const target = candidates[crypto.randomInt(0, candidates.length)];
  if (target.isBot && target.coins < 4000) {
    target.coins = 8000 + crypto.randomInt(0, 12000);
  }
  return target;
}

function resolveSpin(db, cfg, user, ids, bet, now) {
  const byId = {};
  for (const s of cfg.symbols) byId[s.id] = s;
  const mult = cfg.payoutMultiplier;
  const basePayout = (sym) => Math.max(0, Math.round((sym ? sym.payout : 0) * mult * bet));

  const counts = {};
  for (const id of ids) counts[id] = (counts[id] || 0) + 1;
  const allSame = ids[0] === ids[1] && ids[1] === ids[2];
  const primaryId = allSame ? ids[0] : (counts.coin === 2 ? 'coin' : null);
  const icon = primaryId && byId[primaryId] ? byId[primaryId].emoji : '✨';

  const outcome = {
    symbols: ids.slice(), type: 'none', icon: icon,
    title: 'Não foi dessa vez', message: 'Os símbolos não combinaram. Tente mais uma vez!',
    payout: 0, steal: 0, spinsGain: 0, shieldsGain: 0,
    target: null, blocked: false, destroyedItem: null,
    bet: bet, eventPoints: 0
  };

  if (allSame) {
    const sym = byId[ids[0]];
    if (ids[0] === 'coin') {
      outcome.type = 'coins';
      outcome.payout = basePayout(sym);
      user.coins += outcome.payout;
      outcome.title = 'Três moedas!';
      outcome.message = 'Você ganhou ' + fmtBR(outcome.payout) + ' moedas!';
    } else if (ids[0] === 'hammer' || ids[0] === 'pig') {
      const isAttack = ids[0] === 'hammer';
      outcome.type = isAttack ? 'attack' : 'raid';
      outcome.payout = basePayout(sym);
      user.coins += outcome.payout;
      if (isAttack) user.stats.attacks += 1; else user.stats.raids += 1;

      const target = pickTarget(db, user, cfg, now);
      if (!target) {
        outcome.title = isAttack ? 'Ataque!' : 'Roubo!';
        outcome.message = 'Não havia alvo por perto, mas você ganhou ' + fmtBR(outcome.payout) + ' moedas!';
      } else {
        outcome.target = { id: target.id, name: target.name, avatar: target.avatar, village: target.village };
        let blocked = false;
        let steal = 0;
        let destroyedItem = null;
        if (target.shields > 0) {
          target.shields -= 1;
          blocked = true;
        } else {
          const pct = isAttack ? cfg.attackStealPct : cfg.raidStealPct;
          const capMult = isAttack ? cfg.attackStealCapMult : cfg.raidStealCapMult;
          steal = Math.max(0, Math.floor(Math.min(target.coins * pct, bet * capMult * mult)));
          steal = Math.min(steal, target.coins);
          target.coins -= steal;
          user.coins += steal;
          user.stats.stolen += steal;
          if (isAttack) {
            let destroyIdx = -1;
            for (let i = target.villageBuilt.length - 1; i >= 0; i--) {
              if (target.villageBuilt[i]) { destroyIdx = i; break; }
            }
            if (destroyIdx >= 0) {
              target.villageBuilt[destroyIdx] = false;
              const theme = VILLAGE_THEMES[(target.village - 1) % VILLAGE_THEMES.length];
              const item = theme.items[destroyIdx];
              if (item) destroyedItem = { emoji: item.emoji, name: item.name };
            }
          }
        }
        outcome.blocked = blocked;
        outcome.steal = steal;
        outcome.destroyedItem = destroyedItem;
        if (isAttack) target.stats.timesAttacked += 1; else target.stats.timesRaided += 1;

        if (blocked) {
          outcome.title = isAttack ? 'Ataque bloqueado!' : 'Roubo bloqueado!';
          outcome.message = 'O escudo de ' + target.name + ' bloqueou tudo! Você ainda ganhou ' + fmtBR(outcome.payout) + ' moedas.';
          addFeed(db, {
            type: 'defense', icon: '🛡️', actorId: user.id, actorName: user.name,
            targetId: target.id, targetName: target.name,
            text: user.name + (isAttack ? ' atacou ' : ' tentou roubar ') + target.name + ', mas o escudo bloqueou!'
          }, now);
          if (!target.isBot) {
            notify(db, target.id, {
              title: 'Escudo salvou seu reino!',
              text: user.name + (isAttack ? ' atacou ' : ' tentou roubar ') + 'você, mas seu escudo bloqueou. Você ainda tem ' + target.shields + ' escudo(s).',
              icon: '🛡️', type: 'defense'
            }, now);
          }
        } else {
          const verb = isAttack ? 'atacou' : 'roubou';
          let text = user.name + ' ' + verb + ' ' + target.name + ' e levou ' + fmtBR(steal) + ' moedas';
          if (destroyedItem) text += ', derrubando ' + destroyedItem.emoji + ' ' + destroyedItem.name;
          addFeed(db, {
            type: isAttack ? 'attack' : 'raid', icon: isAttack ? '🔨' : '🐷',
            actorId: user.id, actorName: user.name, targetId: target.id, targetName: target.name,
            text: text + '.'
          }, now);
          if (!target.isBot) {
            notify(db, target.id, {
              title: isAttack ? 'Você foi atacado!' : 'Você sofreu um roubo!',
              text: user.name + ' ' + verb + ' seu reino e levou ' + fmtBR(steal) + ' moedas' +
                (destroyedItem ? ', derrubando ' + destroyedItem.emoji + ' ' + destroyedItem.name : '') + '.',
              icon: isAttack ? '🔨' : '🐷', type: outcome.type
            }, now);
          }
          outcome.title = isAttack ? 'Ataque!' : 'Roubo!';
          outcome.message = 'Você ' + (isAttack ? 'atacou ' : 'roubou ') + target.name + ': +' + fmtBR(steal) +
            ' moedas' + (destroyedItem ? ' e derrubou ' + destroyedItem.emoji + ' ' + destroyedItem.name : '') +
            '. Bônus do símbolo: +' + fmtBR(outcome.payout) + ' moedas.';
        }
      }
    } else if (ids[0] === 'shield') {
      outcome.type = 'shield';
      outcome.title = 'Escudo ativado!';
      if (user.shields < cfg.maxShields) {
        user.shields += 1;
        outcome.shieldsGain = 1;
        outcome.message = '+1 escudo de proteção (' + user.shields + '/' + cfg.maxShields + ').';
      } else {
        outcome.message = 'Seus escudos já estão no máximo (' + cfg.maxShields + ').';
      }
    } else if (ids[0] === 'energy') {
      outcome.type = 'energy';
      outcome.spinsGain = basePayout(sym);
      user.spins += outcome.spinsGain;
      outcome.title = 'Energia extra!';
      outcome.message = '+' + fmtBR(outcome.spinsGain) + ' giros para continuar jogando!';
    } else if (ids[0] === 'chest') {
      outcome.type = 'chest';
      outcome.payout = basePayout(sym);
      user.coins += outcome.payout;
      user.stats.chests += 1;
      outcome.title = 'Cofre lendário!';
      outcome.message = 'Você abriu o cofre e ganhou ' + fmtBR(outcome.payout) + ' moedas! Pontos de evento triplicados.';
    } else {
      const symFallback = byId[ids[0]];
      if (symFallback) {
        outcome.payout = basePayout(symFallback);
        user.coins += outcome.payout;
        outcome.type = 'coins';
        outcome.title = symFallback.name + ' x3';
        outcome.message = 'Você ganhou ' + fmtBR(outcome.payout) + ' moedas!';
      }
    }
  } else if (counts.coin === 2) {
    const sym = byId.coin;
    outcome.type = 'coins_pair';
    outcome.payout = Math.max(0, Math.round((sym ? sym.pairPayout : 0) * mult * bet));
    user.coins += outcome.payout;
    outcome.title = 'Par de moedas';
    outcome.message = outcome.payout > 0
      ? 'Prêmio menor: +' + fmtBR(outcome.payout) + ' moedas.'
      : 'Dois símbolos iguais, mas o prêmio de par está zerado.';
  }

  const totalGain = outcome.payout + outcome.steal;
  user.stats.coinsWon += totalGain;
  if (totalGain > user.stats.biggestWin) user.stats.biggestWin = totalGain;

  if (outcome.type === 'coins' || outcome.type === 'chest' || outcome.type === 'coins_pair') {
    const threshold = Math.max(1500, 200 * bet);
    if (totalGain >= threshold) {
      addFeed(db, {
        type: 'bigwin', icon: outcome.icon, actorId: user.id, actorName: user.name,
        text: user.name + ' faturou ' + fmtBR(totalGain) + ' moedas no slot!'
      }, now);
    }
  }
  return outcome;
}

function spin(db, cfg, user, bet, now = Date.now()) {
  normalizeUser(user, cfg);
  if (cfg.maintenance) return { error: cfg.maintenanceMessage || 'Servidor em manutenção.', code: 'maintenance' };
  if (!cfg.bets.includes(bet)) return { error: 'Aposta inválida.' };
  applySpinRegen(user, cfg, now);
  if (user.spins < 1) return { error: 'Você está sem giros. Aguarde a recarga ou resgate um bônus.' };

  const forced = takeForced(db, user.id);
  const symbols = forced ? forced.symbols.slice() : rollSymbols(cfg);
  const wasAtOrAboveCap = user.spins >= cfg.spinCap;
  if (!user.lastRefillAt) user.lastRefillAt = now;
  user.spins -= 1;
  if (wasAtOrAboveCap && user.spins < cfg.spinCap) user.lastRefillAt = now;

  const outcome = resolveSpin(db, cfg, user, symbols, bet, now);
  const points = awardEventPoints(db, user, bet, outcome.type, now);
  outcome.eventPoints = points;

  user.stats.spins += 1;
  user.lastSpinAt = now;

  const active = activeEvents(db, now);
  for (let i = 0; i < active.length; i++) {
    const ev = active[i];
    if (ev.id) { ev.participants = (ev.participants || 0); }
  }

  const ds = ensureDailyStats(db, now);
  ds.spins += 1;
  ds.coinsWon += outcome.payout + outcome.steal;
  db.meta.totalSpins = (db.meta.totalSpins || 0) + 1;
  db.meta.totalCoinsWon = (db.meta.totalCoinsWon || 0) + outcome.payout + outcome.steal;

  outcome.spinId = 'sp_' + rid(5);
  if (!Array.isArray(db.spinLogs)) db.spinLogs = [];
  db.spinLogs.unshift({
    id: outcome.spinId, ts: now, userId: user.id, name: user.name, bet: bet,
    symbols: symbols.slice(), type: outcome.type, payout: outcome.payout, steal: outcome.steal,
    energy: outcome.spinsGain, eventPoints: points, forced: !!forced
  });
  if (db.spinLogs.length > 200) db.spinLogs.length = 200;

  return { ok: true, outcome: outcome };
}

function awardEventPoints(db, user, bet, outcomeType, now) {
  let total = 0;
  for (const ev of activeEvents(db, now)) {
    let pts = Math.max(1, Math.round(bet * (Number(ev.rate) || 1) * (outcomeType === 'chest' ? 3 : 1)));
    const cur = user.eventProgress[ev.id] || { points: 0, claimed: false };
    cur.points = Math.round((cur.points || 0) + pts);
    cur.claimed = !!cur.claimed;
    user.eventProgress[ev.id] = cur;
    total += pts;
  }
  return total;
}

function buildItem(db, cfg, user, now = Date.now()) {
  normalizeUser(user, cfg);
  if (cfg.maintenance) return { error: cfg.maintenanceMessage || 'Servidor em manutenção.', code: 'maintenance' };
  const info = villageInfo(user, cfg);
  const idx = user.villageBuilt.findIndex((b) => !b);
  if (idx < 0) return { error: 'Esta vila já está completa.' };
  const cost = info.nextItemCost;
  if (user.coins < cost) return { error: 'Moedas insuficientes. Você precisa de ' + fmtBR(cost) + ' moedas.' };
  user.coins -= cost;
  user.villageBuilt[idx] = true;

  const builtCount = user.villageBuilt.filter(Boolean).length;
  const ds = ensureDailyStats(db, now);
  ds.coinsSpent += cost;

  let completed = null;
  if (builtCount >= ITEMS_PER_VILLAGE) {
    const oldVillage = user.village;
    const themeName = info.name;
    user.village += 1;
    user.villageBuilt = [];
    for (let i = 0; i < ITEMS_PER_VILLAGE; i++) user.villageBuilt.push(false);
    user.stars += cfg.villageCompleteStars;
    user.coins += cfg.villageCompleteCoins;
    user.stats.villageCompletions += 1;
    completed = {
      village: oldVillage,
      name: themeName,
      stars: cfg.villageCompleteStars,
      coins: cfg.villageCompleteCoins,
      nextVillage: user.village
    };
    addFeed(db, {
      type: 'village', icon: '🏆', actorId: user.id, actorName: user.name,
      text: user.name + ' completou a vila ' + oldVillage + ' (' + themeName + ') e ganhou ' + cfg.villageCompleteStars + ' estrelas!'
    }, now);
  }
  return { ok: true, builtIndex: idx, cost: cost, item: info.items[idx], completed: completed };
}

function claimDaily(db, cfg, user, now = Date.now()) {
  normalizeUser(user, cfg);
  if (cfg.maintenance) return { error: cfg.maintenanceMessage || 'Servidor em manutenção.', code: 'maintenance' };
  const today = dateKey(now);
  if (user.lastDailyDate === today) return { error: 'Você já resgatou o bônus de hoje. Volte amanhã!' };
  const streak = effectiveDailyStreak(user, now) + 1;
  user.lastDailyDate = today;
  user.dailyStreak = streak;
  user.coins += cfg.dailyBonusCoins;
  user.spins += cfg.dailyBonusSpins;
  let shield = 0;
  if (streak % 7 === 0) {
    const before = user.shields;
    user.shields = Math.min(cfg.maxShields, user.shields + 1);
    shield = user.shields - before;
  }
  return {
    ok: true,
    rewards: { coins: cfg.dailyBonusCoins, spins: cfg.dailyBonusSpins, shield: shield },
    streak: streak
  };
}

function liveEventRanking(db, ev) {
  const rows = [];
  for (const u of Object.values(db.users)) {
    if (u.isBot || u.banned) continue;
    const p = u.eventProgress ? u.eventProgress[ev.id] : null;
    const points = p ? Math.round(Number(p.points) || 0) : 0;
    if (points > 0) rows.push({ userId: u.id, name: u.name, avatar: u.avatar, points: points });
  }
  rows.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'pt-BR'));
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}

function eventLeaderboard(db, ev) {
  if (ev.status === 'ended' && Array.isArray(ev.results)) {
    return ev.results.map((r) => Object.assign({}, r));
  }
  return liveEventRanking(db, ev);
}

function eventView(db, ev, user, now) {
  const ranking = eventLeaderboard(db, ev);
  const myRankRow = ranking.find((r) => r.userId === user.id) || null;
  const p = (user.eventProgress && user.eventProgress[ev.id]) || { points: 0, claimed: false };
  const myPoints = Math.round(Number(p.points) || 0);
  const isProgress = ev.type === 'progress';
  return {
    id: ev.id, name: ev.name, description: ev.description || '', emoji: ev.emoji || '🎉',
    type: ev.type, status: ev.status, goal: ev.goal || 0, rate: ev.rate || 1,
    rewardType: ev.rewardType || 'spins', rewardAmount: ev.rewardAmount || 0,
    prizeType: ev.prizeType || 'spins', prizes: Array.isArray(ev.prizes) ? ev.prizes.slice() : [],
    color: ev.color || '#ffb347', startsAt: ev.startsAt || null, endsAt: ev.endsAt || null,
    createdAt: ev.createdAt || null, endedAt: ev.endedAt || null,
    myPoints: myPoints, myClaimed: !!p.claimed, myRank: myRankRow ? myRankRow.rank : null,
    myReward: myRankRow && myRankRow.reward ? { type: myRankRow.rewardType || ev.prizeType, amount: myRankRow.reward } : null,
    eligible: isProgress && myPoints >= (ev.goal || 0) && !p.claimed,
    progressPct: isProgress && ev.goal > 0 ? Math.min(100, Math.round((myPoints / ev.goal) * 100)) : 0,
    participants: ranking.length,
    leaderboard: ranking.slice(0, 20)
  };
}

function activeEventsForUser(db, user, now) {
  return activeEvents(db, now).map((ev) => eventView(db, ev, user, now));
}

function recentEventsForUser(db, user, now) {
  if (!db.events) return [];
  return Object.values(db.events)
    .filter((ev) => ev.status === 'ended')
    .sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0))
    .slice(0, 4)
    .map((ev) => eventView(db, ev, user, now));
}

function normalizeEventFields(input, existing) {
  const src = Object.assign({}, existing || {}, input || {});
  const name = String(src.name == null ? '' : src.name).trim();
  if (name.length < 2 || name.length > 40) return { error: 'O nome do evento precisa ter entre 2 e 40 caracteres.' };
  const description = String(src.description == null ? '' : src.description).trim();
  if (description.length > 200) return { error: 'A descrição pode ter no máximo 200 caracteres.' };
  const emoji = String(src.emoji == null || src.emoji === '' ? '🎉' : src.emoji).trim();
  if (Array.from(emoji).length > 8) return { error: 'Emoji do evento inválido.' };
  const type = src.type === 'tournament' ? 'tournament' : (src.type === 'progress' ? 'progress' : null);
  if (!type) return { error: 'Tipo de evento inválido.' };
  const rate = Number(src.rate == null || src.rate === '' ? 1 : src.rate);
  if (!Number.isFinite(rate) || rate < 0.1 || rate > 100) return { error: 'O multiplicador de pontos deve ficar entre 0,1 e 100.' };
  const rewardType = ['spins', 'coins', 'shield'].includes(src.rewardType) ? src.rewardType : 'spins';
  const prizeType = ['spins', 'coins', 'shield'].includes(src.prizeType) ? src.prizeType : 'spins';
  const color = /^#[0-9a-fA-F]{6}$/.test(String(src.color || '')) ? String(src.color).toLowerCase() : '#ffb347';
  const startsAt = src.startsAt == null || src.startsAt === '' ? null : Number(src.startsAt);
  const endsAt = src.endsAt == null || src.endsAt === '' ? null : Number(src.endsAt);
  if (startsAt != null && (!Number.isFinite(startsAt) || startsAt < 0)) return { error: 'Data de início inválida.' };
  if (endsAt != null && (!Number.isFinite(endsAt) || endsAt < 0)) return { error: 'Data de término inválida.' };
  if (startsAt != null && endsAt != null && endsAt <= startsAt) return { error: 'O término precisa ser depois do início.' };

  let goal = 0, rewardAmount = 0, prizes = [0, 0, 0];
  if (type === 'progress') {
    goal = Number(src.goal);
    if (!Number.isFinite(goal) || goal < 1 || goal > 1000000000 || !Number.isInteger(goal)) {
      return { error: 'A meta de pontos precisa ser um número inteiro maior que zero.' };
    }
    rewardAmount = Number(src.rewardAmount);
    if (!Number.isFinite(rewardAmount) || rewardAmount < 1 || rewardAmount > 1000000000 || !Number.isInteger(rewardAmount)) {
      return { error: 'O prêmio do evento precisa ser um número inteiro maior que zero.' };
    }
  } else {
    const raw = Array.isArray(src.prizes) ? src.prizes : [];
    prizes = [0, 1, 2].map((i) => {
      const n = Number(raw[i] || 0);
      return Number.isFinite(n) && n > 0 ? Math.min(1000000000, Math.floor(n)) : 0;
    });
    if (!prizes.some((n) => n > 0)) return { error: 'Defina pelo menos um prêmio para o pódio do torneio.' };
  }

  return {
    event: {
      name, description, emoji, type, goal, rate, rewardType, rewardAmount,
      prizeType, prizes, color, startsAt, endsAt
    }
  };
}

function createEvent(db, fields, adminName, now = Date.now()) {
  const ev = Object.assign({
    id: 'ev_' + rid(5), status: 'draft', createdAt: now, createdBy: adminName || 'admin',
    endedAt: null, settledAt: null, settled: false, results: null
  }, fields);
  db.events[ev.id] = ev;
  return ev;
}

function settleEvent(db, ev, now = Date.now()) {
  if (ev.status === 'ended' && ev.settled) return { settled: false, winners: [] };
  const wasActive = ev.status === 'active';
  ev.status = 'ended';
  ev.endedAt = ev.endsAt && ev.endsAt < now ? ev.endsAt : now;
  ev.settled = true;
  ev.settledAt = now;
  const winners = [];
  if (ev.type === 'tournament') {
    const ranking = liveEventRanking(db, ev);
    const results = ranking.slice(0, 20).map((r) => Object.assign({}, r, { reward: 0, rewardType: null }));
    if (wasActive) {
      const prizes = Array.isArray(ev.prizes) ? ev.prizes : [];
      for (let i = 0; i < prizes.length && i < results.length; i++) {
        const amount = Math.max(0, Math.round(Number(prizes[i]) || 0));
        if (amount <= 0) continue;
        const row = results[i];
        const user = db.users[row.userId];
        if (!user || user.banned) continue;
        const actual = applyReward(user, ev.prizeType || 'spins', amount, db.config);
        row.reward = actual;
        row.rewardType = ev.prizeType || 'spins';
        winners.push({ userId: user.id, name: user.name, rank: row.rank, points: row.points, amount: actual, type: ev.prizeType || 'spins' });
        if (!user.isBot) {
          notify(db, user.id, {
            title: row.rank === 1 ? 'Você venceu o torneio!' : 'Você subiu ao pódio!',
            text: row.rank + 'º lugar no evento "' + ev.name + '" com ' + fmtBR(row.points) + ' pontos. Prêmio: +' + fmtBR(actual) + ' ' + rewardLabel(ev.prizeType || 'spins') + '.',
            icon: row.rank === 1 ? '🏆' : '🥈', type: 'event'
          }, now);
        }
      }
    }
    ev.results = results;
    if (winners.length) {
      addFeed(db, {
        type: 'event', icon: '🏆',
        text: 'Torneio "' + ev.name + '" encerrado! ' + winners[0].name + ' venceu com ' + fmtBR(winners[0].points) + ' pontos e levou ' + fmtBR(winners[0].amount) + ' ' + rewardLabel(winners[0].type) + '.'
      }, now);
    } else if (wasActive) {
      addFeed(db, { type: 'event', icon: '🏁', text: 'Evento "' + ev.name + '" encerrado.' }, now);
    }
  } else if (wasActive) {
    addFeed(db, { type: 'event', icon: '🏁', text: 'Evento "' + ev.name + '" encerrado.' }, now);
  }
  return { settled: wasActive, winners: winners };
}

function processEvents(db, now = Date.now()) {
  const result = { changed: false, started: [], ended: [] };
  if (!db.events) return result;
  for (const ev of Object.values(db.events)) {
    if (ev.status === 'scheduled') {
      if (ev.endsAt && now >= ev.endsAt) {
        ev.status = 'ended'; ev.endedAt = ev.endsAt; ev.settled = false; ev.settledAt = now; ev.results = [];
        result.changed = true; result.ended.push(ev.id);
      } else if (now >= (ev.startsAt || 0)) {
        ev.status = 'active';
        addFeed(db, { type: 'event', icon: ev.emoji || '🎉', text: 'Evento "' + ev.name + '" começou! Participe agora.' }, now);
        result.changed = true; result.started.push(ev.id);
      }
    } else if (ev.status === 'active' && ev.endsAt && now >= ev.endsAt) {
      settleEvent(db, ev, now);
      result.changed = true; result.ended.push(ev.id);
    }
  }
  return result;
}

function rewardLabel(type) {
  return type === 'coins' ? 'moedas' : (type === 'shield' ? 'escudo(s)' : 'giros');
}

function claimEvent(db, cfg, ev, user, now = Date.now()) {
  normalizeUser(user, cfg);
  if (cfg.maintenance) return { error: cfg.maintenanceMessage || 'Servidor em manutenção.', code: 'maintenance' };
  if (!ev) return { error: 'Evento não encontrado.' };
  if (ev.status !== 'active' || now < (ev.startsAt || 0) || (ev.endsAt && now >= ev.endsAt)) return { error: 'Este evento não está ativo.' };
  if (ev.type !== 'progress') return { error: 'Torneios têm premiação automática no encerramento.' };
  const cur = user.eventProgress[ev.id] || { points: 0, claimed: false };
  if (cur.claimed) return { error: 'Você já resgatou este prêmio.' };
  if ((cur.points || 0) < ev.goal) return { error: 'Você ainda não atingiu a meta deste evento.' };
  const actual = applyReward(user, ev.rewardType, ev.rewardAmount, cfg);
  cur.claimed = true;
  user.eventProgress[ev.id] = cur;
  user.stats.eventClaims += 1;
  ensureDailyStats(db, now).eventClaims += 1;
  addFeed(db, {
    type: 'event', icon: '🎁', actorId: user.id, actorName: user.name,
    text: user.name + ' resgatou +' + fmtBR(actual) + ' ' + rewardLabel(ev.rewardType) + ' no evento "' + ev.name + '".'
  }, now);
  return { ok: true, reward: { type: ev.rewardType, amount: actual, requested: ev.rewardAmount } };
}

function grantEventPoints(db, ev, targetUser, points, now = Date.now()) {
  const value = Math.max(0, Math.round(Number(points) || 0));
  if (!value) return 0;
  const cur = targetUser.eventProgress[ev.id] || { points: 0, claimed: false };
  cur.points = Math.round((cur.points || 0) + value);
  cur.claimed = !!cur.claimed;
  targetUser.eventProgress[ev.id] = cur;
  return value;
}

function leaderboard(db, meId) {
  const rows = Object.values(db.users)
    .filter((u) => !u.banned)
    .map((u) => ({ userId: u.id, name: u.name, avatar: u.avatar, village: u.village, stars: u.stars, coins: u.coins, isBot: !!u.isBot }))
    .sort((a, b) => b.stars - a.stars || b.village - a.village || b.coins - a.coins || a.name.localeCompare(b.name, 'pt-BR'));
  rows.forEach((r, i) => { r.rank = i + 1; });
  const mine = rows.find((r) => r.userId === meId) || null;
  return { top: rows.slice(0, 50), myRank: mine ? mine.rank : null, total: rows.length };
}

function resetUserProgress(user, cfg, now = Date.now()) {
  user.coins = cfg.initialCoins;
  user.spins = cfg.initialSpins;
  user.stars = 0;
  user.shields = Math.min(cfg.initialShields, cfg.maxShields);
  user.betIndex = cfg.defaultBetIndex;
  user.village = 1;
  user.villageBuilt = [];
  for (let i = 0; i < ITEMS_PER_VILLAGE; i++) user.villageBuilt.push(false);
  user.eventProgress = {};
  user.stats = emptyStats();
  user.lastDailyDate = null;
  user.dailyStreak = 0;
  user.lastSpinAt = 0;
  user.lastRefillAt = now;
  return user;
}

function notificationsFor(db, userId) {
  const list = (db.notifications && db.notifications[userId]) || [];
  return list.slice(0, 30);
}

function buildState(db, user, cfg, now, onlineCount) {
  const lb = leaderboard(db, user.id);
  const notifications = notificationsFor(db, user.id);
  return {
    ok: true,
    serverTime: now,
    config: publicConfig(cfg),
    user: publicUser(user, cfg, now),
    village: villageInfo(user, cfg),
    events: activeEventsForUser(db, user, now),
    recentEvents: recentEventsForUser(db, user, now),
    leaderboard: lb.top,
    myRank: lb.myRank,
    leaderboardTotal: lb.total,
    online: onlineCount || 0,
    feed: (db.feed || []).slice(0, 30),
    notifications: notifications,
    unread: notifications.filter((n) => !n.read).length,
    today: dateKey(now)
  };
}

module.exports = {
  ITEMS_PER_VILLAGE, VILLAGE_THEMES, AVATARS, SYMBOL_IDS, SYMBOL_DEFAULTS, FORCE_PRESETS,
  CONFIG_NUM_FIELDS, DEFAULT_BETS,
  dateKey, yesterdayKey, rid, clone, fmtBR, rewardLabel,
  defaultConfig, publicConfig, applyConfigPatch,
  emptyStats, newUser, normalizeUser, publicUser, villageInfo,
  ensureDailyStats, addFeed, notify, applySpinRegen, activeEvents, applyReward,
  rollSymbols, spin, buildItem, claimDaily, claimEvent, grantEventPoints,
  liveEventRanking, eventLeaderboard, eventView, activeEventsForUser, recentEventsForUser,
  normalizeEventFields, createEvent, settleEvent, processEvents, resetUserProgress,
  leaderboard, notificationsFor, buildState, effectiveDailyStreak
};
