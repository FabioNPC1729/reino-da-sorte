(() => {
'use strict';

const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'reino_token_v1';
const SOUND_KEY = 'reino_sound_v1';
const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐙', '🐵', '🐯', '🐰', '🦄', '🐲', '🐷', '🦉', '🐨', '🐺'];

const app = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  data: null,
  tab: 'game',
  authMode: 'login',
  spinning: false,
  building: false,
  claiming: null,
  claimingDaily: false,
  sse: null,
  sound: localStorage.getItem(SOUND_KEY) !== '0',
  lastSymbols: null,
  expanded: new Set(),
  selectedRank: 'global',
  dailyAutoShown: false,
  fetching: false,
  refetch: false,
  offlineToastShown: false,
  lastRefillFetch: 0,
  lastEventFetch: 0,
  authInfo: null,
  pendingModalId: null,
  lokiSpinning: false,
  choiceBusy: false
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtFull(n) { return Math.round(Number(n) || 0).toLocaleString('pt-BR'); }
function fmt(n) {
  n = Number(n) || 0;
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(1).replace('.0', '').replace('.', ',') + 'B';
  if (abs >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + 'M';
  if (abs >= 100000) return Math.round(n / 1000) + ' mil';
  return Math.round(n).toLocaleString('pt-BR');
}
function fmtClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60), s = total % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
function remaining(ms) {
  if (ms <= 0) return 'Encerrando...';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return d + 'd ' + h + 'h';
  if (h > 0) return h + 'h ' + m + 'min';
  if (m > 0) return m + 'min ' + sec + 's';
  return sec + 's';
}
function timeAgo(ts) {
  const diff = Date.now() - (Number(ts) || 0);
  if (diff < 45000) return 'agora';
  if (diff < 3600000) return 'há ' + Math.floor(diff / 60000) + ' min';
  if (diff < 86400000) return 'há ' + Math.floor(diff / 3600000) + ' h';
  if (diff < 7 * 86400000) return 'há ' + Math.floor(diff / 86400000) + ' d';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
function shortDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function rewardWord(type) { return type === 'coins' ? 'moedas' : (type === 'shield' ? 'escudo(s)' : 'giros'); }
function rewardIcon(type) { return type === 'coins' ? '🪙' : (type === 'shield' ? '🛡️' : '⚡'); }
function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
function isReducedMotion() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

async function api(path, opts) {
  const o = opts || {};
  const headers = {};
  let token = app.token;
  if (o.token !== undefined) token = o.token;
  if (o.auth !== false && token) headers.Authorization = 'Bearer ' + token;
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(path, { method: o.method || 'GET', headers, body: o.body !== undefined ? JSON.stringify(o.body) : undefined, cache: 'no-store' });
  } catch (err) {
    const e = new Error('Sem conexão com o servidor. Verifique sua internet.');
    e.network = true;
    throw e;
  }
  let data = null;
  try { data = await res.json(); } catch (err) {}
  if (!res.ok) {
    const e = new Error((data && data.error) || 'Não foi possível concluir a ação.');
    e.status = res.status;
    e.data = data;
    throw e;
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Sound & visual effects                                              */
/* ------------------------------------------------------------------ */

let audioCtx = null;
function beep(freq, dur, type, gain, delay) {
  if (!app.sound) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = audioCtx || new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime + (delay || 0);
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.08));
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + (dur || 0.08) + 0.03);
  } catch (err) {}
}
function sfxClick() { beep(520, 0.04, 'triangle', 0.035); }
function sfxSpin() { beep(196, 0.06, 'square', 0.025); beep(262, 0.06, 'square', 0.025, 0.08); beep(330, 0.07, 'square', 0.025, 0.16); }
function sfxStop(i) { beep(370 + i * 110, 0.07, 'triangle', 0.055); }
function sfxError() { beep(180, 0.14, 'sawtooth', 0.03); beep(130, 0.16, 'sawtooth', 0.03, 0.1); }
function sfxCoin() { beep(880, 0.06, 'sine', 0.05); beep(1320, 0.09, 'sine', 0.045, 0.055); }
function sfxWin(big) {
  const notes = big ? [523, 659, 784, 1047, 1319] : [523, 659, 784];
  notes.forEach((f, i) => beep(f, 0.14, 'triangle', 0.055, i * 0.075));
}
function sfxBroadcast() { beep(660, 0.1, 'sine', 0.045); beep(880, 0.12, 'sine', 0.045, 0.11); }

function confetti(count) {
  if (isReducedMotion()) return;
  const root = $('confettiRoot');
  const colors = ['#ffc94a', '#ff6b9d', '#6fd3ff', '#8b6bff', '#4cf08b', '#fff3cf', '#ff9f1c'];
  const n = count || 24;
  for (let i = 0; i < n; i++) {
    const el = document.createElement('span');
    el.className = 'confetti';
    el.style.left = (Math.random() * 100) + 'vw';
    el.style.background = colors[i % colors.length];
    el.style.width = (6 + Math.random() * 6) + 'px';
    el.style.height = (9 + Math.random() * 9) + 'px';
    el.style.borderRadius = Math.random() > 0.6 ? '50%' : '2px';
    el.style.setProperty('--dx', (Math.random() * 180 - 90) + 'px');
    el.style.setProperty('--rot', (300 + Math.random() * 720) + 'deg');
    el.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    el.style.animationDelay = (Math.random() * 0.25) + 's';
    root.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }
}

function toast(message, type, ms) {
  const root = $('toastRoot');
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ' ' + type : '');
  el.textContent = message;
  root.appendChild(el);
  while (root.children.length > 3) root.firstElementChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, ms || 3600);
}

function showBroadcast(msg) {
  const host = $('broadcastHost');
  const el = document.createElement('div');
  el.className = 'broadcast';
  el.setAttribute('role', 'alert');
  el.innerHTML =
    '<span class="bc-ico">' + esc(msg.icon || '📣') + '</span>' +
    '<div class="bc-body"><strong>' + esc(msg.title || 'Aviso do reino') + '</strong><p>' + esc(msg.text || '') + '</p></div>' +
    '<button type="button" class="bc-close" aria-label="Fechar aviso">✕</button>';
  host.appendChild(el);
  while (host.children.length > 3) host.firstElementChild.remove();
  let removed = false;
  const dismiss = () => {
    if (removed) return;
    removed = true;
    el.classList.add('out');
    setTimeout(() => el.remove(), 280);
  };
  el.querySelector('.bc-close').addEventListener('click', dismiss);
  setTimeout(dismiss, 14000);
  sfxBroadcast();
}

/* ------------------------------------------------------------------ */
/* Auth & session                                                      */
/* ------------------------------------------------------------------ */

function setAccent(color) {
  if (/^#[0-9a-fA-F]{6}$/.test(String(color || ''))) document.documentElement.style.setProperty('--accent', color);
}
function applyBrand(cfg) {
  if (!cfg) return;
  setAccent(cfg.accentColor);
  document.title = cfg.gameName;
  $('authGameName').textContent = cfg.gameName;
  $('authTagline').textContent = cfg.tagline || '';
  $('slotGameName').textContent = String(cfg.gameName || 'Reino da Sorte').toUpperCase();
  const maint = $('authMaint');
  if (cfg.maintenance) {
    maint.hidden = false;
    maint.textContent = '🛠️ ' + (cfg.maintenanceMessage || 'Servidor em manutenção.');
  } else {
    maint.hidden = true;
  }
}

async function loadPublicInfo() {
  try {
    const info = await api('/api/public/info', { auth: false });
    app.authInfo = info;
    applyBrand(info);
  } catch (err) {}
}

function showAuthError(message) {
  const el = $('authError');
  if (!message) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = message;
}
function setAuthMode(mode) {
  app.authMode = mode === 'register' ? 'register' : 'login';
  document.querySelectorAll('.auth-tab').forEach((b) => b.classList.toggle('active', b.dataset.authTab === app.authMode));
  $('authNameWrap').hidden = app.authMode !== 'register';
  $('authSubmit').textContent = app.authMode === 'register' ? 'Criar conta e jogar' : 'Entrar no reino';
  $('authPass').setAttribute('autocomplete', app.authMode === 'register' ? 'new-password' : 'current-password');
  $('authPass').placeholder = app.authMode === 'register' ? 'crie uma senha (mín. 6)' : 'sua senha';
  showAuthError('');
}
function showAuth(message) {
  stopSSE();
  $('gameView').hidden = true;
  $('authView').hidden = false;
  $('modalRoot').innerHTML = '';
  $('broadcastHost').innerHTML = '';
  document.body.style.overflow = '';
  setAuthMode(app.authMode);
  showAuthError(message || '');
  $('authSubmit').disabled = false;
  $('guestBtn').disabled = false;
  loadPublicInfo();
}
function setAuthBusy(busy, label) {
  $('authSubmit').disabled = busy;
  $('guestBtn').disabled = busy;
  $('authSubmit').textContent = busy ? (label || 'Aguarde...') : (app.authMode === 'register' ? 'Criar conta e jogar' : 'Entrar no reino');
}
function clearSession(message) {
  app.token = '';
  localStorage.removeItem(TOKEN_KEY);
  stopSSE();
  app.data = null;
  app.spinning = false;
  app.lastSymbols = null;
  app.dailyAutoShown = false;
  app.expanded = new Set();
  app.selectedRank = 'global';
  showAuth(message);
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  showAuthError('');
  const username = $('authUser').value.trim();
  const password = $('authPass').value;
  const name = $('authName').value.trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return showAuthError('O usuário deve ter de 3 a 20 caracteres, usando letras, números ou _.');
  if (password.length < 6) return showAuthError('A senha deve ter pelo menos 6 caracteres.');
  if (app.authMode === 'register' && name && (name.length < 2 || name.length > 24)) return showAuthError('O nome de exibição deve ter entre 2 e 24 caracteres.');
  setAuthBusy(true, app.authMode === 'register' ? 'Criando conta...' : 'Entrando...');
  try {
    const path = app.authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const body = app.authMode === 'register' ? { username, password, name: name || username } : { username, password };
    const data = await api(path, { method: 'POST', body, auth: false });
    app.token = data.token;
    localStorage.setItem(TOKEN_KEY, data.token);
    sfxCoin();
    await enterGame();
  } catch (err) {
    showAuthError(err.message || 'Não foi possível entrar.');
    setAuthBusy(false);
  }
}
async function handleGuest() {
  showAuthError('');
  setAuthBusy(true, 'Preparando o reino...');
  try {
    const data = await api('/api/auth/guest', { method: 'POST', body: {}, auth: false });
    app.token = data.token;
    localStorage.setItem(TOKEN_KEY, data.token);
    await enterGame();
  } catch (err) {
    showAuthError(err.message || 'Não foi possível entrar como convidado.');
    setAuthBusy(false);
  }
}

async function enterGame() {
  app.authMode = 'login';
  const ok = await fetchState({ initial: true });
  if (!ok) { setAuthBusy(false); return; }
  $('authView').hidden = true;
  $('gameView').hidden = false;
  connectSSE();
  setAuthBusy(false);
  if (app.data && app.data.user.dailyAvailable && !app.dailyAutoShown) {
    app.dailyAutoShown = true;
    setTimeout(() => { if (app.data && app.data.user.dailyAvailable) openDailyModal(); }, 650);
  }
}
async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (err) {}
  clearSession(null);
}

/* ------------------------------------------------------------------ */
/* Realtime & state sync                                               */
/* ------------------------------------------------------------------ */

