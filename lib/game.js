'use strict';

const crypto = require('crypto');

const ITEMS_PER_VILLAGE = 5;
const BUILDS_PER_ITEM = 6;
const BUILDS_PER_VILLAGE = ITEMS_PER_VILLAGE * BUILDS_PER_ITEM;

const CARDS = [
  { id: 'c_raposa', name: 'Raposa Flamejante', emoji: '🦊', rarity: 'Comum' },
  { id: 'c_panda', name: 'Panda Guerreiro', emoji: '🐼', rarity: 'Comum' },
  { id: 'c_porco', name: 'Porco Sortudo', emoji: '🐷', rarity: 'Comum' },
  { id: 'c_coruja', name: 'Coruja Sábia', emoji: '🦉', rarity: 'Comum' },
  { id: 'c_leao', name: 'Leão Valente', emoji: '🦁', rarity: 'Raro' },
  { id: 'c_tigre', name: 'Tigre Feroz', emoji: '🐯', rarity: 'Raro' },
  { id: 'c_unicornio', name: 'Unicórnio Mágico', emoji: '🦄', rarity: 'Raro' },
  { id: 'c_polvo', name: 'Polvo Tentáculo', emoji: '🐙', rarity: 'Raro' },
  { id: 'c_dragao', name: 'Dragão Dourado', emoji: '🐲', rarity: 'Épico' },
  { id: 'c_lobo', name: 'Lobo da Lua', emoji: '🐺', rarity: 'Épico' },
  { id: 'c_fenix', name: 'Fênix Solar', emoji: '🔥', rarity: 'Lendário' },
  { id: 'c_coroa', name: 'Coroa do Reino', emoji: '👑', rarity: 'Lendário' }
];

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
  { id: 'coin', name: 'Moedas', emoji: '🪙', weight: 22, payout: 80, pairPayout: 4, enabled: true },
  { id: 'bag', name: 'Saco de Moedas', emoji: '💰', weight: 14, payout: 150, pairPayout: 0, enabled: true },
  { id: 'hammer', name: 'Martelo', emoji: '🔨', weight: 18, payout: 0, pairPayout: 0, enabled: true },
  { id: 'pig', name: 'Porco', emoji: '🐷', weight: 14, payout: 0, pairPayout: 0, enabled: true },
  { id: 'shield', name: 'Escudo', emoji: '🛡️', weight: 12, payout: 0, pairPayout: 0, enabled: true },
  { id: 'spins', name: 'Giros', emoji: '⚡', weight: 12, payout: 10, pairPayout: 0, enabled: true },
  { id: 'event', name: 'Símbolo do Evento', emoji: '🎪', weight: 8, payout: 0, pairPayout: 0, enabled: true }
];
const SYMBOL_IDS = SYMBOL_DEFAULTS.map((s) => s.id);

const DEFAULT_BETS = [1, 2, 3, 5, 10, 15, 20, 30, 50, 100, 250, 400, 600, 1000, 6000, 20000];

const FORCE_PRESETS = {
  coin: { label: '3x Moedas (prêmio grande)', symbols: ['coin', 'coin', 'coin'] },
  pair: { label: '2x Moedas (prêmio pequeno)', symbols: ['coin', 'coin', 'hammer'] },
  bag: { label: '3x Saco de moedas (jackpot)', symbols: ['bag', 'bag', 'bag'] },
  hammer: { label: '3x Martelo (ataque)', symbols: ['hammer', 'hammer', 'hammer'] },
  pig: { label: '3x Porco (invasão)', symbols: ['pig', 'pig', 'pig'] },
  shield: { label: '3x Escudo', symbols: ['shield', 'shield', 'shield'] },
  spins: { label: '3x Giros (+10 giros)', symbols: ['spins', 'spins', 'spins'] },
  event: { label: '3x Símbolo do evento (+10 pts x aposta)', symbols: ['event', 'event', 'event'] },
  none: { label: 'Sem prêmio', symbols: ['hammer', 'pig', 'shield'] }
};

const CONFIG_NUM_FIELDS = [
  ['initialCoins', 'Moedas iniciais', 0, 1000000000, true],
  ['initialSpins', 'Giros iniciais', 0, 1000000, true],
  ['initialShields', 'Escudos iniciais', 0, 20, true],
  ['maxShields', 'Máximo de escudos', 1, 20, true],
  ['defaultBetIndex', 'Aposta padrão', 0, 19, true],
  ['spinCap', 'Giros máximos base (barra 50/50)', 1, 1000000, true],
  ['spinCapPerVillage', 'Giros extras por vila concluída', 0, 100000, true],
  ['spinRegenSeconds', 'Segundos por giro recarregado', 0, 86400, true],
  ['dailyBonusCoins', 'Moedas do bônus diário', 0, 1000000000, true],
  ['dailyBonusSpins', 'Giros do bônus diário', 0, 100000, true],
  ['itemBaseCost', 'Custo base da construção', 1, 1000000000, true],
  ['itemCostGrowth', 'Crescimento do custo por objeto', 1.01, 5, false],
  ['villageCompleteCoins', 'Moedas ao completar vila', 0, 1000000000, true],
  ['villageCompleteStars', 'Estrelas extras ao completar vila', 0, 1000000, true],
  ['tripleEverySpins', 'Trinca de evento garantida a cada X giros (0 desliga)', 0, 10000000, true],
  ['attackBaseReward', 'Ataque: moedas base por aposta', 0, 10000000, true],
  ['raidBaseReward', 'Invasão: moedas base por aposta', 0, 10000000, true],
  ['tigerMultiplier', 'Multiplicador do pet Tigre no ataque', 1, 100, false],
  ['lokiCooldownHours', 'Roda de Loki: horas de recarga', 0, 720, false],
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
    version: 2,
    gameName: 'Reino da Sorte',
    tagline: 'Gire, construa e domine o reino',
    accentColor: '#ffc94a',
    maintenance: false,
    maintenanceMessage: 'Estamos fazendo melhorias mágicas no reino. Voltamos em instantes!',
    registrationOpen: true,
    initialCoins: 5000,
    initialSpins: 50,
    initialShields: 1,
    maxShields: 5,
    bets: DEFAULT_BETS.slice(),
    defaultBetIndex: 3,
    spinCap: 50,
    spinCapPerVillage: 10,
    spinRegenSeconds: 60,
    dailyBonusCoins: 1000,
    dailyBonusSpins: 20,
    itemBaseCost: 500,
    itemCostGrowth: 1.35,
    villageCompleteCoins: 2500,
    villageCompleteStars: 0,
    tripleEverySpins: 25,
    attackBaseReward: 40,
    raidBaseReward: 30,
    tigerMultiplier: 2,
    lokiCooldownHours: 4,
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
  for (let i = 0; i < ITEMS_PER_VILLAGE; i++) built.push(0);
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
    tigerActive: false,
    cards: {},
    pendingAction: null,
    lastLokiDate: null,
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
  const oldBuilt = Array.isArray(user.villageBuilt) ? user.villageBuilt : [];
  user.villageBuilt = [];
  for (let i = 0; i < ITEMS_PER_VILLAGE; i++) {
    const v = oldBuilt[i];
    let prog = 0;
    if (typeof v === 'boolean') prog = v ? BUILDS_PER_ITEM : 0;
    else if (typeof v === 'number' && Number.isFinite(v)) prog = Math.max(0, Math.min(BUILDS_PER_ITEM, Math.floor(v)));
    else if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) prog = Math.max(0, Math.min(BUILDS_PER_ITEM, Math.floor(Number(v))));
    user.villageBuilt.push(prog);
  }
  if (!user.eventProgress || typeof user.eventProgress !== 'object') user.eventProgress = {};
  user.stats = Object.assign(emptyStats(), user.stats || {});
  if (!user.lastRefillAt) user.lastRefillAt = Date.now();
  if (!user.avatar) user.avatar = AVATARS[0];
  if (typeof user.note !== 'string') user.note = '';
  user.tigerActive = !!user.tigerActive;
  if (!user.cards || typeof user.cards !== 'object' || Array.isArray(user.cards)) {
    const c = {};
    for (const card of CARDS) c[card.id] = 0;
    user.cards = c;
  }
  if (user.pendingAction && typeof user.pendingAction === 'object') {
    const pa = user.pendingAction;
    const valid = (pa.kind === 'attack' || pa.kind === 'raid') && typeof pa.id === 'string' &&
      Array.isArray(pa.options) && pa.options.length === (pa.kind === 'attack' ? ITEMS_PER_VILLAGE : 3) &&
      Number(pa.expiresAt) > Date.now();
    if (!valid) user.pendingAction = null;
  } else {
    user.pendingAction = null;
  }
  if (typeof user.lastLokiDate !== 'string') user.lastLokiDate = null;
  return user;
}