function connectSSE() {
  stopSSE();
  if (!app.token) return;
  let es;
  try { es = new EventSource('/api/stream?token=' + encodeURIComponent(app.token)); } catch (err) { return; }
  app.sse = es;
  es.onopen = () => { app.offlineToastShown = false; };
  es.onerror = () => {
    if (!app.offlineToastShown && app.data) {
      app.offlineToastShown = true;
      toast('Conexão instável com o servidor. Tentando reconectar...', 'bad', 3200);
    }
  };
  es.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (err) { return; }
    handleSSE(msg);
  };
}
function stopSSE() {
  if (app.sse) { try { app.sse.close(); } catch (err) {} app.sse = null; }
}
function handleSSE(msg) {
  if (!msg || !msg.type) return;
  if (msg.type === 'hello' || msg.type === 'presence') {
    if (app.data) app.data.online = Number(msg.online) || 0;
    $('onlineCount').textContent = String(Number(msg.online) || 0);
    if (app.tab === 'rank') renderRanking();
    return;
  }
  if (msg.type === 'refresh') {
    fetchState({ silent: true });
    return;
  }
  if (msg.type === 'broadcast') {
    showBroadcast(msg);
    fetchState({ silent: true });
    return;
  }
  if (msg.type === 'notify') {
    fetchState({ silent: true });
    toast((msg.icon || '🔔') + ' ' + (msg.title || 'Aviso') + (msg.text ? ': ' + msg.text : ''), 'good', 5200);
    sfxCoin();
    return;
  }
  if (msg.type === 'feed') {
    if (app.data && msg.item && !app.data.feed.some((f) => f.id === msg.item.id)) {
      app.data.feed.unshift(msg.item);
      if (app.data.feed.length > 30) app.data.feed.length = 30;
      if (app.tab === 'inbox') renderInbox();
    }
    return;
  }
  if (msg.type === 'logout') {
    clearSession(msg.reason || 'Sua sessão foi encerrada.');
  }
}

async function fetchState(opts) {
  if (!app.token) return false;
  if (app.fetching) { app.refetch = true; return false; }
  app.fetching = true;
  try {
    const data = await api('/api/game/state');
    applyState(data);
    return true;
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      clearSession(err.status === 403 ? err.message : (opts && opts.initial ? '' : 'Sua sessão expirou. Entre novamente.'));
      return false;
    }
    if (err.network) {
      if (app.data) {
        if (!app.offlineToastShown) { app.offlineToastShown = true; toast(err.message, 'bad', 3200); }
        setTimeout(() => { if (app.token) fetchState({ silent: true }); }, 5000);
      } else if (opts && opts.initial) {
        showAuthError('Não foi possível conectar ao servidor. Tente novamente em instantes.');
      }
    } else if (app.data) {
      toast(err.message || 'Não foi possível atualizar os dados.', 'bad');
    }
    return false;
  } finally {
    app.fetching = false;
    if (app.refetch) { app.refetch = false; if (app.token) setTimeout(() => fetchState({ silent: true }), 60); }
  }
}

function applyState(data) {
  const firstLoad = !app.data;
  if (!data || !data.config || !data.user) return;
  applyBrand(data.config);
  app.data = data;
  if (app.selectedRank !== 'global') {
    const id = app.selectedRank.slice(6);
    if (!data.events.some((e) => e.id === id)) app.selectedRank = 'global';
  }
  renderAll();
  const pa = data.user.pendingAction;
  if (pa && app.pendingModalId !== pa.id && !app.spinning) {
    app.pendingModalId = pa.id;
    setTimeout(() => {
      if (app.data && app.data.user.pendingAction && app.data.user.pendingAction.id === pa.id) openPendingActionModal(app.data.user.pendingAction);
    }, 320);
  } else if (!pa) {
    app.pendingModalId = null;
  }
  if (firstLoad) { /* first render */ }
}

function handleActionError(err) {
  if (!err) return;
  if (err.status === 401 || err.status === 403) {
    clearSession(err.status === 403 ? err.message : 'Sua sessão expirou. Entre novamente.');
    return;
  }
  toast(err.message || 'Não foi possível concluir a ação.', 'bad');
  sfxError();
  if (app.data) fetchState({ silent: true });
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function renderAll() {
  if (!app.data) return;
  renderAnnouncement();
  renderHeader();
  renderHud();
  renderFeaturedEvents();
  renderSlotConfig();
  renderVillage();
  renderDailyCard();
  renderEventsTab();
  renderRanking();
  renderInbox();
  renderTabsBadges();
  renderMaintenance();
  updateSpinControls();
  updateTimers();
}

function renderAnnouncement() {
  const a = app.data.config.announcement;
  const bar = $('announceBar');
  if (a && a.active && a.text) {
    bar.hidden = false;
    const span = $('announceText');
    if (span.textContent !== a.text) span.textContent = a.text;
  } else {
    bar.hidden = true;
  }
}

function renderHeader() {
  const u = app.data.user;
  $('hdrAvatar').textContent = u.avatar;
  $('hdrName').textContent = u.name + (u.vip ? ' 👑' : '');
  $('hdrSub').textContent = 'Vila ' + u.village + ' · ' + fmt(u.stars) + ' ⭐' + (u.shields > 0 ? ' · ' + u.shields + ' 🛡️' : '');
  $('vipCrown').hidden = !u.vip;
  $('onlineCount').textContent = String(app.data.online || 0);
  $('soundBtn').textContent = app.sound ? '🔊' : '🔇';
  $('soundBtn').classList.toggle('off', !app.sound);
}

function renderHud() {
  const u = app.data.user;
  $('coinsVal').textContent = fmt(u.coins);
  const maxSpins = Number(u.maxSpins) || (app.data.config.spinCap || 50);
  $('spinsVal').textContent = fmt(u.spins) + '/' + fmt(maxSpins);
  const meter = $('spinMeter');
  if (meter) meter.style.width = Math.max(0, Math.min(100, Math.round((u.spins / Math.max(1, maxSpins)) * 100))) + '%';
  $('shieldsVal').textContent = String(u.shields);
  const tiger = $('tigerBtn');
  if (tiger) {
    tiger.classList.toggle('active', !!u.tigerActive);
    $('tigerLabel').textContent = u.tigerActive ? 'Tigre x' + (u.tigerMultiplier || 2) + ' ON' : 'Tigre x' + (u.tigerMultiplier || 2);
    $('tigerDot').hidden = !u.tigerActive;
  }
  const loki = $('lokiBtn');
  if (loki) {
    loki.classList.toggle('ready', !!u.lokiAvailable);
    $('lokiDot').hidden = !u.lokiAvailable;
  }
  const cardsEl = $('cardsLabel');
  if (cardsEl) {
    const counts = u.cards || {};
    const total = Object.keys(counts).reduce((s, k) => s + (Number(counts[k]) || 0), 0);
    cardsEl.textContent = 'Cartas ' + total;
  }
}

function renderFeaturedEvents() {
  const root = $('featuredEvents');
  const events = app.data.events || [];
  if (!events.length) { root.innerHTML = ''; return; }
  const bars = events.filter((ev) => ev.type === 'bar');
  const sides = events.filter((ev) => ev.type !== 'bar');
  let html = bars.map((ev) => {
    const ms = Array.isArray(ev.milestones) ? ev.milestones : [];
    const pct = Math.max(0, Math.min(100, Number(ev.progressPct) || 0));
    const claimable = ms.filter((m) => m.claimable).length;
    const next = ms.find((m) => !m.claimed) || null;
    const finallyReached = ms.length && ms.every((m) => m.claimed);
    const markers = ms.map((m) => {
      const pos = ev.goal > 0 ? Math.min(100, Math.round((m.points / ev.goal) * 100)) : 0;
      const cls = m.claimed ? ' claimed' : (m.claimable ? ' claimable' : (m.reached ? ' reached' : ''));
      return '<span class="bar-ms' + cls + '" style="left:' + pos + '%" title="' + esc((m.label || m.emoji) + ' · ' + m.points + ' pts') + '">' + esc(m.emoji || '🎁') + '</span>';
    }).join('');
    return '<div class="bar-event" style="--evc:' + esc(ev.color) + '">' +
      '<div class="bar-event-head">' +
        '<span class="bar-event-ico">' + esc(ev.emoji) + '</span>' +
        '<div class="bar-event-title"><strong>' + esc(ev.name) + '</strong><small>' + esc(next ? 'Próximo: ' + (next.label || 'prêmio') + ' (' + fmt(next.points) + ' pts)' : (finallyReached ? 'Todos os prêmios resgatados!' : 'Barra completa!')) + '</small></div>' +
        '<span class="bar-event-pts">' + fmt(ev.myPoints) + '/' + fmt(ev.goal) + '</span>' +
      '</div>' +
      '<div class="bar-event-track">' +
        '<div class="bar-event-fill" style="width:' + pct + '%"></div>' + markers +
      '</div>' +
      '<div class="bar-event-foot">' +
        '<span class="bar-event-mult">🎪 Símbolo do evento: 1/2 = 1/2 pts · x3 = 10 pts × aposta</span>' +
        (claimable > 0
          ? '<button type="button" class="bar-claim-btn" data-claim-event="' + esc(ev.id) + '">🎁 Resgatar' + (claimable > 1 ? ' (' + claimable + ')' : '') + '</button>'
          : (ev.endsAt ? '<span class="bar-event-time" data-countdown="' + Number(ev.endsAt) + '">' + esc(remaining(ev.endsAt - Date.now())) + '</span>' : '')) +
      '</div>' +
    '</div>';
  }).join('');
  if (sides.length) {
    html += '<div class="side-events">' + sides.map((ev) => {
      const sub = ev.type === 'tournament'
        ? 'Torneio · ' + fmt(ev.myPoints) + ' pts' + (ev.myRank ? ' · #' + ev.myRank : '')
        : fmt(ev.myPoints) + ' / ' + fmt(ev.goal) + ' pts' + (ev.myClaimed ? ' · resgatado' : '');
      const pill = ev.eligible ? 'Resgatar' : (ev.type === 'tournament' ? 'Pódio' : 'Ver');
      return '<button type="button" class="mini-event" style="--evc:' + esc(ev.color) + '" data-goto-events="' + esc(ev.id) + '">' +
        '<span class="me-ico">' + esc(ev.emoji) + '</span>' +
        '<span class="me-body"><span class="me-name">' + esc(ev.name) + '</span><span class="me-sub">' + esc(sub) + '</span></span>' +
        '<span class="me-pill' + (ev.eligible ? ' go' : '') + '">' + pill + '</span></button>';
    }).join('') + '</div>';
  }
  root.innerHTML = html;
}

function renderSlotConfig() {
  const cfg = app.data.config;
  $('slotGameName').textContent = String(cfg.gameName || 'Reino da Sorte').toUpperCase();
  const chips = [];
  cfg.symbols.forEach((s) => {
    if (!s.enabled) return;
    if (s.id === 'coin') chips.push('🪙 x3 = ' + fmtFull(s.payout) + 'x');
    else if (s.id === 'bag') chips.push('💰 x3 = ' + fmtFull(s.payout) + 'x');
    else if (s.id === 'hammer') chips.push('🔨 Ataque');
    else if (s.id === 'pig') chips.push('🐷 Invasão');
    else if (s.id === 'shield') chips.push('🛡️ +1 escudo');
    else if (s.id === 'spins') chips.push('⚡ +' + fmtFull(s.payout) + ' giros');
    else if (s.id === 'event') chips.push('🎪 Evento');
  });
  const pair = cfg.symbols.find((s) => s.id === 'coin');
  if (pair && pair.enabled && pair.pairPayout > 0) chips.push('🪙🪙 = ' + fmtFull(pair.pairPayout) + 'x');
  $('slotPaytable').innerHTML = chips.filter(Boolean).map((c) => '<span class="pay-chip">' + esc(c) + '</span>').join('');
  if (!app.spinning) {
    if (!app.lastSymbols || app.lastSymbols.some((id) => !cfg.symbols.some((s) => s.id === id))) app.lastSymbols = ['coin', 'hammer', 'pig'];
    setReels(app.lastSymbols);
  }
}

function setReels(ids) {
  if (!app.data) return;
  const byId = {};
  app.data.config.symbols.forEach((s) => { byId[s.id] = s; });
  document.querySelectorAll('#reels .reel').forEach((reel, i) => {
    const sym = byId[ids[i]] || app.data.config.symbols[i % app.data.config.symbols.length];
    reel.querySelector('.reel-cell').textContent = sym ? sym.emoji : '❔';
  });
}

function renderVillage() {
  const v = app.data.village, u = app.data.user, cfg = app.data.config;
  const nextItem = v.nextItemIndex >= 0 ? v.items[v.nextItemIndex] : null;
  const canBuild = !!nextItem && u.coins >= v.nextItemCost && !app.spinning && !cfg.maintenance;
  const itemsHtml = v.items.map((it, i) => {
    const prog = Number(it.progress) || 0;
    const isNext = i === v.nextItemIndex && !it.built;
    const cls = 'v-item' + (it.built ? ' built' : '') + (isNext ? ' next' : '') + (prog > 0 && !it.built ? ' building' : '');
    const pips = Array.from({ length: 6 }, (_, k) => '<i class="' + (k < prog ? 'on' : '') + '"></i>').join('');
    const dis = it.built || !isNext || !canBuild ? ' disabled' : '';
    return '<button type="button" class="' + cls + '" data-vitem="' + i + '"' + dis + '>' +
      '<span class="vi-emoji">' + esc(it.emoji) + '</span><span class="vi-name">' + esc(it.name) + '</span>' +
      '<span class="vi-stars" aria-label="' + prog + ' de 6 estrelas">' + pips + '</span>' +
      (it.built ? '<span class="vi-done">⭐ 6/6</span>' : '') + '</button>';
  }).join('');
  let costLabel, btnLabel;
  if (nextItem) {
    const prog = Number(nextItem.progress) || 0;
    costLabel = '🪙 ' + fmtFull(v.nextItemCost) + ' · ⭐ ' + (prog + 1) + '/6';
    btnLabel = u.coins >= v.nextItemCost ? '🔨 Construir' : 'Sem moedas';
  } else {
    costLabel = '✨ Vila completa';
    btnLabel = 'Completa';
  }
  const villageStars = Number(v.builtSteps) || 0;
  const goalStars = Number(v.starsGoal) || 30;
  $('villageCard').innerHTML =
    '<div class="village-head">' +
      '<div><span class="village-kicker">Sua vila · ' + v.builtCount + '/' + v.totalItems + ' objetos · ⭐ ' + villageStars + '/' + goalStars + ' estrelas</span>' +
      '<h3><span>Vila ' + v.number + '</span> · ' + esc(v.name) + '</h3></div>' +
      '<div class="stars-chip">⭐ ' + fmt(u.stars) + '</div>' +
    '</div>' +
    '<div class="village-stars-bar"><i style="width:' + Math.min(100, Math.round((villageStars / Math.max(1, goalStars)) * 100)) + '%"></i></div>' +
    '<div class="village-items">' + itemsHtml + '</div>' +
    '<div class="village-foot">' +
      '<div class="v-cost"><small>Próxima construção (aperte 6x por objeto)</small><strong>' + (nextItem ? esc(nextItem.emoji) + ' ' + esc(nextItem.name) : 'Tudo construído!') + '</strong><span>' + costLabel + '</span></div>' +
      '<button type="button" class="build-btn" id="buildBtn"' + (canBuild ? '' : ' disabled') + '>' + btnLabel + '</button>' +
    '</div>';
  const bb = $('buildBtn');
  if (bb) bb.addEventListener('click', buildItem);
  $('villageCard').querySelectorAll('.v-item.next').forEach((el) => el.addEventListener('click', buildItem));
}

function renderDailyCard() {
  const u = app.data.user, cfg = app.data.config;
  const card = $('dailyCard');
  if (!u.dailyAvailable) { card.hidden = true; return; }
  card.hidden = false;
  const extra = u.dailyShieldReward ? ' + ' + u.dailyShieldReward + ' 🛡️' : '';
  $('dailySub').textContent = '+' + fmt(cfg.dailyBonusCoins) + ' moedas + ' + fmt(cfg.dailyBonusSpins) + ' giros' + extra + ' · dia ' + u.dailyNextStreak + ' da sequência';
}

function updateSpinControls() {
  if (!app.data) return;
  const cfg = app.data.config, u = app.data.user;
  const closed = !cfg.registrationOpen;
  const bet = cfg.bets[u.betIndex] || cfg.bets[0] || 1;
  $('betVal').textContent = 'x' + fmt(bet);
  $('slotBetTag').textContent = 'APOSTA x' + fmt(bet);
  const btn = $('spinBtn');
  const busy = app.spinning;
  const noSpins = u.spins < 1;
  const maint = !!cfg.maintenance;
  btn.disabled = busy || noSpins || maint;
  btn.classList.toggle('spinning', busy);
  btn.querySelector('.spin-main').textContent = busy ? 'GIRANDO...' : (maint ? 'MANUTENÇÃO' : (noSpins ? 'SEM GIROS' : 'GIRAR'));
  const sub = $('spinSub');
  if (busy) sub.textContent = 'Boa sorte!';
  else if (maint) sub.textContent = 'Voltamos em instantes';
  else if (noSpins) sub.textContent = (cfg.spinRegenSeconds > 0 && u.nextRefillAt) ? 'Aguardando recarga' : 'Resgate bônus ou eventos';
  else sub.textContent = 'Aposta x' + fmt(bet) + ' · 1 giro';
  $('betDown').disabled = busy || maint || u.betIndex <= 0;
  $('betUp').disabled = busy || maint || u.betIndex >= cfg.bets.length - 1;
  $('betBox').disabled = busy || maint;
  void closed;
}

function eventCardHTML(ev, ended) {
  const expanded = app.expanded.has(ev.id) || ended;
  const typeLabel = ev.type === 'bar' ? 'Barra de prêmios' : (ev.type === 'progress' ? 'Meta em pontos' : 'Torneio');
  const badge = ended ? '<span class="ev-badge ended">Encerrado</span>' : '<span class="ev-badge live">● Ao vivo</span>';
  let timer;
  if (ended) timer = '<div class="ev-timer"><b>Fim</b>' + (ev.endedAt ? shortDate(ev.endedAt) : '—') + '</div>';
  else if (ev.endsAt) timer = '<div class="ev-timer"><b data-countdown="' + Number(ev.endsAt) + '">' + esc(remaining(ev.endsAt - Date.now())) + '</b>restam</div>';
  else timer = '<div class="ev-timer"><b>∞</b>sem prazo</div>';

  let body = '';
  let actions = '';
  if (ev.type === 'bar') {
    const ms = Array.isArray(ev.milestones) ? ev.milestones : [];
    const pct = Math.max(0, Math.min(100, Number(ev.progressPct) || 0));
    const claimable = ms.filter((m) => m.claimable).length;
    const rows = ms.map((m) => {
      const cls = m.claimed ? 'claimed' : (m.claimable ? 'claimable' : (m.reached ? 'reached' : 'locked'));
      const parts = [];
      if (m.spins) parts.push('+' + fmtFull(m.spins) + ' giros');
      if (m.coins) parts.push('+' + fmtFull(m.coins) + ' moedas');
      if (m.shields) parts.push('+' + m.shields + ' escudo(s)');
      if (m.cards) parts.push(m.cards + ' carta(s)');
      return '<div class="ms-row ' + cls + '"><span class="ms-ico">' + esc(m.emoji || '🎁') + '</span><span class="ms-pts">' + fmt(m.points) + ' pts</span><span class="ms-label">' + esc(m.label || parts.join(', ')) + '</span><span class="ms-state">' + (m.claimed ? '✅' : (m.claimable ? '🎁' : (m.reached ? '✓' : '🔒'))) + '</span></div>';
    }).join('');
    body =
      '<div class="ev-progress">' +
        '<div class="ev-progress-row"><span>Seus pontos</span><span><b>' + fmt(ev.myPoints) + '</b> / ' + fmt(ev.goal) + ' pts</span></div>' +
        '<div class="ev-bar"><div class="ev-bar-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="ev-reward-line">🎪 O símbolo do evento dá 1 pt (1 símbolo), 2 pts (2) ou <b>10 pts × aposta</b> (3 iguais)!</div>' +
        '<div class="ms-list">' + rows + '</div>' +
      '</div>';
    if (!ended) {
      if (claimable > 0) actions = '<div class="ev-actions"><button type="button" class="ev-btn-claim ready" data-claim="' + esc(ev.id) + '">🎁 Resgatar ' + claimable + ' prêmio(s)</button></div>';
      else if (ev.myClaimed) actions = '<div class="ev-actions"><button type="button" class="ev-btn-claim" disabled>✅ Todos os prêmios resgatados</button></div>';
      else {
        const next = ms.find((m) => !m.claimed);
        actions = '<div class="ev-actions"><button type="button" class="ev-btn-claim" disabled>' + (next ? 'Faltam ' + fmt(Math.max(0, next.points - ev.myPoints)) + ' pts para "' + esc(next.label || 'próximo prêmio') + '"' : 'Aguardando...') + '</button></div>';
      }
    }
  } else if (ev.type === 'progress') {
    const pct = Math.max(0, Math.min(100, Number(ev.progressPct) || 0));
    body =
      '<div class="ev-progress">' +
        '<div class="ev-progress-row"><span>Seus pontos</span><span><b>' + fmt(ev.myPoints) + '</b> / ' + fmt(ev.goal) + '</span></div>' +
        '<div class="ev-bar"><div class="ev-bar-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="ev-reward-line">🎁 Prêmio: <b>+' + fmtFull(ev.rewardAmount) + ' ' + rewardWord(ev.rewardType) + '</b> ao atingir a meta' +
          (ev.myClaimed ? ' · <b>✅ Resgatado</b>' : '') + '</div>' +
      '</div>';
    if (!ended) {
      if (ev.eligible) actions = '<div class="ev-actions"><button type="button" class="ev-btn-claim ready" data-claim="' + esc(ev.id) + '">🎁 Resgatar prêmio</button><button type="button" class="ev-toggle" data-ev-toggle="' + esc(ev.id) + '">' + (app.expanded.has(ev.id) ? 'Ocultar ranking' : 'Ver ranking') + '</button></div>';
      else if (ev.myClaimed) actions = '<div class="ev-actions"><button type="button" class="ev-btn-claim" disabled>✅ Prêmio resgatado</button>' + (ev.leaderboard.length ? '<button type="button" class="ev-toggle" data-ev-toggle="' + esc(ev.id) + '">' + (app.expanded.has(ev.id) ? 'Ocultar' : 'Ranking') + '</button>' : '') + '</div>';
      else actions = '<div class="ev-actions"><button type="button" class="ev-btn-claim" disabled>Faltam ' + fmt(Math.max(0, ev.goal - ev.myPoints)) + ' pts</button>' + (ev.leaderboard.length ? '<button type="button" class="ev-toggle" data-ev-toggle="' + esc(ev.id) + '">' + (app.expanded.has(ev.id) ? 'Ocultar' : 'Ranking') + '</button>' : '') + '</div>';
    } else if (ev.myClaimed) {
      actions = '<div class="ev-reward-line" style="margin-top:8px">✅ Você resgatou o prêmio deste evento.</div>';
    }
  } else {
    const prizes = Array.isArray(ev.prizes) ? ev.prizes : [];
    const prizeCoins = Array.isArray(ev.prizeCoins) ? ev.prizeCoins : [];
    const medals = ['🥇', '🥈', '🥉', '4º', '5º'];
    const podium = prizes.map((amt, i) => {
      const parts = [];
      if (amt > 0) parts.push(fmtFull(amt) + ' ' + rewardWord(ev.prizeType));
      if (Number(prizeCoins[i]) > 0) parts.push(fmtFull(prizeCoins[i]) + ' moedas');
      return parts.length ? '<span>' + medals[i] + ' ' + parts.join(' + ') + '</span>' : '';
    }).filter(Boolean).join('<span style="opacity:.4">·</span>');
    const mine = ev.myReward && (ev.myReward.amount > 0 || ev.myReward.coins > 0);
    body =
      '<div class="ev-progress">' +
        '<div class="ev-progress-row"><span>Seus pontos</span><span><b>' + fmt(ev.myPoints) + ' pts</b>' + (ev.myRank ? ' · #' + ev.myRank : '') + '</span></div>' +
        '<div class="ev-reward-line">🏆 Pódio: ' + podium + '</div>' +
        (ended && mine ? '<div class="result-hint" style="margin-top:8px">🎉 Você terminou em #' + ev.myRank + ' e ganhou <b>' +
          [ev.myReward.amount > 0 ? '+' + fmtFull(ev.myReward.amount) + ' ' + rewardWord(ev.myReward.type) : '', ev.myReward.coins > 0 ? '+' + fmtFull(ev.myReward.coins) + ' moedas' : ''].filter(Boolean).join(' + ') + '</b>!</div>' : '') +
      '</div>';
    if (ev.leaderboard.length) actions = '<div class="ev-actions"><button type="button" class="ev-toggle" data-ev-toggle="' + esc(ev.id) + '">' + (expanded ? 'Ocultar ranking' : '🏆 Ver ranking completo') + '</button></div>';
  }

  let leader = '';
  if (expanded && ev.leaderboard && ev.leaderboard.length) {
    const rows = ev.leaderboard.slice(0, ended ? 10 : 10).map((r) => {
      const medal = r.rank === 1 ? '🥇' : (r.rank === 2 ? '🥈' : (r.rank === 3 ? '🥉' : '#' + r.rank));
      const isMe = r.userId === app.data.user.id;
      let prize = '';
      if (ended && (r.reward > 0 || r.rewardCoins > 0)) {
        const bits = [];
        if (r.reward > 0) bits.push('+' + fmtFull(r.reward) + ' ' + rewardWord(r.rewardType || ev.prizeType));
        if (r.rewardCoins > 0) bits.push('+' + fmtFull(r.rewardCoins) + ' moedas');
        prize = '<span class="lb-prize">' + bits.join(' + ') + '</span>';
      } else if (!ended && ev.type === 'tournament' && r.rank <= 3) {
        const pAmt = Number(prizes[r.rank - 1]) || 0;
        const pCoins = Number((ev.prizeCoins || [])[r.rank - 1]) || 0;
        const bits = [];
        if (pAmt > 0) bits.push('+' + fmtFull(pAmt) + ' ' + rewardWord(ev.prizeType));
        if (pCoins > 0) bits.push('+' + fmtFull(pCoins) + ' moedas');
        if (bits.length) prize = '<span class="lb-prize">' + bits.join(' + ') + '</span>';
      }
      return '<div class="lb-row' + (isMe ? ' me' : '') + '"><span class="lb-rank">' + medal + '</span><span class="lb-avatar">' + esc(r.avatar || '🙂') + '</span><span class="lb-name">' + esc(r.name) + (isMe ? ' (você)' : '') + '</span>' + prize + '<span class="lb-pts">' + fmtFull(r.points) + ' pts</span></div>';
    }).join('');
    leader =
      '<div class="ev-leader">' +
        '<div class="ev-leader-title"><span>' + (ended ? 'Classificação final' : 'Ranking do evento') + '</span><span>' + ev.participants + ' participante(s)</span></div>' +
        rows +
      '</div>';
  }

  return '<article class="ev-card' + (ended ? ' ended' : '') + '" style="--evc:' + esc(ev.color) + '">' +
    '<div class="ev-top">' +
      '<div class="ev-emoji">' + esc(ev.emoji) + '</div>' +
      '<div class="ev-heading"><div class="ev-badges">' + badge + '<span class="ev-badge">' + typeLabel + '</span></div><h3>' + esc(ev.name) + '</h3>' + (ev.description ? '<p class="ev-desc">' + esc(ev.description) + '</p>' : '') + '</div>' +
      timer +
    '</div>' + body + actions + leader + '</article>';
}

function renderEventsTab() {
  const data = app.data;
  const events = data.events || [], recent = data.recentEvents || [];
  const payoutNote = 'Cada giro rende pontos conforme a sua aposta. Eventos e premiações são controlados pelo servidor ao vivo.';
  let html = '<div class="section-head"><div><span class="section-kicker">Ao vivo no servidor</span><h2>Eventos & <span>torneios</span></h2><p>' + payoutNote + '</p></div></div>';
  const active = events.map((ev) => eventCardHTML(ev, false)).join('');
  const ended = recent.map((ev) => eventCardHTML(ev, true)).join('');
  if (!active && !ended) {
    html += '<div class="empty-state"><span class="emoji">🎉</span><strong>Nenhum evento no momento</strong><p>O administrador ainda não lançou eventos. Continue girando e construa sua vila enquanto isso!</p></div>';
  } else {
    if (active) html += '<div class="events-stack">' + active + '</div>';
    else html += '<div class="empty-state"><span class="emoji">⏳</span><strong>Nenhum evento ativo agora</strong><p>Fique de olho: novos eventos podem começar a qualquer momento.</p></div>';
    if (ended) html += '<div class="section-head" style="padding-top:16px"><div><span class="section-kicker">Últimos resultados</span><h2>Eventos <span>encerrados</span></h2></div></div><div class="events-stack">' + ended + '</div>';
  }
  $('eventsList').innerHTML = html;
}

function rankRowHTML(r, pos, mode) {
  const medal = pos === 1 ? '🥇' : (pos === 2 ? '🥈' : (pos === 3 ? '🥉' : '#' + pos));
  const isMe = r.userId === app.data.user.id;
  let right;
  let sub;
  if (mode === 'global') {
    right = '<b>⭐ ' + fmt(r.stars) + '</b><span>🪙 ' + fmt(r.coins) + '</span>';
    sub = 'Vila ' + r.village + (r.isBot ? ' · morador do reino' : '');
  } else {
    const ev = r.__ev;
    const prizes = Array.isArray(ev.prizes) ? ev.prizes : [];
    const extra = prizes[pos - 1] > 0 ? '<span class="lb-prize" style="font-size:9.5px">+' + fmtFull(prizes[pos - 1]) + ' ' + rewardWord(ev.prizeType) + '</span>' : '';
    right = '<b>' + fmtFull(r.points) + ' pts</b>' + extra;
    sub = pos <= 3 ? 'No pódio!' : 'Participante';
  }
  return '<div class="rank-row' + (isMe ? ' me' : '') + (pos <= 3 ? ' top' + pos : '') + '">' +
    '<span class="rank-pos">' + medal + '</span>' +
    '<span class="rank-av">' + esc(r.avatar || '🙂') + '</span>' +
    '<span class="rank-info"><strong>' + esc(r.name) + (isMe ? ' (você)' : '') + '</strong><small>' + sub + '</small></span>' +
    '<span class="rank-stats">' + right + '</span></div>';
}

function renderRanking() {
  const data = app.data, u = data.user;
  const tourneys = (data.events || []).filter((e) => e.type === 'tournament');
  const selectedExists = app.selectedRank === 'global' || tourneys.some((e) => 'event:' + e.id === app.selectedRank);
  if (!selectedExists) app.selectedRank = 'global';
  const seg = '<button type="button" class="seg-btn' + (app.selectedRank === 'global' ? ' active' : '') + '" data-rank="global">🌍 Geral</button>' +
    tourneys.map((ev) => '<button type="button" class="seg-btn' + (app.selectedRank === 'event:' + ev.id ? ' active' : '') + '" data-rank="event:' + esc(ev.id) + '">' + esc(ev.emoji) + ' ' + esc(ev.name.length > 16 ? ev.name.slice(0, 15) + '…' : ev.name) + '</button>').join('');
  let body = '';
  if (app.selectedRank === 'global') {
    const rows = (data.leaderboard || []).map((r, i) => rankRowHTML(r, i + 1, 'global')).join('');
    body = '<div class="rank-card">' +
      '<div class="rank-meta"><span>🏆 <b>' + fmt(data.leaderboardTotal || data.leaderboard.length) + '</b> jogadores no reino</span><span>🟢 <b>' + (data.online || 0) + '</b> online agora</span></div>' +
      (rows ? '<div class="rank-list">' + rows + '</div>' : '<div class="empty-state"><span class="emoji">🏆</span><strong>Ranking vazio</strong><p>Seja o primeiro a brilhar no reino!</p></div>') +
      (data.myRank ? '<div class="my-rank-note">Sua posição: <b>#' + data.myRank + '</b> de ' + fmt(data.leaderboardTotal || data.leaderboard.length) + ' · ⭐ ' + fmt(u.stars) + ' estrelas · Vila ' + u.village + '</div>' : '') +
      '</div>';
  } else {
    const ev = tourneys.find((e) => 'event:' + e.id === app.selectedRank);
    if (!ev) { app.selectedRank = 'global'; return renderRanking(); }
    const rows = (ev.leaderboard || []).map((r, i) => rankRowHTML(Object.assign({ __ev: ev }, r), i + 1, 'event')).join('');
    const prizes = Array.isArray(ev.prizes) ? ev.prizes : [];
    const medals = ['🥇', '🥈', '🥉'];
    const podium = prizes.map((amt, i) => amt > 0 ? medals[i] + ' ' + fmtFull(amt) + ' ' + rewardWord(ev.prizeType) : '').filter(Boolean).join(' · ');
    body = '<div class="rank-card">' +
      '<div class="rank-meta"><span>' + esc(ev.emoji) + ' <b>' + esc(ev.name) + '</b></span><span>⏳ <b data-countdown="' + (ev.endsAt ? Number(ev.endsAt) : '') + '">' + (ev.endsAt ? esc(remaining(ev.endsAt - Date.now())) : '∞') + '</b></span></div>' +
      (podium ? '<div class="ev-reward-line" style="margin:0 0 9px">🏆 Pódio: ' + podium + '</div>' : '') +
      (rows ? '<div class="rank-list">' + rows + '</div>' : '<div class="empty-state"><span class="emoji">🏁</span><strong>Ninguém pontuou ainda</strong><p>Gire para marcar os primeiros pontos deste torneio!</p></div>') +
      '<div class="my-rank-note">' + (ev.myRank ? 'Você está em <b>#' + ev.myRank + '</b> com <b>' + fmtFull(ev.myPoints) + ' pts</b>.' : 'Você ainda não pontuou neste torneio. Cada giro vale pontos!') + '</div>' +
      '</div>';
  }
  $('rankContent').innerHTML =
    '<div class="section-head"><div><span class="section-kicker">Hall da fama</span><h2>Ranking do <span>reino</span></h2><p>Suba de vila, conquiste estrelas e entre no pódio dos torneios.</p></div></div>' +
    '<div class="seg-control">' + seg + '</div>' + body;
}

function renderInbox() {
  const data = app.data;
  const notifs = data.notifications || [];
  const feed = data.feed || [];
  const notifHtml = notifs.length
    ? '<div class="notif-list">' + notifs.map((n) =>
        '<div class="notif' + (n.read ? '' : ' unread') + '"><span class="notif-ico">' + esc(n.icon || '🔔') + '</span>' +
        '<div class="notif-body"><strong>' + esc(n.title || 'Aviso') + '</strong><p>' + esc(n.text || '') + '</p><span class="notif-time">' + esc(timeAgo(n.ts)) + '</span></div></div>'
      ).join('') + '</div>'
    : '<div class="empty-state"><span class="emoji">📭</span><strong>Nenhum aviso ainda</strong><p>Ataques, roubos, presentes e mensagens do administrador aparecem aqui.</p></div>';
  const feedHtml = feed.length
    ? feed.map((f) => '<div class="feed-row"><span class="fi">' + esc(f.icon || '✨') + '</span><span class="ft">' + esc(f.text || '') + '</span><span class="ftime">' + esc(timeAgo(f.ts)) + '</span></div>').join('')
    : '<div class="empty-state"><span class="emoji">🌙</span><strong>O reino está tranquilo</strong><p>As movimentações dos jogadores aparecerão aqui em tempo real.</p></div>';
  $('inboxContent').innerHTML =
    '<div class="section-head"><div><span class="section-kicker">Central de avisos</span><h2>Seus avisos & <span>ao vivo</span></h2><p>Fique por dentro do que acontece no reino em tempo real.</p></div></div>' +
    '<div class="inbox-card"><h3>📬 Para você <span>' + (notifs.length ? notifs.length + ' aviso(s)' : 'tudo limpo') + '</span></h3>' + notifHtml + '</div>' +
    '<div class="inbox-card"><h3>📡 Ao vivo no reino <span>tempo real</span></h3>' + feedHtml + '</div>';
}

function renderTabsBadges() {
  const data = app.data;
  const unread = Number(data.unread) || 0;
  const badge = $('inboxBadge');
  badge.hidden = unread <= 0;
  badge.textContent = unread > 9 ? '9+' : String(unread);
  const eligible = (data.events || []).some((ev) => ev.eligible);
  $('eventsDot').hidden = !eligible;
}

function renderMaintenance() {
  const cfg = app.data.config;
  $('maintenanceOverlay').hidden = !cfg.maintenance;
  $('maintMsg').textContent = cfg.maintenanceMessage || 'Estamos fazendo melhorias mágicas. Voltamos em instantes!';
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

function switchTab(tab) {
  if (!['game', 'events', 'rank', 'inbox'].includes(tab)) return;
  app.tab = tab;
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $('content').scrollTop = 0;
  sfxClick();
  if (app.data) {
    if (tab === 'events') { app.expanded = new Set(); renderEventsTab(); }
    if (tab === 'rank') renderRanking();
    if (tab === 'inbox') { markInboxRead(); renderInbox(); }
    fetchState({ silent: true });
  }
}

function markInboxRead() {
  if (!app.data || !app.data.unread) return;
  app.data.unread = 0;
  (app.data.notifications || []).forEach((n) => { n.read = true; });
  renderTabsBadges();
  api('/api/notifications/read', { method: 'POST', body: {} }).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Timers                                                              */
/* ------------------------------------------------------------------ */

function updateTimers() {
  if (!app.data) return;
  const now = Date.now();
  document.querySelectorAll('[data-countdown]').forEach((el) => {
    const endsAt = Number(el.dataset.countdown);
    if (!endsAt) return;
    const txt = remaining(endsAt - now);
    if (el.textContent !== txt) el.textContent = txt;
    if (endsAt - now <= 0 && now - app.lastEventFetch > 8000) {
      app.lastEventFetch = now;
      fetchState({ silent: true });
    }
  });
  const cfg = app.data.config, u = app.data.user;
  const hint = $('refillHint');
  const maxSpins = Number(u.maxSpins) || cfg.spinCap || 50;
  if (cfg.spinRegenSeconds > 0 && u.spins < maxSpins && u.nextRefillAt) {
    const left = u.nextRefillAt - now;
    if (left > 0) {
      hint.textContent = '+1 em ' + fmtClock(left);
      if (now - app.lastRefillFetch > 2500 && left <= 300) { app.lastRefillFetch = now; }
    } else {
      hint.textContent = 'Recarregando...';
      if (now - app.lastRefillFetch > 1800) {
        app.lastRefillFetch = now;
        fetchState({ silent: true });
      }
    }
  } else if (hint.textContent) {
    hint.textContent = '';
  }
}

/* ------------------------------------------------------------------ */
/* Modal system                                                        */
/* ------------------------------------------------------------------ */

function openModal(html, opts) {
  const o = opts || {};
  const root = $('modalRoot');
  root.innerHTML = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card ' + (o.className || '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
}
function closeModal() {
  const root = $('modalRoot');
  if (root) root.innerHTML = '';
}
function modalIsOpen() { return !!$('modalRoot').firstElementChild; }

/* ------------------------------------------------------------------ */
/* Spin                                                                */
/* ------------------------------------------------------------------ */

function clearReelFx() {
  document.querySelectorAll('#reels .reel').forEach((r) => r.classList.remove('win', 'settling', 'spinning'));
  const m = $('slotMachine');
  if (m) m.classList.remove('win-glow', 'shake');
}

async function doSpin() {
  if (app.spinning || !app.data) return;
  const cfg = app.data.config, u = app.data.user;
  if (cfg.maintenance) { renderMaintenance(); return; }
  if (u.spins < 1) {
    toast(cfg.spinRegenSeconds > 0 ? 'Sem giros! Aguarde a recarga ou resgate um bônus.' : 'Sem giros! Resgate bônus diário ou prêmios de eventos.', 'bad');
    sfxError();
    return;
  }
  closeModal();
  app.spinning = true;
  clearReelFx();
  updateSpinControls();
  $('resultBanner').innerHTML = '🎲 Os rolos estão girando...';
  sfxSpin();
  const reelEls = Array.from(document.querySelectorAll('#reels .reel'));
  reelEls.forEach((r) => { r.classList.add('spinning'); r.classList.remove('settling', 'win'); });
  const spinPool = cfg.symbols.filter((s) => s.enabled);
  const pool = spinPool.length ? spinPool : cfg.symbols;
  const intervals = reelEls.map((reel) => setInterval(() => {
    const sym = pool[Math.floor(Math.random() * pool.length)];
    reel.querySelector('.reel-cell').textContent = sym.emoji;
  }, 70));

  const stopReel = (i, symbolId, delay) => new Promise((resolve) => {
    setTimeout(() => {
      clearInterval(intervals[i]);
      const reel = reelEls[i];
      const sym = cfg.symbols.find((s) => s.id === symbolId) || cfg.symbols[0];
      reel.classList.remove('spinning');
      reel.querySelector('.reel-cell').textContent = sym ? sym.emoji : '❔';
      reel.classList.remove('settling');
      void reel.offsetWidth;
      reel.classList.add('settling');
      sfxStop(i);
      resolve();
    }, delay);
  });

  let res = null, error = null;
  try {
    res = await api('/api/game/spin', { method: 'POST', body: { bet: cfg.bets[u.betIndex] } });
  } catch (err) {
    error = err;
  }

  if (error) {
    const fallback = app.lastSymbols || ['coin', 'hammer', 'pig'];
    await Promise.all(reelEls.map((_, i) => stopReel(i, fallback[i] || (cfg.symbols[i % cfg.symbols.length] || {}).id, 380 + i * 80)));
    app.spinning = false;
    clearIntervalSafe(intervals);
    updateSpinControls();
    const shown = error.message || 'Não foi possível girar.';
    $('resultBanner').textContent = '⚠️ ' + shown;
    if (error.status === 401 || error.status === 403) { clearSession(error.status === 403 ? error.message : 'Sua sessão expirou. Entre novamente.'); return; }
    if (error.status === 503 || (error.data && error.data.maintenance)) { toast(shown, 'bad'); fetchState({ silent: true }); return; }
    if (error.data && error.data.pendingAction) { toast(shown, 'info', 2200); openPendingActionModal(error.data.pendingAction); return; }
    toast(shown, 'bad');
    sfxError();
    if (app.data) fetchState({ silent: true });
    return;
  }

  const outcome = res.outcome;
  app.lastSymbols = outcome.symbols.slice();
  await Promise.all(outcome.symbols.map((id, i) => stopReel(i, id, 430 + i * 230)));
  await wait(240);
  clearIntervalSafe(intervals);
  app.spinning = false;
  if (app.data && res.state) applyState(res.state);

  const counts = {};
  outcome.symbols.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
  const reelElsNow = Array.from(document.querySelectorAll('#reels .reel'));
  reelElsNow.forEach((r, i) => {
    const id = outcome.symbols[i];
    const win = counts[id] >= 3 || (id === 'coin' && counts.coin >= 2);
    r.classList.toggle('win', !!win);
  });
  const machine = $('slotMachine');
  const isBig = ['coins', 'bag', 'attack', 'raid', 'spins', 'event'].includes(outcome.type) && (outcome.payout + outcome.steal > 0 || outcome.spinsGain > 0 || outcome.pendingAction || outcome.type === 'event');
  if (outcome.type !== 'none') {
    machine.classList.remove('shake');
    void machine.offsetWidth;
    machine.classList.add('shake');
  }
  if (isBig) {
    machine.classList.add('win-glow');
    setTimeout(() => machine.classList.remove('win-glow'), 1800);
    sfxWin(outcome.type === 'coins' || outcome.type === 'bag');
    confetti(outcome.type === 'bag' || outcome.type === 'coins' || outcome.type === 'event' ? 30 : 16);
  } else if (outcome.type === 'shield') {
    sfxCoin();
  } else {
    sfxError();
  }
  $('resultBanner').textContent = outcome.icon + ' ' + outcome.message;
  clearIntervalSafe(intervals);
  updateSpinControls();
  if (outcome.pendingAction) openPendingActionModal(outcome.pendingAction);
  else showResultModal(outcome);
}

function clearIntervalSafe(list) {
  try { (list || []).forEach((t) => clearInterval(t)); } catch (err) {}
}

function showResultModal(outcome) {
  if (!app.data) return;
  const data = app.data, u = data.user, cfg = data.config;
  const byId = {};
  cfg.symbols.forEach((s) => { byId[s.id] = s; });
  const counts = {};
  outcome.symbols.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
  const symsHtml = outcome.symbols.map((id) => {
    const sym = byId[id] || { emoji: '❔' };
    const match = counts[id] >= 3 || (id === 'coin' && counts.coin >= 2);
    return '<span class="' + (match ? 'match' : '') + '">' + esc(sym.emoji) + '</span>';
  }).join('');
  const chips = [];
  if (outcome.payout > 0) chips.push('<span class="reward-chip">🪙 +' + fmtFull(outcome.payout) + ' moedas</span>');
  if (outcome.steal > 0) chips.push('<span class="reward-chip">💰 +' + fmtFull(outcome.steal) + ' saque</span>');
  if (outcome.spinsGain > 0) chips.push('<span class="reward-chip spin">⚡ +' + fmtFull(outcome.spinsGain) + ' giros</span>');
  if (outcome.shieldsGain > 0) chips.push('<span class="reward-chip shield">🛡️ +' + outcome.shieldsGain + ' escudo</span>');
  if (outcome.blocked) chips.push('<span class="reward-chip shield">🛡️ escudo bloqueou</span>');
  if (outcome.destroyedItem) chips.push('<span class="reward-chip">💥 ' + esc(outcome.destroyedItem.emoji) + ' ' + esc(outcome.destroyedItem.name) + ' caiu</span>');
  if (outcome.eventPoints > 0) chips.push('<span class="reward-chip event">🎪 +' + fmtFull(outcome.eventPoints) + ' pts de evento</span>');
  if (outcome.guaranteedTriple) chips.push('<span class="reward-chip event">🎯 Trinca garantida do evento!</span>');
  const targetHtml = outcome.target
    ? '<div class="result-target"><span class="rt-av">' + esc(outcome.target.avatar || '🙂') + '</span><span>Alvo: <b>' + esc(outcome.target.name) + '</b> · Vila ' + outcome.target.village + '</span></div>'
    : '';
  const eligible = (data.events || []).filter((ev) => ev.eligible);
  const hint = eligible.length
    ? '<div class="result-hint">🎁 Você tem ' + eligible.length + ' prêmio(s) de evento para resgatar na barra ou aba <b>Eventos</b>!</div>'
    : '';
  const isBig = outcome.type !== 'none' && (outcome.payout + outcome.steal > 0 || outcome.spinsGain > 0 || outcome.shieldsGain > 0 || outcome.type === 'event');
  const canAgain = u.spins > 0 && !cfg.maintenance;
  const html =
    '<div class="result-emoji">' + esc(outcome.icon) + '</div>' +
    '<h2 class="result-title">' + esc(outcome.title) + '</h2>' +
    '<div class="result-symbols">' + symsHtml + '</div>' +
    '<p class="result-msg">' + esc(outcome.message) + '</p>' +
    (chips.length ? '<div class="reward-chips">' + chips.join('') + '</div>' : '') +
    targetHtml + hint +
    '<div class="modal-actions">' +
      (canAgain ? '<button type="button" class="btn btn-primary" id="resultAgain">🎰 Girar de novo</button>' : '') +
      '<button type="button" class="btn btn-secondary" data-close>Continuar</button>' +
    '</div>';
  openModal(html, { className: 'result-card ' + (isBig ? 'big' : 'lose') });
  const again = $('resultAgain');
  if (again) again.addEventListener('click', () => { closeModal(); setTimeout(doSpin, 80); });
}

/* ------------------------------------------------------------------ */
/* Bet                                                                 */
/* ------------------------------------------------------------------ */

function openBetModal() {
  if (!app.data || app.spinning) return;
  const cfg = app.data.config, u = app.data.user;
  const opts = cfg.bets.map((bet, i) => '<button type="button" class="bet-opt' + (i === u.betIndex ? ' active' : '') + '" data-bet-index="' + i + '">x' + fmt(bet) + '</button>').join('');
  openModal(
    '<div class="modal-head"><div><h2>Escolher aposta</h2><p>A aposta multiplica os prêmios. Cada giro sempre custa 1 giro.</p></div><button type="button" class="modal-close" data-close aria-label="Fechar">✕</button></div>' +
    '<div class="bet-grid">' + opts + '</div>' +
    '<p class="bet-note">Quanto maior a aposta, maiores os prêmios e os saques em ataques e roubos — mas o custo por giro continua sendo 1 ⚡.</p>'
  );
  $('modalRoot').querySelectorAll('.bet-opt').forEach((b) => b.addEventListener('click', () => chooseBet(Number(b.dataset.betIndex))));
}
async function chooseBet(index) {
  if (!app.data || app.spinning) return;
  const cfg = app.data.config;
  if (!Number.isInteger(index) || index < 0 || index >= cfg.bets.length || index === app.data.user.betIndex) { closeModal(); return; }
  closeModal();
  try {
    const data = await api('/api/game/bet', { method: 'POST', body: { index } });
    sfxClick();
    applyState(data);
  } catch (err) { handleActionError(err); }
}

/* ------------------------------------------------------------------ */
/* Daily bonus                                                         */
/* ------------------------------------------------------------------ */

function openDailyModal() {
  if (!app.data) return;
  const u = app.data.user, cfg = app.data.config;
  if (!u.dailyAvailable) { renderDailyCard(); return; }
  const extraShield = u.dailyShieldReward > 0 ? '<div class="reward-line"><span class="rl-ico">🛡️</span><span>Bônus de 7 dias</span><b>+' + u.dailyShieldReward + ' escudo</b></div>' : '';
  const dots = Array.from({ length: 7 }, (_, i) => '<span class="dot' + (i < ((u.dailyNextStreak - 1) % 7) + 1 ? ' on' : '') + '"></span>').join('');
  openModal(
    '<div class="reward-hero"><span class="rh-emoji">🎁</span><h2>Bônus diário</h2><p>Dia ' + u.dailyNextStreak + ' da sua sequência. Volte todos os dias para ganhar mais!</p></div>' +
    '<div class="reward-list">' +
      '<div class="reward-line"><span class="rl-ico">🪙</span><span>Moedas</span><b>+' + fmtFull(cfg.dailyBonusCoins) + '</b></div>' +
      '<div class="reward-line"><span class="rl-ico">⚡</span><span>Giros</span><b>+' + fmtFull(cfg.dailyBonusSpins) + '</b></div>' +
      extraShield +
    '</div>' +
    '<div class="daily-streak" title="Sequência de 7 dias">' + dots + '</div>' +
    '<div class="modal-actions"><button type="button" class="btn btn-secondary" data-close>Agora não</button><button type="button" class="btn btn-primary" id="claimDailyBtn">🎁 Resgatar bônus</button></div>'
  );
  const btn = $('claimDailyBtn');
  if (btn) btn.addEventListener('click', claimDaily);
}

async function claimDaily() {
  if (app.claimingDaily) return;
  app.claimingDaily = true;
  const btn = $('claimDailyBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Resgatando...'; }
  try {
    const data = await api('/api/game/daily', { method: 'POST', body: {} });
    closeModal();
    applyState(data.state);
    sfxWin(true);
    confetti(28);
    showDailyRewardModal(data.rewards, data.streak);
  } catch (err) {
    closeModal();
    handleActionError(err);
  } finally {
    app.claimingDaily = false;
  }
}

function showDailyRewardModal(rewards, streak) {
  const lines = [];
  if (rewards.coins) lines.push('<div class="reward-line"><span class="rl-ico">🪙</span><span>Moedas</span><b>+' + fmtFull(rewards.coins) + '</b></div>');
  if (rewards.spins) lines.push('<div class="reward-line"><span class="rl-ico">⚡</span><span>Giros</span><b>+' + fmtFull(rewards.spins) + '</b></div>');
  if (rewards.shield) lines.push('<div class="reward-line"><span class="rl-ico">🛡️</span><span>Escudo de sequência</span><b>+' + rewards.shield + '</b></div>');
  openModal(
    '<div class="reward-hero"><span class="rh-emoji">🎉</span><h2>Bônus resgatado!</h2><p>Sequência de ' + streak + ' dia(s). Volte amanhã para continuar a corrente!</p></div>' +
    '<div class="reward-list">' + lines.join('') + '</div>' +
    '<div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Continuar jogando</button></div>'
  );
}

/* ------------------------------------------------------------------ */
/* Build                                                               */
/* ------------------------------------------------------------------ */

async function buildItem() {
  if (!app.data || app.spinning || app.building) return;
  const cfg = app.data.config;
  if (cfg.maintenance) { renderMaintenance(); return; }
  app.building = true;
  try {
    const data = await api('/api/game/build', { method: 'POST', body: {} });
    app.building = false;
    applyState(data.state);
    if (data.completed) {
      sfxWin(true);
      confetti(36);
      showVillageCompleteModal(data.completed);
    } else if (data.itemCompleted) {
      sfxWin(true);
      confetti(22);
      toast('⭐ ' + data.item.emoji + ' ' + data.item.name + ' concluído! 6/6 estrelas.', 'good', 3000);
    } else {
      sfxCoin();
      confetti(8);
      toast('⭐ +1 estrela em ' + data.item.emoji + ' ' + data.item.name + ' (' + (data.progress || 0) + '/6) · −' + fmtFull(data.cost) + ' moedas', 'good', 2600);
    }
  } catch (err) {
    app.building = false;
    handleActionError(err);
  }
}

function showVillageCompleteModal(c) {
  openModal(
    '<div class="reward-hero"><span class="rh-emoji">🏆</span><h2>Vila ' + c.village + ' completa!</h2><p>' + esc(c.name) + ' agora brilha no reino. Você avançou para a <b>Vila ' + c.nextVillage + '</b>!</p></div>' +
    '<div class="reward-list">' +
      '<div class="reward-line"><span class="rl-ico">⭐</span><span>Estrelas de conquista</span><b>+' + fmtFull(c.stars) + '</b></div>' +
      '<div class="reward-line"><span class="rl-ico">🪙</span><span>Bônus de conclusão</span><b>+' + fmtFull(c.coins) + '</b></div>' +
    '</div>' +
    '<div class="modal-actions"><button type="button" class="btn btn-primary" data-close>🏡 Ver nova vila</button></div>',
    { className: 'result-card big' }
  );
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

async function claimEvent(id) {
  if (!app.data || app.claiming === id) return;
  const ev = (app.data.events || []).find((e) => e.id === id);
  if (!ev) return;
  app.claiming = id;
  const sel = '[data-claim="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]';
  const btn = document.querySelector(sel) || document.querySelector('[data-claim-event="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Resgatando...'; }
  try {
    const data = await api('/api/events/' + encodeURIComponent(id) + '/claim', { method: 'POST', body: {} });
    applyState(data.state);
    sfxWin(true);
    confetti(28);
    showEventRewardModal(data.reward, ev.name);
  } catch (err) {
    handleActionError(err);
  } finally {
    app.claiming = null;
  }
}
function showEventRewardModal(reward, eventName) {
  if (reward && reward.type === 'bar') {
    const lines = [];
    if (reward.spins) lines.push('<div class="reward-line"><span class="rl-ico">⚡</span><span>Giros</span><b>+' + fmtFull(reward.spins) + '</b></div>');
    if (reward.coins) lines.push('<div class="reward-line"><span class="rl-ico">🪙</span><span>Moedas</span><b>+' + fmtFull(reward.coins) + '</b></div>');
    if (reward.shields) lines.push('<div class="reward-line"><span class="rl-ico">🛡️</span><span>Escudo(s)</span><b>+' + reward.shields + '</b></div>');
    const cards = Array.isArray(reward.cards) ? reward.cards : [];
    const cardsHtml = cards.length
      ? '<div class="draw-cards">' + cards.map((c) => '<div class="draw-card rarity-' + esc(c.rarity) + '"><span>' + esc(c.emoji) + '</span><strong>' + esc(c.name) + '</strong><small>' + esc(c.rarity) + '</small></div>').join('') + '</div>'
      : '';
    openModal(
      '<div class="reward-hero"><span class="rh-emoji">' + esc((reward.milestone && reward.milestone.emoji) || '🎁') + '</span><h2>' + (reward.allClaimed ? 'Barra completa!' : 'Prêmio da barra!') + '</h2><p>' + esc(eventName || '') + ' · ' + esc((reward.milestone && reward.milestone.label) || '') + '</p></div>' +
      '<div class="reward-list">' + lines.join('') + '</div>' + cardsHtml +
      '<div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Continuar</button></div>',
      { className: 'result-card big' }
    );
    return;
  }
  const icon = rewardIcon(reward.type);
  openModal(
    '<div class="reward-hero"><span class="rh-emoji">🎁</span><h2>Prêmio resgatado!</h2><p>Você completou o evento <b>' + esc(eventName || '') + '</b>.</p></div>' +
    '<div class="reward-list"><div class="reward-line"><span class="rl-ico">' + icon + '</span><span>' + (reward.type === 'coins' ? 'Moedas' : (reward.type === 'shield' ? 'Escudo(s)' : 'Giros')) + '</span><b>+' + fmtFull(reward.amount) + '</b></div></div>' +
    '<div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Continuar</button></div>',
    { className: 'result-card big' }
  );
}

/* ------------------------------------------------------------------ */
/* Profile                                                             */
/* ------------------------------------------------------------------ */

function openProfileModal() {
  if (!app.data) return;
  const u = app.data.user;
  const s = u.stats || {};
  const avatarOpts = AVATARS.map((a) => '<button type="button" class="avatar-opt' + (a === u.avatar ? ' active' : '') + '" data-avatar="' + a + '">' + a + '</button>').join('');
  const stats = [
    ['🎰', fmtFull(s.spins || 0), 'Giros'], ['🪙', fmt(s.coinsWon || 0), 'Moedas ganhas'],
    ['💎', fmt(s.biggestWin || 0), 'Maior prêmio'], ['🔨', fmtFull(s.attacks || 0), 'Ataques'],
    ['🐷', fmtFull(s.raids || 0), 'Roubos'], ['🏆', fmtFull(s.villageCompletions || 0), 'Vilas completas']
  ].map((x) => '<div class="stat-box"><strong>' + x[1] + '</strong><small>' + x[2] + '</small></div>').join('');
  openModal(
    '<div class="modal-head"><div><h2>Meu perfil</h2><p>@' + esc(u.username) + (u.isGuest ? ' · conta de convidado' : '') + (u.vip ? ' · 👑 VIP' : '') + '</p></div><button type="button" class="modal-close" data-close aria-label="Fechar">✕</button></div>' +
    '<div class="profile-top"><div class="profile-av" id="profileAv">' + esc(u.avatar) + '</div><div class="profile-id"><strong>' + esc(u.name) + '</strong><span>Vila ' + u.village + ' · ' + fmt(u.stars) + ' ⭐ · ' + u.shields + ' 🛡️</span></div></div>' +
    '<label class="form-label" for="profileName">Nome de exibição</label>' +
    '<div class="field"><span class="field-ico">🏷️</span><input id="profileName" type="text" maxlength="24" value="' + esc(u.name) + '" placeholder="Seu nome"></div>' +
    '<label class="form-label">Avatar</label>' +
    '<div class="avatar-grid" id="avatarGrid">' + avatarOpts + '</div>' +
    (u.isGuest ? '<div class="howto" style="margin-top:8px">🎮 Você está jogando como <b>convidado</b>. Seu progresso fica salvo neste aparelho enquanto a sessão durar. Para jogar em outro celular, crie uma conta com usuário e senha.</div>' : '') +
    '<label class="form-label">Suas estatísticas</label>' +
    '<div class="stat-grid">' + stats + '</div>' +
    '<details class="howto"><summary>📖 Como jogar</summary><ul>' +
      '<li><b>Gire a roleta:</b> cada giro custa 1 ⚡ e rende conforme a aposta.</li>' +
      '<li><b>💰 Moedas:</b> três iguais dão o prêmio cheio; duas moedas dão um prêmio menor.</li>' +
      '<li><b>🔨 Ataque / 🐷 Roubo:</b> três iguais atacam ou roubam outro jogador. Escudos bloqueiam.</li>' +
      '<li><b>🛡️ Escudo:</b> três escudos dão +1 proteção contra ataques e roubos.</li>' +
      '<li><b>⚡ Energia:</b> três símbolos de energia dão giros extras. 🎁 Cofre dá o jackpot.</li>' +
      '<li><b>🏡 Construa</b> os 5 itens da vila para ganhar estrelas, bônus e subir de vila.</li>' +
      '<li><b>🎉 Eventos:</b> acumule pontos e resgate prêmios. Torneios pagam o pódio no encerramento.</li>' +
    '</ul></details>' +
    '<div class="profile-actions"><button type="button" class="btn btn-gold" id="profileSave" style="margin-top:0;flex:1 1 100%">💾 Salvar alterações</button><button type="button" class="btn btn-ghost" id="logoutBtn">🚪 Sair da conta</button><button type="button" class="btn btn-ghost" data-close>Fechar</button></div>'
  );
  let chosenAvatar = u.avatar;
  $('avatarGrid').querySelectorAll('.avatar-opt').forEach((b) => b.addEventListener('click', () => {
    chosenAvatar = b.dataset.avatar;
    $('avatarGrid').querySelectorAll('.avatar-opt').forEach((x) => x.classList.toggle('active', x === b));
    $('profileAv').textContent = chosenAvatar;
    sfxClick();
  }));
  $('logoutBtn').addEventListener('click', () => {
    closeModal();
    logout();
  });
  $('profileSave').addEventListener('click', async () => {
    const name = $('profileName').value.trim();
    if (name.length < 2 || name.length > 24) { toast('O nome deve ter entre 2 e 24 caracteres.', 'bad'); return; }
    const btn = $('profileSave');
    btn.disabled = true; btn.textContent = 'Salvando...';
    try {
      const data = await api('/api/me', { method: 'PATCH', body: { name, avatar: chosenAvatar } });
      applyState(data);
      closeModal();
      sfxCoin();
      toast('✅ Perfil atualizado!', 'good');
    } catch (err) {
      btn.disabled = false; btn.textContent = '💾 Salvar alterações';
      if (!handleActionError(err)) toast(err.message || 'Não foi possível salvar.', 'bad');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Ataque / Invasão interativos                                        */
/* ------------------------------------------------------------------ */

function openPendingActionModal(pa) {
  if (!pa || !app.data) return;
  if (app.pendingModalId === pa.id && document.querySelector('[data-pending-id="' + pa.id + '"]')) return;
  app.pendingModalId = pa.id;
  const isAttack = pa.kind === 'attack';
  const options = (pa.options || []).map((o) => {
    if (isAttack) {
      return '<button type="button" class="atk-building" data-choice="' + o.index + '" title="' + esc(o.name) + '">' +
        '<span class="ab-emoji">' + esc(o.emoji) + '</span><strong>' + esc(o.name) + '</strong><small>🪙 ?</small></button>';
    }
    return '<button type="button" class="raid-hole" data-choice="' + o.index + '">' +
      '<span class="rh-hole">🕳️</span><strong>' + esc(o.name) + '</strong><small>🐷 cavar aqui</small></button>';
  }).join('');
  const tigerNote = isAttack && pa.tigerActive ? '<div class="action-note tiger">🐯 Tigre ativo: recompensa x' + (Number(pa.tigerMultiplier) || 2) + '</div>' : '';
  const html =
    '<div class="action-scene ' + (isAttack ? 'attack' : 'raid') + '" data-pending-id="' + esc(pa.id) + '">' +
      '<div class="action-sky"><span class="as-cloud c1">☁️</span><span class="as-cloud c2">☁️</span></div>' +
      '<div class="action-head"><span class="ah-ico">' + (isAttack ? '🔨' : '🐷') + '</span>' +
        '<h2>' + (isAttack ? 'Ataque ao reino de ' : 'Invasão à vila de ') + esc(pa.target.name) + ' ' + esc(pa.target.avatar || '') + '</h2>' +
        '<p>' + (isAttack ? 'Escolha uma das 5 construções para atingir com o raio. Quanto melhor a escolha, mais moedas!' : 'Escolha uma das 3 covas para cavar e achar moedas escondidas!') + '</p>' +
        '<span class="ah-meta">Vila ' + esc(pa.target.village) + ' · ' + esc(pa.target.themeName || '') + ' · aposta x' + fmt(pa.bet) + '</span>' +
        tigerNote +
      '</div>' +
      '<div class="action-village ' + (isAttack ? 'attack-grid' : 'raid-grid') + '">' + options + '</div>' +
      '<div class="action-foot"><button type="button" class="btn btn-secondary btn-sm" id="pendingCancelBtn">🏳️ Desistir da ação</button></div>' +
    '</div>';
  openModal(html, { className: 'action-card' });
  const root = $('modalRoot');
  root.querySelectorAll('[data-choice]').forEach((b) => b.addEventListener('click', () => choosePendingAction(pa, Number(b.dataset.choice), b)));
  const cancel = $('pendingCancelBtn');
  if (cancel) cancel.addEventListener('click', cancelPendingActionUI);
}

async function choosePendingAction(pa, choice, btn) {
  if (app.choiceBusy) return;
  app.choiceBusy = true;
  const isAttack = pa.kind === 'attack';
  document.querySelectorAll('[data-choice]').forEach((b) => { b.disabled = true; });
  if (btn) btn.classList.add(isAttack ? 'struck' : 'digging');
  if (btn) {
    const fx = document.createElement('span');
    fx.className = isAttack ? 'strike-fx' : 'dig-fx';
    fx.textContent = isAttack ? '⚡' : '💥';
    btn.appendChild(fx);
  }
  sfxClick();
  try {
    const res = await api('/api/game/action', { method: 'POST', body: { kind: pa.kind, actionId: pa.id, choice: choice } });
    await wait(1200);
    app.choiceBusy = false;
    app.pendingModalId = null;
    if (res.state) applyState(res.state);
    sfxWin(true);
    confetti(isAttack ? 30 : 22);
    showPendingResultModal(res.result);
  } catch (err) {
    await wait(350);
    app.choiceBusy = false;
    app.pendingModalId = null;
    closeModal();
    if (err.data && err.data.state) applyState(err.data.state);
    handleActionError(err);
    if (app.data) fetchState({ silent: true });
  }
}

async function cancelPendingActionUI() {
  if (app.choiceBusy) return;
  try {
    const res = await api('/api/game/pending/cancel', { method: 'POST', body: {} });
    app.pendingModalId = null;
    closeModal();
    if (res.state) applyState(res.state);
    toast('Você desistiu da ação pendente.', 'info', 2200);
  } catch (err) { handleActionError(err); }
}

function showPendingResultModal(r) {
  const isAttack = r.kind === 'attack';
  const chips = ['<span class="reward-chip">🪙 +' + fmtFull(r.reward) + ' moedas</span>'];
  if (r.tigerApplied) chips.push('<span class="reward-chip tiger">🐯 Tigre x' + r.tigerMultiplier + '</span>');
  if (r.blockedByShield) chips.push('<span class="reward-chip shield">🛡️ Escudo absorveu metade</span>');
  const targetLine = r.target ? '<div class="result-target"><span class="rt-av">' + esc(r.target.avatar || '🙂') + '</span><span>Alvo: <b>' + esc(r.target.name) + '</b></span></div>' : '';
  const canAgain = app.data && app.data.user.spins > 0 && !app.data.config.maintenance;
  openModal(
    '<div class="result-emoji">' + (isAttack ? '⚡' : '💎') + '</div>' +
    '<h2 class="result-title">' + (isAttack ? 'Ataque certeiro!' : 'Tesouro encontrado!') + '</h2>' +
    '<p class="result-msg">' + (isAttack ? 'Você atingiu ' : 'Você cavou ') + '<b>' + esc(r.option.emoji + ' ' + r.option.name) + '</b>' +
      (isAttack ? ' na vila de ' : ' e achou moedas na vila de ') + '<b>' + esc(r.target ? r.target.name : '') + '</b>!</p>' +
    targetLine +
    '<div class="reward-chips">' + chips.join('') + '</div>' +
    '<div class="modal-actions">' +
      (canAgain ? '<button type="button" class="btn btn-primary" id="resultAgain">🎰 Girar de novo</button>' : '') +
      '<button type="button" class="btn btn-secondary" data-close>Continuar</button>' +
    '</div>',
    { className: 'result-card big' }
  );
  const again = $('resultAgain');
  if (again) again.addEventListener('click', () => { closeModal(); setTimeout(doSpin, 80); });
}

/* ------------------------------------------------------------------ */
/* A Roda de Loki                                                      */
/* ------------------------------------------------------------------ */

function openLokiModal() {
  if (!app.data) return;
  const u = app.data.user;
  const segs = app.data.lokiWheel || [];
  if (!segs.length) { toast('A Roda de Loki ainda não está disponível.', 'info'); return; }
  const n = segs.length;
  const step = 360 / n;
  const grad = segs.map((s, i) => s.color + ' ' + (i * step) + 'deg ' + ((i + 1) * step) + 'deg').join(', ');
  const labels = segs.map((s, i) => {
    const ang = i * step + step / 2;
    return '<span class="loki-seg" style="transform: rotate(' + ang + 'deg)"><span class="loki-seg-inner" style="transform: rotate(' + (-ang) + 'deg)"><b>' + esc(s.emoji) + '</b><small>' + esc(s.label) + '</small></span></span>';
  }).join('');
  app.lokiRotation = 0;
  const ready = !!u.lokiAvailable;
  const info = ready ? 'Você tem 1 giro grátis disponível!' : 'Próxima rodada em ' + esc(remaining(u.lokiReadyAt - Date.now()));
  openModal(
    '<div class="loki-modal">' +
      '<div class="loki-head"><span class="lh-ico">🎡</span><div><h2>A Roda de Loki</h2><p>Gire a roda mágica do Loki e leve um prêmio especial!</p></div><button type="button" class="modal-close" data-close aria-label="Fechar">✕</button></div>' +
      '<div class="loki-stage">' +
        '<div class="loki-pointer">🔺</div>' +
        '<div class="loki-wheel" id="lokiWheel" style="background:conic-gradient(' + grad + ')">' + labels + '</div>' +
        '<div class="loki-hub">🎭</div>' +
      '</div>' +
      '<div class="loki-info" id="lokiInfo">' + info + '</div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-primary" id="lokiSpinBtn"' + (ready ? '' : ' disabled') + '>' + (ready ? '🎡 Girar a Roda de Loki' : '⏳ Aguarde a recarga') + '</button><button type="button" class="btn btn-secondary" data-close>Fechar</button></div>' +
    '</div>',
    { className: 'loki-card' }
  );
  const btn = $('lokiSpinBtn');
  if (btn) btn.addEventListener('click', spinLokiWheelUI);
}

async function spinLokiWheelUI() {
  if (!app.data || app.lokiSpinning) return;
  const u = app.data.user;
  if (!u.lokiAvailable) { toast('A Roda de Loki ainda está carregando.', 'bad'); return; }
  app.lokiSpinning = true;
  const btn = $('lokiSpinBtn');
  if (btn) { btn.disabled = true; btn.textContent = '🎡 Girando...'; }
  sfxSpin();
  try {
    const data = await api('/api/game/loki', { method: 'POST', body: {} });
    const wheel = $('lokiWheel');
    const segs = app.data.lokiWheel || [];
    const step = 360 / Math.max(1, segs.length);
    const idx = Number(data.index) || 0;
    const target = 360 * 6 + (360 - (idx * step + step / 2));
    if (wheel) {
      wheel.style.transition = 'transform 3.8s cubic-bezier(.12,.74,.12,1)';
      wheel.style.transform = 'rotate(' + target + 'deg)';
    }
    await wait(3950);
    app.lokiSpinning = false;
    if (data.state) applyState(data.state);
    sfxWin(true);
    confetti(34);
    const prize = data.prize || {};
    const cards = Array.isArray(prize.cards) ? prize.cards : [];
    const cardsHtml = cards.length
      ? '<div class="draw-cards">' + cards.map((c) => '<div class="draw-card rarity-' + esc(c.rarity) + '"><span>' + esc(c.emoji) + '</span><strong>' + esc(c.name) + '</strong><small>' + esc(c.rarity) + '</small></div>').join('') + '</div>'
      : '';
    openModal(
      '<div class="reward-hero"><span class="rh-emoji">' + esc(prize.emoji || '🎁') + '</span><h2>A Roda de Loki parou em...</h2><p><b>' + esc(prize.label || prize.description || 'Prêmio!') + '</b></p></div>' +
      '<div class="reward-list"><div class="reward-line"><span class="rl-ico">' + esc(prize.emoji || '🎁') + '</span><span>Prêmio</span><b>' + esc(prize.description || prize.label || '') + '</b></div></div>' +
      cardsHtml +
      '<div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Continuar</button></div>',
      { className: 'result-card big' }
    );
  } catch (err) {
    app.lokiSpinning = false;
    if (err.data && err.data.state) applyState(err.data.state);
    handleActionError(err);
    if (app.data) fetchState({ silent: true });
  }
}

/* ------------------------------------------------------------------ */
/* Pet Tigre e cartas                                                  */
/* ------------------------------------------------------------------ */

async function toggleTigerPet() {
  if (!app.data) return;
  const want = !app.data.user.tigerActive;
  try {
    const data = await api('/api/game/pet/tiger', { method: 'POST', body: { active: want } });
    applyState(data.state);
    sfxCoin();
    toast(want ? '🐯 Tigre ativado! As moedas do Ataque valem x' + (app.data.user.tigerMultiplier || 2) + '.' : '🐯 Tigre desativado.', want ? 'good' : 'info', 2600);
  } catch (err) { handleActionError(err); }
}

function openCardsModal() {
  if (!app.data) return;
  const u = app.data.user;
  const catalog = app.data.cardsCatalog || [];
  const counts = u.cards || {};
  let total = 0;
  const ownedUnique = catalog.filter((c) => (counts[c.id] || 0) > 0).length;
  const html = catalog.map((c) => {
    const qty = Number(counts[c.id]) || 0;
    total += qty;
    return '<div class="card-item rarity-' + esc(c.rarity) + (qty > 0 ? ' owned' : ' locked') + '">' +
      '<span class="ci-emoji">' + esc(c.emoji) + '</span><strong>' + esc(c.name) + '</strong><small>' + esc(c.rarity) + (qty > 0 ? ' · x' + qty : ' · não encontrada') + '</small></div>';
  }).join('');
  openModal(
    '<div class="modal-head"><div><h2>🃏 Álbum de cartas</h2><p>' + ownedUnique + '/' + catalog.length + ' cartas diferentes · ' + total + ' carta(s) no total. Ganhe cartas nos baús da barra de eventos e na Roda de Loki!</p></div><button type="button" class="modal-close" data-close aria-label="Fechar">✕</button></div>' +
    '<div class="cards-grid">' + html + '</div>' +
    '<div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Fechar</button></div>'
  );
}

/* ------------------------------------------------------------------ */
/* Event bindings                                                      */
/* ------------------------------------------------------------------ */

function bindEvents() {
  document.querySelectorAll('.auth-tab').forEach((b) => b.addEventListener('click', () => { setAuthMode(b.dataset.authTab); sfxClick(); }));
  $('authForm').addEventListener('submit', handleAuthSubmit);
  $('guestBtn').addEventListener('click', handleGuest);
  $('togglePass').addEventListener('click', () => {
    const inp = $('authPass');
    const showing = inp.type === 'text';
    inp.type = showing ? 'password' : 'text';
    $('togglePass').textContent = showing ? '👁️' : '🙈';
  });
  $('authUser').addEventListener('input', () => showAuthError(''));
  $('authPass').addEventListener('input', () => showAuthError(''));

  $('profileBtn').addEventListener('click', openProfileModal);
  $('soundBtn').addEventListener('click', () => {
    app.sound = !app.sound;
    localStorage.setItem(SOUND_KEY, app.sound ? '1' : '0');
    renderHeader();
    if (app.sound) sfxCoin();
  });
  $('spinBtn').addEventListener('click', doSpin);
  $('betUp').addEventListener('click', () => { if (app.data) chooseBet(Math.min(app.data.config.bets.length - 1, app.data.user.betIndex + 1)); });
  $('betDown').addEventListener('click', () => { if (app.data) chooseBet(Math.max(0, app.data.user.betIndex - 1)); });
  $('betBox').addEventListener('click', openBetModal);
  $('dailyCard').addEventListener('click', openDailyModal);
  $('maintRetry').addEventListener('click', async () => {
    $('maintStatus').textContent = 'Verificando o servidor...';
    await loadPublicInfo();
    const ok = await fetchState({ silent: true });
    $('maintStatus').textContent = ok && app.data && !app.data.config.maintenance ? 'Reino aberto! Bom jogo.' : 'Ainda em manutenção. Tente novamente em instantes.';
  });

  $('bottomNav').addEventListener('click', (e) => {
    const b = e.target.closest('.nav-btn');
    if (b) switchTab(b.dataset.tab);
  });
  $('featuredEvents').addEventListener('click', (e) => {
    const claim = e.target.closest('[data-claim-event]');
    if (claim) { claimEvent(claim.dataset.claimEvent); return; }
    const b = e.target.closest('[data-goto-events]');
    if (!b) return;
    switchTab('events');
    const id = b.dataset.gotoEvents;
    if (id) app.expanded.add(id);
    renderEventsTab();
  });
  const lokiBtn = $('lokiBtn');
  if (lokiBtn) lokiBtn.addEventListener('click', () => { sfxClick(); openLokiModal(); });
  const tigerBtn = $('tigerBtn');
  if (tigerBtn) tigerBtn.addEventListener('click', () => { sfxClick(); toggleTigerPet(); });
  const cardsBtn = $('cardsBtn');
  if (cardsBtn) cardsBtn.addEventListener('click', () => { sfxClick(); openCardsModal(); });
  $('eventsList').addEventListener('click', (e) => {
    const claim = e.target.closest('[data-claim]');
    if (claim) { claimEvent(claim.dataset.claim); return; }
    const toggle = e.target.closest('[data-ev-toggle]');
    if (toggle) {
      const id = toggle.dataset.evToggle;
      if (app.expanded.has(id)) app.expanded.delete(id); else app.expanded.add(id);
      sfxClick();
      renderEventsTab();
    }
  });
  $('rankContent').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rank]');
    if (!b) return;
    app.selectedRank = b.dataset.rank;
    sfxClick();
    renderRanking();
    if (app.data) fetchState({ silent: true });
  });
  $('modalRoot').addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { closeModal(); return; }
    const backdrop = e.target.closest('[data-modal-backdrop]');
    if (backdrop && e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalIsOpen()) closeModal(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && app.token && app.data) fetchState({ silent: true });
  });
  window.addEventListener('online', () => { if (app.token && app.data) fetchState({ silent: true }); });
  window.addEventListener('pagehide', stopSSE);
}

async function init() {
  bindEvents();
  setAuthMode('login');
  await loadPublicInfo();
  if (app.token) {
    const ok = await fetchState({ initial: true });
    if (ok) {
      $('authView').hidden = true;
      $('gameView').hidden = false;
      connectSSE();
      if (app.data && app.data.user.dailyAvailable) {
        app.dailyAutoShown = true;
        setTimeout(() => { if (app.data && app.data.user.dailyAvailable) openDailyModal(); }, 650);
      }
    }
  } else {
    showAuth(null);
  }
  setInterval(updateTimers, 1000);
}

init();
})();