function spinCapForUser(user, cfg) {
  const base = Math.max(1, Math.round(num(cfg.spinCap, 50)));
  const per = Math.max(0, Math.round(num(cfg.spinCapPerVillage, 0)));
  return Math.min(1000000, base + Math.max(0, (user.village || 1) - 1) * per);
}

function effectiveDailyStreak(user, now) {
  if (!user.lastDailyDate) return 0;
  if (user.lastDailyDate === dateKey(now) || user.lastDailyDate === yesterdayKey(now)) return user.dailyStreak || 0;
  return 0;
}

function nextRefillAt(user, cfg) {
  if (!cfg.spinRegenSeconds || cfg.spinRegenSeconds <= 0) return null;
  if (user.spins >= spinCapForUser(user, cfg)) return null;
  return (user.lastRefillAt || Date.now()) + cfg.spinRegenSeconds * 1000;
}

function lokiWheelReadyAt(user, cfg) {
  const hours = Math.max(0, Number(cfg.lokiCooldownHours) || 0);
  if (!user.lastLokiDate) return 0;
  const last = Date.parse(user.lastLokiDate);
  if (!Number.isFinite(last)) return 0;
  return last + hours * 3600000;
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
    nextRefillAt: nextRefillAt(user, cfg),
    maxSpins: spinCapForUser(user, cfg),
    tigerActive: !!user.tigerActive,
    tigerMultiplier: Number(cfg.tigerMultiplier) || 2,
    cards: clone(user.cards || {}),
    lokiAvailable: now >= lokiWheelReadyAt(user, cfg),
    lokiReadyAt: lokiWheelReadyAt(user, cfg) || 0,
    pendingAction: publicPendingAction(user.pendingAction, now)
  };
}

function villageInfo(user, cfg) {
  const idx = (user.village - 1) % VILLAGE_THEMES.length;
  const cycle = Math.floor((user.village - 1) / VILLAGE_THEMES.length) + 1;
  const theme = VILLAGE_THEMES[idx];
  const builtCount = user.villageBuilt.filter((p) => p >= BUILDS_PER_ITEM).length;
  const builtSteps = user.villageBuilt.reduce((sum, p) => sum + Math.max(0, Math.min(BUILDS_PER_ITEM, p)), 0);
  const totalBuilt = (user.village - 1) * ITEMS_PER_VILLAGE + builtCount;
  const cost = Math.round(cfg.itemBaseCost * Math.pow(cfg.itemCostGrowth, totalBuilt));
  const nextItemIndex = user.villageBuilt.findIndex((p) => p < BUILDS_PER_ITEM);
  return {
    number: user.village,
    name: theme.name,
    themeIndex: idx,
    themeName: theme.name,
    cycle: cycle,
    items: theme.items.map((item, i) => {
      const progress = Math.max(0, Math.min(BUILDS_PER_ITEM, user.villageBuilt[i] || 0));
      return { emoji: item.emoji, name: item.name, built: progress >= BUILDS_PER_ITEM, progress: progress, stars: progress, buildsNeeded: BUILDS_PER_ITEM };
    }),
    builtCount: builtCount,
    builtSteps: builtSteps,
    starsGoal: BUILDS_PER_VILLAGE,
    totalItems: ITEMS_PER_VILLAGE,
    buildsPerItem: BUILDS_PER_ITEM,
    nextItemCost: builtCount >= ITEMS_PER_VILLAGE ? null : cost,
    nextItemIndex: nextItemIndex,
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
  const cap = spinCapForUser(user, cfg);
  if (user.spins >= cap) return 0;
  if (!user.lastRefillAt || user.lastRefillAt > now) user.lastRefillAt = now;
  const interval = cfg.spinRegenSeconds * 1000;
  const ticks = Math.floor((now - user.lastRefillAt) / interval);
  if (ticks <= 0) return 0;
  const add = Math.min(ticks, cap - user.spins);
  user.spins += add;
  user.lastRefillAt += ticks * interval;
  if (user.spins >= cap) user.lastRefillAt = now;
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

function pickTarget(db, attacker, cfg, now, opts = {}) {
  const weekAgo = now - 7 * 86400000;
  let candidates = Object.values(db.users).filter((u) =>
    u.id !== attacker.id && !u.banned && (u.isBot || (u.lastSeenAt || 0) >= weekAgo)
  );
  if (opts.preferNoShield) {
    const noShield = candidates.filter((u) => !(u.shields > 0));
    if (noShield.length) candidates = noShield;
  }
  if (!candidates.length) return null;
  const target = candidates[crypto.randomInt(0, candidates.length)];
  if (target.isBot && target.coins < 4000) {
    target.coins = 8000 + crypto.randomInt(0, 12000);
  }
  return target;
}

function shuffled(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

function publicPendingAction(pa, now = Date.now()) {
  if (!pa || !pa.id || Number(pa.expiresAt) <= now) return null;
  const options = (pa.options || []).map((o) => ({
    index: o.index, emoji: o.emoji, name: o.name
  }));
  return {
    id: pa.id,
    kind: pa.kind,
    title: pa.kind === 'attack' ? 'Ataque ao reino de ' + pa.targetName : 'Invasão à vila de ' + pa.targetName,
    target: {
      id: pa.targetId, name: pa.targetName, avatar: pa.targetAvatar,
      village: pa.targetVillage, themeName: pa.themeName || '', themeIndex: pa.themeIndex || 0
    },
    bet: pa.bet,
    tigerActive: !!pa.tigerActive,
    expiresAt: pa.expiresAt,
    options: options
  };
}

function createPendingAction(db, cfg, user, kind, bet, now) {
  const target = pickTarget(db, user, cfg, now, { preferNoShield: kind === 'attack' });
  if (!target) return null;
  const themeIdx = (target.village - 1) % VILLAGE_THEMES.length;
  const theme = VILLAGE_THEMES[themeIdx];
  const mult = Number(cfg.payoutMultiplier) || 1;
  let options;
  if (kind === 'attack') {
    const base = Math.max(0, Number(cfg.attackBaseReward) || 0) * bet * mult;
    const tiger = user.tigerActive ? Math.max(1, Number(cfg.tigerMultiplier) || 2) : 1;
    const mults = shuffled([0.6, 0.85, 1.15, 1.5, 2.1]);
    options = theme.items.slice(0, ITEMS_PER_VILLAGE).map((it, i) => ({
      index: i, emoji: it.emoji, name: it.name,
      multiplier: mults[i], rewardCoins: Math.max(1, Math.round(base * tiger * mults[i]))
    }));
  } else {
    const base = Math.max(0, Number(cfg.raidBaseReward) || 0) * bet * mult;
    const m = shuffled([0.7, 1.35, 2.3]);
    options = [0, 1, 2].map((i) => ({
      index: i, emoji: '🕳️', name: 'Cova ' + (i + 1),
      multiplier: m[i], rewardCoins: Math.max(1, Math.round(base * m[i]))
    }));
  }
  return {
    id: 'pa_' + rid(5), kind: kind, targetId: target.id, targetName: target.name,
    targetAvatar: target.avatar, targetVillage: target.village, themeIndex: themeIdx,
    themeName: theme.name, bet: bet, tigerActive: !!user.tigerActive,
    tigerMultiplier: Math.max(1, Number(cfg.tigerMultiplier) || 2),
    payoutMultiplier: mult, options: options, createdAt: now, expiresAt: now + 15 * 60 * 1000
  };
}

function resolvePendingAction(db, cfg, user, input, now = Date.now()) {
  normalizeUser(user, cfg);
  if (cfg.maintenance) return { error: cfg.maintenanceMessage || 'Servidor em manutenção.', code: 'maintenance' };
  const pa = user.pendingAction;
  if (!pa || !pa.id) return { error: 'Você não tem nenhum ataque ou invasão pendente.', code: 'no_pending' };
  if (Number(pa.expiresAt) <= now) { user.pendingAction = null; return { error: 'A ação pendente expirou. Gire novamente.', code: 'expired' }; }
  const kind = String(input && input.kind || '');
  const actionId = String(input && input.actionId || '');
  if (kind && kind !== pa.kind) return { error: 'Tipo de ação não corresponde à ação pendente.', code: 'invalid' };
  if (actionId && actionId !== pa.id) return { error: 'Ação pendente desatualizada. Recarregue o jogo.', code: 'invalid' };
  const choice = Number(input && input.choice);
  if (!Number.isInteger(choice) || choice < 0 || choice >= pa.options.length) return { error: 'Escolha uma opção válida.', code: 'invalid' };
  const opt = pa.options[choice];
  const target = db.users[pa.targetId] || null;
  let reward = Math.max(0, Math.round(Number(opt.rewardCoins) || 0));
  let blockedByShield = false;
  if (pa.kind === 'attack' && target && target.shields > 0) {
    target.shields -= 1;
    blockedByShield = true;
    reward = Math.round(reward / 2);
  }
  let stolen = 0;
  if (target) {
    stolen = Math.min(target.coins, reward);
    target.coins -= stolen;
    target.stats = Object.assign(emptyStats(), target.stats || {});
    if (pa.kind === 'attack') target.stats.timesAttacked = (target.stats.timesAttacked || 0) + 1;
    else target.stats.timesRaided = (target.stats.timesRaided || 0) + 1;
  }
  user.coins += reward;
  user.stats.coinsWon += reward;
  user.stats.stolen += stolen;
  if (reward > user.stats.biggestWin) user.stats.biggestWin = reward;
  if (pa.kind === 'attack') user.stats.attacks += 1; else user.stats.raids += 1;
  user.pendingAction = null;
  const ds = ensureDailyStats(db, now);
  ds.coinsWon += reward;
  const tName = target ? target.name : pa.targetName;
  const tId = target ? target.id : pa.targetId;
  const tigerApplied = pa.kind === 'attack' && !!pa.tigerActive;
  const tigerMultiplier = tigerApplied ? (Number(pa.tigerMultiplier) || 2) : 1;
  const actionLabel = pa.kind === 'attack' ? 'atacou' : 'invadiu';
  addFeed(db, {
    type: pa.kind, icon: pa.kind === 'attack' ? '🔨' : '🐷',
    actorId: user.id, actorName: user.name, targetId: tId, targetName: tName,
    text: user.name + ' ' + actionLabel + ' ' + tName + ' (' + opt.emoji + ' ' + opt.name + ') e levou ' + fmtBR(reward) + ' moedas' +
      (blockedByShield ? ' — o escudo absorveu metade do ataque!' : '') + (tigerApplied ? ' 🐯 x' + tigerMultiplier : '') + '.'
  }, now);
  if (target && !target.isBot) {
    notify(db, target.id, {
      title: pa.kind === 'attack' ? 'Você foi atacado!' : 'Sua vila foi invadida!',
      text: user.name + (pa.kind === 'attack' ? ' atingiu ' + opt.emoji + ' ' + opt.name + ' com um raio' : ' cavou ' + opt.name + ' na sua vila') +
        ' e levou ' + fmtBR(stolen) + ' moedas.' + (blockedByShield ? ' Seu escudo bloqueou metade do ataque.' : ''),
      icon: pa.kind === 'attack' ? '🔨' : '🐷', type: pa.kind
    }, now);
  }
  return {
    ok: true,
    result: {
      id: pa.id, kind: pa.kind, choice: choice,
      option: { index: opt.index, emoji: opt.emoji, name: opt.name },
      reward: reward, stolen: stolen, target: { id: tId, name: tName, avatar: target ? target.avatar : pa.targetAvatar },
      tigerApplied: tigerApplied, tigerMultiplier: tigerMultiplier,
      blockedByShield: blockedByShield, bet: pa.bet
    }
  };
}

function cancelPendingAction(user) {
  if (!user.pendingAction) return { ok: true };
  user.pendingAction = null;
  return { ok: true };
}

function resolveSpinLegacy(db, cfg, user, ids, bet, now) {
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
    bet: bet, eventPoints: 0, eventSymbols: counts.event || 0,
    pendingAction: null, guaranteedTriple: false
  };

  if (allSame) {
    const sym = byId[ids[0]];
    if (ids[0] === 'coin') {
      outcome.type = 'coins';
      outcome.payout = basePayout(sym);
      user.coins += outcome.payout;
      outcome.title = 'Três moedas!';
      outcome.message = 'Você ganhou ' + fmtBR(outcome.payout) + ' moedas!';
    } else if (ids[0] === 'bag') {
      outcome.type = 'bag';
      outcome.payout = basePayout(sym);
      user.coins += outcome.payout;
      user.stats.chests += 1;
      outcome.title = 'Saco de moedas!';
      outcome.message = 'O saco estourou de moedas: +' + fmtBR(outcome.payout) + ' moedas!';
    } else if (ids[0] === 'hammer') {
      outcome.type = 'attack';
      const pending = createPendingAction(db, cfg, user, 'attack', bet, now);
      if (pending) {
        user.pendingAction = pending;
        outcome.pendingAction = publicPendingAction(pending, now);
        outcome.target = { id: pending.targetId, name: pending.targetName, avatar: pending.targetAvatar, village: pending.targetVillage };
        outcome.title = 'Três martelos!';
        outcome.message = 'Ataque! Escolha uma construção de ' + pending.targetName + ' para atingir com o raio.';
        if (user.tigerActive) outcome.message += ' 🐯 Tigre x' + (Number(cfg.tigerMultiplier) || 2) + ' ativo!';
      } else {
        outcome.payout = Math.max(0, Math.round((Number(cfg.attackBaseReward) || 0) * mult * bet));
        user.coins += outcome.payout;
        user.stats.attacks += 1;
        outcome.title = 'Três martelos!';
        outcome.message = 'Não havia alvo por perto, mas você ganhou ' + fmtBR(outcome.payout) + ' moedas!';
      }
    } else if (ids[0] === 'pig') {
      outcome.type = 'raid';
      const pending = createPendingAction(db, cfg, user, 'raid', bet, now);
      if (pending) {
        user.pendingAction = pending;
        outcome.pendingAction = publicPendingAction(pending, now);
        outcome.target = { id: pending.targetId, name: pending.targetName, avatar: pending.targetAvatar, village: pending.targetVillage };
        outcome.title = 'Três porcos!';
        outcome.message = 'Invasão! Escolha uma das 3 covas na vila de ' + pending.targetName + ' para cavar.';
      } else {
        outcome.payout = Math.max(0, Math.round((Number(cfg.raidBaseReward) || 0) * mult * bet));
        user.coins += outcome.payout;
        user.stats.raids += 1;
        outcome.title = 'Três porcos!';
        outcome.message = 'Não havia vila por perto, mas você achou ' + fmtBR(outcome.payout) + ' moedas!';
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
    } else if (ids[0] === 'spins') {
      outcome.type = 'spins';
      outcome.spinsGain = Math.max(0, Math.round((sym ? sym.payout : 10) * mult));
      user.spins += outcome.spinsGain;
      outcome.title = 'Giros extras!';
      outcome.message = '+' + fmtBR(outcome.spinsGain) + ' giros para continuar girando!';
    } else if (ids[0] === 'event') {
      outcome.type = 'event';
      outcome.title = 'Símbolo do evento x3!';
      outcome.message = 'Trinca do evento! Vale 10 pontos multiplicados pela sua aposta no evento principal.';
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

  if (outcome.type === 'coins' || outcome.type === 'bag' || outcome.type === 'coins_pair') {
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
  if (user.pendingAction && Number(user.pendingAction.expiresAt) > now) {
    return { error: 'Conclua o ataque ou a invasão pendente antes de girar.', code: 'pending_action', pendingAction: publicPendingAction(user.pendingAction, now) };
  }
  if (user.pendingAction) user.pendingAction = null;

  if (!db.meta || typeof db.meta !== 'object') db.meta = {};
  const forced = takeForced(db, user.id);
  let symbols;
  let guaranteedTriple = false;
  if (forced) {
    symbols = forced.symbols.slice();
  } else {
    const every = Math.max(0, Math.floor(Number(cfg.tripleEverySpins) || 0));
    const counter = Math.max(0, Math.floor(Number(db.meta.tripleCounter) || 0));
    if (every > 0 && counter + 1 >= every) {
      symbols = ['event', 'event', 'event'];
      guaranteedTriple = true;
      db.meta.tripleCounter = 0;
    } else {
      symbols = rollSymbols(cfg);
      if (symbols.length === 3 && symbols.every((s) => s === 'event')) db.meta.tripleCounter = 0;
      else db.meta.tripleCounter = counter + 1;
    }
  }
  const cap = spinCapForUser(user, cfg);
  const wasAtOrAboveCap = user.spins >= cap;
  if (!user.lastRefillAt) user.lastRefillAt = now;
  user.spins -= 1;
  if (wasAtOrAboveCap && user.spins < cap) user.lastRefillAt = now;

  const outcome = resolveSpin(db, cfg, user, symbols, bet, now);
  outcome.guaranteedTriple = guaranteedTriple;
  const points = awardEventPoints(db, user, bet, outcome, now);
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
    energy: outcome.spinsGain, eventPoints: points, forced: !!forced, guaranteedTriple: guaranteedTriple
  });
  if (db.spinLogs.length > 200) db.spinLogs.length = 200;

  return { ok: true, outcome: outcome };
}

function awardEventPoints(db, user, bet, outcome, now) {
  const ids = (outcome && outcome.symbols) || [];
  const eventSymbols = ids.filter((id) => id === 'event').length;
  let total = 0;
  for (const ev of activeEvents(db, now)) {
    let pts = 0;
    const rate = Number(ev.rate) || 1;
    if (ev.type === 'bar') {
      if (eventSymbols <= 0) continue;
      const base = eventSymbols >= 3 ? 10 : eventSymbols;
      pts = Math.max(1, Math.round(base * bet * rate));
    } else if (ev.type === 'tournament') {
      pts = Math.max(1, Math.round(bet * rate));
    } else {
      pts = Math.max(1, Math.round(bet * rate * ((outcome && outcome.type === 'bag') ? 3 : 1)));
    }
    if (pts <= 0) continue;
    const cur = user.eventProgress[ev.id] || { points: 0, claimed: false, claimedMilestones: [] };
    cur.points = Math.round((cur.points || 0) + pts);
    cur.claimed = !!cur.claimed;
    if (!Array.isArray(cur.claimedMilestones)) cur.claimedMilestones = [];
    user.eventProgress[ev.id] = cur;
    total += pts;
  }
  return total;
}

function buildItem(db, cfg, user, now = Date.now()) {
  normalizeUser(user, cfg);
  if (cfg.maintenance) return { error: cfg.maintenanceMessage || 'Servidor em manutenção.', code: 'maintenance' };
  const info = villageInfo(user, cfg);
  const idx = user.villageBuilt.findIndex((p) => p < BUILDS_PER_ITEM);
  if (idx < 0) return { error: 'Esta vila já está completa.' };
  const cost = info.nextItemCost;
  if (user.coins < cost) return { error: 'Moedas insuficientes. Você precisa de ' + fmtBR(cost) + ' moedas.' };
  user.coins -= cost;
  user.villageBuilt[idx] = Math.min(BUILDS_PER_ITEM, (user.villageBuilt[idx] || 0) + 1);
  user.stars += 1;

  const ds = ensureDailyStats(db, now);
  ds.coinsSpent += cost;
  const itemCompleted = user.villageBuilt[idx] >= BUILDS_PER_ITEM;
  const builtCount = user.villageBuilt.filter((p) => p >= BUILDS_PER_ITEM).length;
  let completed = null;
  if (builtCount >= ITEMS_PER_VILLAGE) {
    const oldVillage = user.village;
    const themeName = info.name;
    user.village += 1;
    user.villageBuilt = [];
    for (let i = 0; i < ITEMS_PER_VILLAGE; i++) user.villageBuilt.push(0);
    user.stars += Math.max(0, Math.round(Number(cfg.villageCompleteStars) || 0));
    user.coins += Math.max(0, Math.round(Number(cfg.villageCompleteCoins) || 0));
    user.stats.villageCompletions += 1;
    completed = {
      village: oldVillage,
      name: themeName,
      stars: Math.max(0, Number(cfg.villageCompleteStars) || 0),
      coins: Math.max(0, Number(cfg.villageCompleteCoins) || 0),
      nextVillage: user.village,
      maxSpins: spinCapForUser(user, cfg)
    };
    addFeed(db, {
      type: 'village', icon: '🏆', actorId: user.id, actorName: user.name,
      text: user.name + ' completou a vila ' + oldVillage + ' (' + themeName + ') com 30 estrelas! Nova vila: ' + user.village + '.'
    }, now);
  }
  return { ok: true, builtIndex: idx, progress: user.villageBuilt[idx] === undefined ? 0 : (completed ? 0 : user.villageBuilt[idx]), cost: cost, item: info.items[idx], itemCompleted: itemCompleted, starsGain: 1, completed: completed };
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

function ensureCards(user) {
  if (!user.cards || typeof user.cards !== 'object' || Array.isArray(user.cards)) user.cards = {};
  return user.cards;
}

function grantCards(user, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const drawn = [];
  if (!n) return drawn;
  const weights = CARDS.map((c) => c.rarity === 'Comum' ? 6 : (c.rarity === 'Raro' ? 4 : (c.rarity === 'Épico' ? 2 : 1)));
  const total = weights.reduce((a, b) => a + b, 0);
  for (let k = 0; k < n; k++) {
    let roll = crypto.randomInt(0, total);
    let chosen = CARDS[CARDS.length - 1];
    for (let i = 0; i < CARDS.length; i++) {
      if (roll < weights[i]) { chosen = CARDS[i]; break; }
      roll -= weights[i];
    }
    drawn.push({ id: chosen.id, name: chosen.name, emoji: chosen.emoji, rarity: chosen.rarity });
    if (!user.cards || typeof user.cards !== 'object') user.cards = {};
    user.cards[chosen.id] = (user.cards[chosen.id] || 0) + 1;
  }
  return drawn;
}

const LOKI_SEGMENTS = [
  { id: 'coins_small', label: '2.000 moedas', emoji: '🪙', color: '#ffcf4a', weight: 22, type: 'coins', amount: 2000 },
  { id: 'spins_small', label: '15 giros', emoji: '⚡', color: '#5ec8ff', weight: 22, type: 'spins', amount: 15 },
  { id: 'cards', label: '2 cartas', emoji: '🃏', color: '#ff7bb0', weight: 14, type: 'cards', amount: 2 },
  { id: 'shield', label: 'Escudo', emoji: '🛡️', color: '#9b7bff', weight: 12, type: 'shield', amount: 1 },
  { id: 'coins_big', label: '8.000 moedas', emoji: '💰', color: '#ffb347', weight: 10, type: 'coins', amount: 8000 },
  { id: 'spins_big', label: '40 giros', emoji: '🌀', color: '#34d399', weight: 9, type: 'spins', amount: 40 },
  { id: 'event_points', label: '30 pts de evento', emoji: '🎪', color: '#f472b6', weight: 7, type: 'eventPoints', amount: 30 },
  { id: 'tiger', label: 'Tigre x2 ativado', emoji: '🐯', color: '#fb7185', weight: 4, type: 'tiger', amount: 1 }
];

function spinLokiWheel(db, cfg, user, now = Date.now()) {
  normalizeUser(user, cfg);
  if (cfg.maintenance) return { error: cfg.maintenanceMessage || 'Servidor em manutenção.', code: 'maintenance' };
  const readyAt = lokiWheelReadyAt(user, cfg);
  if (now < readyAt) return { error: 'A Roda de Loki ainda está carregando. Volte em instantes.', code: 'cooldown', readyAt: readyAt };
  const total = LOKI_SEGMENTS.reduce((s, x) => s + x.weight, 0);
  let roll = crypto.randomInt(0, total);
  let index = 0;
  for (let i = 0; i < LOKI_SEGMENTS.length; i++) {
    if (roll < LOKI_SEGMENTS[i].weight) { index = i; break; }
    roll -= LOKI_SEGMENTS[i].weight;
  }
  const seg = LOKI_SEGMENTS[index];
  user.lastLokiDate = new Date(now).toISOString();
  let actual = 0;
  let cards = [];
  let description = '';
  if (seg.type === 'coins') {
    actual = applyReward(user, 'coins', seg.amount, cfg);
    description = '+' + fmtBR(actual) + ' moedas!';
  } else if (seg.type === 'spins') {
    actual = applyReward(user, 'spins', seg.amount, cfg);
    description = '+' + fmtBR(actual) + ' giros!';
  } else if (seg.type === 'shield') {
    actual = applyReward(user, 'shield', seg.amount, cfg);
    description = '+' + actual + ' escudo de proteção!';
  } else if (seg.type === 'cards') {
    cards = grantCards(user, seg.amount);
    actual = cards.length;
    description = '+' + cards.length + ' carta(s): ' + cards.map((c) => c.emoji + ' ' + c.name).join(', ');
  } else if (seg.type === 'eventPoints') {
    const bars = activeEvents(db, now).filter((ev) => ev.type === 'bar');
    if (bars.length) {
      for (const ev of bars) {
        const cur = user.eventProgress[ev.id] || { points: 0, claimed: false, claimedMilestones: [] };
        cur.points = Math.round((cur.points || 0) + seg.amount);
        if (!Array.isArray(cur.claimedMilestones)) cur.claimedMilestones = [];
        user.eventProgress[ev.id] = cur;
      }
      actual = seg.amount;
      description = '+' + seg.amount + ' pontos no evento principal!';
    } else {
      actual = applyReward(user, 'coins', 2500, cfg);
      description = 'Sem evento ativo: +' + fmtBR(actual) + ' moedas!';
    }
  } else if (seg.type === 'tiger') {
    user.tigerActive = true;
    actual = 1;
    description = '🐯 Tigre ativado! Suas moedas de ataque valem x' + (Number(cfg.tigerMultiplier) || 2) + '!';
  }
  user.stats = Object.assign(emptyStats(), user.stats || {});
  addFeed(db, {
    type: 'loki', icon: seg.emoji, actorId: user.id, actorName: user.name,
    text: user.name + ' girou a Roda de Loki e ganhou: ' + description
  }, now);
  return {
    ok: true,
    index: index, prize: { index: index, id: seg.id, label: seg.label, emoji: seg.emoji, type: seg.type, value: actual, description: description, cards: cards },
    readyAt: lokiWheelReadyAt(user, cfg)
  };
}

function toggleTiger(user, active) {
  user.tigerActive = typeof active === 'boolean' ? active : !user.tigerActive;
  return { ok: true, tigerActive: !!user.tigerActive };
}

function defaultBarMilestones() {
  return [
    { points: 5, label: '10 giros', emoji: '⚡', spins: 10, coins: 0, cards: 0, shields: 0 },
    { points: 15, label: 'Baú: 10 giros + 2 cartas', emoji: '🎁', spins: 10, coins: 0, cards: 2, shields: 0 },
    { points: 30, label: '20 giros', emoji: '⚡', spins: 20, coins: 0, cards: 0, shields: 0 },
    { points: 50, label: '2.000 moedas', emoji: '🪙', spins: 0, coins: 2000, cards: 0, shields: 0 },
    { points: 75, label: 'Baú: 25 giros + 3 cartas', emoji: '🎁', spins: 25, coins: 0, cards: 3, shields: 0 },
    { points: 105, label: '30 giros', emoji: '⚡', spins: 30, coins: 0, cards: 0, shields: 0 },
    { points: 140, label: '5.000 moedas', emoji: '🪙', spins: 0, coins: 5000, cards: 0, shields: 0 },
    { points: 175, label: 'Baú: 40 giros + 4 cartas', emoji: '🎁', spins: 40, coins: 0, cards: 4, shields: 0 },
    { points: 220, label: 'GRANDE PRÊMIO: 100 giros + 25.000 moedas + 5 cartas', emoji: '🏆', spins: 100, coins: 25000, cards: 5, shields: 0 }
  ];
}

function defaultTournamentPrizeCoins() {
  return [50000, 25000, 10000];
}

function seedDefaultEvents(db, now = Date.now()) {
  const bar = createEvent(db, {
    name: 'Festa do Mel', emoji: '🍯', description: 'Ganhe pontos com o símbolo do evento e colete giros, baús de cartas e o grande prêmio!',
    type: 'bar', goal: 220, rate: 1, rewardType: 'spins', rewardAmount: 0,
    prizeType: 'spins', prizes: [0, 0, 0], prizeCoins: [0, 0, 0], milestones: defaultBarMilestones(),
    color: '#ffb347', startsAt: now - 3600000, endsAt: now + 7 * 86400000
  }, 'sistema', now - 3600000);
  bar.status = 'active';
  const tourney = createEvent(db, {
    name: 'Torneio Relâmpago', emoji: '🏆', description: 'Some pontos a cada giro e dispute giros + moedas no pódio!',
    type: 'tournament', goal: 0, rate: 1.5, rewardType: 'spins', rewardAmount: 0,
    prizeType: 'spins', prizes: [300, 150, 80], prizeCoins: defaultTournamentPrizeCoins(),
    color: '#8b6bff', startsAt: now - 7200000, endsAt: now + 3 * 86400000
  }, 'sistema', now - 7200000);
  tourney.status = 'active';
  return { bar: bar, tourney: tourney };
}

function migrateDatabase(db, now = Date.now()) {
  if (!db || typeof db !== 'object') return db;
  db.meta = db.meta || {};
  const fromVersion = Math.max(0, Math.floor(Number(db.meta.version) || 0));
  if (fromVersion >= 2) return db;
  const defaults = defaultConfig();
  db.config = Object.assign({}, defaults, db.config || {});
  const cfg = db.config;
  cfg.version = 2;
  cfg.symbols = defaults.symbols.map((s) => Object.assign({}, s));
  if (Number(cfg.initialSpins) === 100) cfg.initialSpins = 50;
  if (Number(cfg.spinCap) === 100) cfg.spinCap = 50;
  if (Number(cfg.villageCompleteStars) === 10) cfg.villageCompleteStars = 0;
  cfg.spinCapPerVillage = defaults.spinCapPerVillage;
  cfg.tripleEverySpins = defaults.tripleEverySpins;
  cfg.attackBaseReward = defaults.attackBaseReward;
  cfg.raidBaseReward = defaults.raidBaseReward;
  cfg.tigerMultiplier = defaults.tigerMultiplier;
  cfg.lokiCooldownHours = defaults.lokiCooldownHours;
  db.meta.version = 2;
  db.meta.tripleCounter = 0;
  db.events = db.events || {};
  const legacyEvents = Object.values(db.events).filter((ev) => ev && (ev.status === 'active' || ev.status === 'scheduled' || ev.status === 'draft'));
  for (const ev of legacyEvents) {
    if (ev.type === 'progress' || ev.type === 'tournament') {
      if (ev.status === 'active') { try { settleEvent(db, ev, now); } catch (e) { ev.status = 'ended'; ev.settled = true; ev.endedAt = now; ev.settledAt = now; } }
      else { ev.status = 'ended'; ev.settled = true; ev.endedAt = now; ev.settledAt = now; }
    }
  }
  for (const ev of Object.values(db.events)) {
    if (!ev || typeof ev !== 'object') continue;
    if (ev.type === 'tournament' && !Array.isArray(ev.prizeCoins)) ev.prizeCoins = [0, 0, 0];
  }
  db.forcedSpins = (Array.isArray(db.forcedSpins) ? db.forcedSpins : []).map((f) => {
    if (!f) return null;
    const map = { energy: 'spins', chest: 'bag' };
    const symbols = (f.symbols || []).map((s) => map[s] || s);
    if (symbols.length !== 3 || symbols.some((s) => !SYMBOL_IDS.includes(s))) return null;
    return Object.assign({}, f, { symbols: symbols });
  }).filter(Boolean);
  const hasBar = Object.values(db.events).some((ev) => ev && ev.status === 'active' && ev.type === 'bar');
  const hasTourney = Object.values(db.events).some((ev) => ev && ev.status === 'active' && ev.type === 'tournament');
  if (!hasBar || !hasTourney) {
    const seeded = seedDefaultEvents(db, now);
    if (hasBar) { db.events[seeded.bar.id].status = 'draft'; }
    if (hasTourney) { db.events[seeded.tourney.id].status = 'draft'; }
  }
  addFeed(db, { type: 'system', icon: '🎉', text: 'O Reino da Sorte foi reformulado: novo evento da barra, torneio relâmpago, Roda de Loki, pet Tigre e ataques interativos!' }, now);
  return db;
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
  const p = (user.eventProgress && user.eventProgress[ev.id]) || { points: 0, claimed: false, claimedMilestones: [] };
  const myPoints = Math.round(Number(p.points) || 0);
  const isProgress = ev.type === 'progress';
  const isBar = ev.type === 'bar';
  const claimedMs = Array.isArray(p.claimedMilestones) ? p.claimedMilestones : [];
  const base = {
    id: ev.id, name: ev.name, description: ev.description || '', emoji: ev.emoji || '🎉',
    type: ev.type, status: ev.status, goal: ev.goal || 0, rate: ev.rate || 1,
    rewardType: ev.rewardType || 'spins', rewardAmount: ev.rewardAmount || 0,
    prizeType: ev.prizeType || 'spins', prizes: Array.isArray(ev.prizes) ? ev.prizes.slice() : [],
    prizeCoins: Array.isArray(ev.prizeCoins) ? ev.prizeCoins.slice() : [0, 0, 0],
    color: ev.color || '#ffb347', startsAt: ev.startsAt || null, endsAt: ev.endsAt || null,
    createdAt: ev.createdAt || null, endedAt: ev.endedAt || null,
    myPoints: myPoints, myClaimed: !!p.claimed, myRank: myRankRow ? myRankRow.rank : null,
    myReward: myRankRow && myRankRow.reward ? { type: myRankRow.rewardType || ev.prizeType, amount: myRankRow.reward, coins: myRankRow.rewardCoins || 0 } : null,
    eligible: isProgress && myPoints >= (ev.goal || 0) && !p.claimed,
    progressPct: isProgress && ev.goal > 0 ? Math.min(100, Math.round((myPoints / ev.goal) * 100)) : 0,
    participants: ranking.length,
    leaderboard: ranking.slice(0, 20)
  };
  if (isBar) {
    const milestones = (Array.isArray(ev.milestones) ? ev.milestones : []).map((m, i) => ({
      index: i, points: Math.max(0, Math.round(Number(m.points) || 0)),
      label: String(m.label || ''), emoji: String(m.emoji || '🎁'),
      spins: Math.max(0, Math.round(Number(m.spins) || 0)),
      coins: Math.max(0, Math.round(Number(m.coins) || 0)),
      cards: Math.max(0, Math.round(Number(m.cards) || 0)),
      shields: Math.max(0, Math.round(Number(m.shields) || 0)),
      reached: myPoints >= Math.round(Number(m.points) || 0),
      claimed: claimedMs.includes(i),
      claimable: myPoints >= Math.round(Number(m.points) || 0) && !claimedMs.includes(i)
    })).sort((a, b) => a.points - b.points);
    const goal = milestones.length ? milestones[milestones.length - 1].points : (ev.goal || 0);
    base.milestones = milestones;
    base.goal = goal;
    base.eligible = milestones.some((m) => m.claimable);
    base.progressPct = goal > 0 ? Math.min(100, Math.round((myPoints / goal) * 100)) : 0;
    base.myClaimed = milestones.length > 0 && milestones.every((m) => m.claimed);
  }
  return base;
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
  const type = (src.type === 'tournament' || src.type === 'progress' || src.type === 'bar') ? src.type : null;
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

  let goal = 0, rewardAmount = 0, prizes = [0, 0, 0], prizeCoins = [0, 0, 0], milestones = [];
  if (type === 'progress') {
    goal = Number(src.goal);
    if (!Number.isFinite(goal) || goal < 1 || goal > 1000000000 || !Number.isInteger(goal)) {
      return { error: 'A meta de pontos precisa ser um número inteiro maior que zero.' };
    }
    rewardAmount = Number(src.rewardAmount);
    if (!Number.isFinite(rewardAmount) || rewardAmount < 1 || rewardAmount > 1000000000 || !Number.isInteger(rewardAmount)) {
      return { error: 'O prêmio do evento precisa ser um número inteiro maior que zero.' };
    }
  } else if (type === 'bar') {
    const rawMs = Array.isArray(src.milestones) && src.milestones.length ? src.milestones : defaultBarMilestones();
    if (rawMs.length > 20) return { error: 'A barra pode ter no máximo 20 marcos.' };
    const parsed = [];
    for (const raw of rawMs) {
      const pts = Number(raw && raw.points);
      if (!Number.isFinite(pts) || pts < 1 || pts > 1000000000 || !Number.isInteger(pts)) {
        return { error: 'Os pontos dos marcos da barra devem ser inteiros maiores que zero.' };
      }
      const numField = (k) => {
        const n = Number(raw && raw[k] || 0);
        return Number.isFinite(n) && n > 0 ? Math.min(1000000000, Math.floor(n)) : 0;
      };
      parsed.push({
        points: Math.floor(pts),
        label: String(raw && raw.label || '').trim().slice(0, 120),
        emoji: String(raw && raw.emoji || '🎁').trim().slice(0, 8) || '🎁',
        spins: numField('spins'), coins: numField('coins'), cards: numField('cards'), shields: numField('shields')
      });
    }
    parsed.sort((a, b) => a.points - b.points);
    if (!parsed.length) return { error: 'Defina ao menos um marco para a barra de eventos.' };
    milestones = parsed;
    goal = milestones[milestones.length - 1].points;
  } else {
    const raw = Array.isArray(src.prizes) ? src.prizes : [];
    prizes = [0, 1, 2].map((i) => {
      const n = Number(raw[i] || 0);
      return Number.isFinite(n) && n > 0 ? Math.min(1000000000, Math.floor(n)) : 0;
    });
    if (!prizes.some((n) => n > 0)) return { error: 'Defina pelo menos um prêmio para o pódio do torneio.' };
    const rawCoins = Array.isArray(src.prizeCoins) ? src.prizeCoins : [];
    prizeCoins = [0, 1, 2].map((i) => {
      const n = Number(rawCoins[i] || 0);
      return Number.isFinite(n) && n > 0 ? Math.min(1000000000, Math.floor(n)) : 0;
    });
  }

  return {
    event: {
      name, description, emoji, type, goal, rate, rewardType, rewardAmount,
      prizeType, prizes, prizeCoins, milestones, color, startsAt, endsAt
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
    const results = ranking.slice(0, 20).map((r) => Object.assign({}, r, { reward: 0, rewardType: null, rewardCoins: 0 }));
    if (wasActive) {
      const prizes = Array.isArray(ev.prizes) ? ev.prizes : [];
      const prizeCoins = Array.isArray(ev.prizeCoins) ? ev.prizeCoins : [];
      for (let i = 0; i < 3 && i < results.length; i++) {
        const amount = Math.max(0, Math.round(Number(prizes[i]) || 0));
        const coins = Math.max(0, Math.round(Number(prizeCoins[i]) || 0));
        if (amount <= 0 && coins <= 0) continue;
        const row = results[i];
        const user = db.users[row.userId];
        if (!user || user.banned) continue;
        const actual = amount > 0 ? applyReward(user, ev.prizeType || 'spins', amount, db.config) : 0;
        const actualCoins = coins > 0 ? applyReward(user, 'coins', coins, db.config) : 0;
        row.reward = actual;
        row.rewardType = amount > 0 ? (ev.prizeType || 'spins') : 'coins';
        row.rewardCoins = actualCoins;
        const parts = [];
        if (actual > 0) parts.push('+' + fmtBR(actual) + ' ' + rewardLabel(ev.prizeType || 'spins'));
        if (actualCoins > 0) parts.push('+' + fmtBR(actualCoins) + ' moedas');
        winners.push({ userId: user.id, name: user.name, rank: row.rank, points: row.points, amount: actual, type: ev.prizeType || 'spins', coins: actualCoins });
        if (!user.isBot) {
          notify(db, user.id, {
            title: row.rank === 1 ? 'Você venceu o torneio!' : 'Você subiu ao pódio!',
            text: row.rank + 'º lugar no evento "' + ev.name + '" com ' + fmtBR(row.points) + ' pontos. Prêmio: ' + parts.join(' e ') + '.',
            icon: row.rank === 1 ? '🏆' : '🥈', type: 'event'
          }, now);
        }
      }
    }
    ev.results = results;
    if (winners.length) {
      const w0 = winners[0];
      const wParts = [];
      if (w0.amount > 0) wParts.push(fmtBR(w0.amount) + ' ' + rewardLabel(w0.type));
      if (w0.coins > 0) wParts.push(fmtBR(w0.coins) + ' moedas');
      addFeed(db, {
        type: 'event', icon: '🏆',
        text: 'Torneio "' + ev.name + '" encerrado! ' + w0.name + ' venceu com ' + fmtBR(w0.points) + ' pontos e levou ' + wParts.join(' + ') + '.'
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
  if (ev.type === 'tournament') return { error: 'Torneios têm premiação automática no encerramento.' };
  const cur = user.eventProgress[ev.id] || { points: 0, claimed: false, claimedMilestones: [] };
  if (ev.type === 'bar') {
    if (!Array.isArray(cur.claimedMilestones)) cur.claimedMilestones = [];
    const ms = (Array.isArray(ev.milestones) ? ev.milestones : []).map((m, i) => Object.assign({ index: i }, m));
    // Stabilize indices by points order so claims match eventView ordering.
    ms.sort((a, b) => Number(a.points) - Number(b.points));
    const idx = ms.findIndex((m) => (cur.points || 0) >= Number(m.points) && !cur.claimedMilestones.includes(m.index));
    if (idx < 0) return { error: 'Você ainda não tem nenhum marco da barra para resgatar.' };
    const m = ms[idx];
    const spins = Math.max(0, Math.round(Number(m.spins) || 0));
    const coins = Math.max(0, Math.round(Number(m.coins) || 0));
    const shieldsReq = Math.max(0, Math.round(Number(m.shields) || 0));
    const cardsReq = Math.max(0, Math.round(Number(m.cards) || 0));
    const actualSpins = spins > 0 ? applyReward(user, 'spins', spins, cfg) : 0;
    const actualCoins = coins > 0 ? applyReward(user, 'coins', coins, cfg) : 0;
    const actualShields = shieldsReq > 0 ? applyReward(user, 'shield', shieldsReq, cfg) : 0;
    const drawnCards = cardsReq > 0 ? grantCards(user, cardsReq) : [];
    cur.claimedMilestones.push(m.index);
    cur.claimed = ms.every((x) => cur.claimedMilestones.includes(x.index));
    user.eventProgress[ev.id] = cur;
    user.stats.eventClaims += 1;
    ensureDailyStats(db, now).eventClaims += 1;
    const parts = [];
    if (actualSpins) parts.push('+' + fmtBR(actualSpins) + ' giros');
    if (actualCoins) parts.push('+' + fmtBR(actualCoins) + ' moedas');
    if (actualShields) parts.push('+' + actualShields + ' escudo(s)');
    if (drawnCards.length) parts.push(drawnCards.length + ' carta(s)');
    addFeed(db, {
      type: 'event', icon: m.emoji || '🎁', actorId: user.id, actorName: user.name,
      text: user.name + ' resgatou "' + (m.label || 'prêmio') + '" (' + parts.join(', ') + ') no evento "' + ev.name + '".'
    }, now);
    return {
      ok: true,
      reward: {
        type: 'bar', amount: actualSpins + actualCoins + actualShields + drawnCards.length,
        spins: actualSpins, coins: actualCoins, shields: actualShields, cards: drawnCards,
        milestone: { index: m.index, points: m.points, label: m.label || '', emoji: m.emoji || '🎁' },
        allClaimed: !!cur.claimed
      }
    };
  }
  if (ev.type !== 'progress') return { error: 'Este evento não pode ser resgatado manualmente.' };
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
  const cur = targetUser.eventProgress[ev.id] || { points: 0, claimed: false, claimedMilestones: [] };
  cur.points = Math.round((cur.points || 0) + value);
  cur.claimed = !!cur.claimed;
  if (!Array.isArray(cur.claimedMilestones)) cur.claimedMilestones = [];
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
  for (let i = 0; i < ITEMS_PER_VILLAGE; i++) user.villageBuilt.push(0);
  user.tigerActive = false;
  user.cards = {};
  user.pendingAction = null;
  user.lastLokiDate = null;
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
    today: dateKey(now),
    lokiWheel: LOKI_SEGMENTS.map((s, i) => ({ index: i, id: s.id, label: s.label, emoji: s.emoji, color: s.color })),
    cardsCatalog: CARDS.slice()
  };
}

module.exports = {
  ITEMS_PER_VILLAGE, BUILDS_PER_ITEM, BUILDS_PER_VILLAGE, VILLAGE_THEMES, AVATARS, CARDS, LOKI_SEGMENTS,
  SYMBOL_IDS, SYMBOL_DEFAULTS, FORCE_PRESETS,
  CONFIG_NUM_FIELDS, DEFAULT_BETS,
  dateKey, yesterdayKey, rid, clone, fmtBR, rewardLabel,
  defaultConfig, publicConfig, applyConfigPatch,
  emptyStats, newUser, normalizeUser, publicUser, villageInfo, spinCapForUser,
  ensureDailyStats, addFeed, notify, applySpinRegen, activeEvents, applyReward,
  rollSymbols, spin, buildItem, claimDaily, claimEvent, grantEventPoints,
  liveEventRanking, eventLeaderboard, eventView, activeEventsForUser, recentEventsForUser,
  normalizeEventFields, createEvent, settleEvent, processEvents, resetUserProgress,
  leaderboard, notificationsFor, buildState, effectiveDailyStreak,
  publicPendingAction, resolvePendingAction, cancelPendingAction,
  grantCards, spinLokiWheel, lokiWheelReadyAt, toggleTiger,
  defaultBarMilestones, defaultTournamentPrizeCoins, seedDefaultEvents, migrateDatabase
};
