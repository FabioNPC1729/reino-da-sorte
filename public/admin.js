(() => {
  'use strict';

  const TOKEN_KEY = 'reino_admin_token';
  const ADMIN_KEY = 'reino_admin_info';

  const PRESETS = {
    coin: { label: '🪙 3x Moedas — prêmio grande', symbols: ['coin', 'coin', 'coin'] },
    pair: { label: '🪙🪙 Par de moedas + símbolo extra', symbols: ['coin', 'coin', 'pig'] },
    bag: { label: '💰 3x Saco de moedas', symbols: ['bag', 'bag', 'bag'] },
    hammer: { label: '🔨 Ataque com 3 martelos', symbols: ['hammer', 'hammer', 'hammer'] },
    pig: { label: '🐷 Invasão com 3 porcos', symbols: ['pig', 'pig', 'pig'] },
    shield: { label: '🛡️ Escudo com 3 escudos', symbols: ['shield', 'shield', 'shield'] },
    spins: { label: '⚡ 3x Relâmpagos — giros grátis', symbols: ['spins', 'spins', 'spins'] },
    event: { label: '🎪 3x Símbolo do evento — 10 pts', symbols: ['event', 'event', 'event'] },
    none: { label: '😶 Sem prêmio (3 símbolos diferentes)', symbols: ['coin', 'hammer', 'pig'] }
  };

  const FALLBACK_SYMBOLS = [
    { id: 'coin', name: 'Moedas', emoji: '🪙' },
    { id: 'bag', name: 'Saco de moedas', emoji: '💰' },
    { id: 'hammer', name: 'Ataque', emoji: '🔨' },
    { id: 'pig', name: 'Invasão', emoji: '🐷' },
    { id: 'shield', name: 'Escudo', emoji: '🛡️' },
    { id: 'spins', name: 'Giros grátis', emoji: '⚡' },
    { id: 'event', name: 'Evento', emoji: '🎪' }
  ];

  const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐙', '🐵', '🐯', '🐰', '🦄', '🐲', '🐷', '🦉', '🐨', '🐺'];

  const TABS = {
    overview: { title: 'Visão geral', subtitle: 'Acompanhe o reino em tempo real' },
    users: { title: 'Jogadores', subtitle: 'Gerencie contas, recursos, banimentos e presentes' },
    events: { title: 'Eventos', subtitle: 'Crie metas e torneios, ative, encerre e distribua pontos' },
    spin: { title: 'Roleta / Giros', subtitle: 'Programe resultados específicos para os próximos giros' },
    broadcast: { title: 'Transmissões', subtitle: 'Envie mensagens e mantenha o aviso do topo em dia' },
    config: { title: 'Configurações', subtitle: 'Economia, roleta, símbolos e manutenção do reino' },
    audit: { title: 'Auditoria', subtitle: 'Histórico das últimas ações administrativas' }
  };

  const state = {
    token: '',
    admin: null,
    tab: 'overview',
    overview: null,
    config: null,
    configBuilt: false,
    configDirty: false,
    announcementDirty: false,
    users: [],
    usersTotal: 0,
    usersFilter: 'all',
    usersQuery: '',
    userCache: {},
    realUsers: null,
    audit: [],
    sse: null,
    refreshTimer: null,
    userModalId: null,
    searchTimer: null,
    loading: false
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const nf = new Intl.NumberFormat('pt-BR');
  function fmt(n) { return nf.format(Math.round(Number(n) || 0)); }

  function shortNum(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    if (abs >= 1e9) return (v / 1e9).toFixed(abs >= 1e10 ? 0 : 1).replace('.', ',') + ' bi';
    if (abs >= 1e6) return (v / 1e6).toFixed(abs >= 1e7 ? 0 : 1).replace('.', ',') + ' mi';
    if (abs >= 100000) return (v / 1000).toFixed(0) + ' mil';
    return fmt(v);
  }

  function fmtDate(ms) {
    if (!ms) return '—';
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return '—';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function fmtFull(ms) {
    if (!ms) return '—';
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return '—';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function timeAgo(ms) {
    if (!ms) return '—';
    const diff = Date.now() - ms;
    if (diff < 45000) return 'agora';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' min atrás';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' h atrás';
    if (diff < 7 * 86400000) return Math.floor(diff / 86400000) + ' d atrás';
    return fmtDate(ms);
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function toLocalInput(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fromLocalInput(value) {
    if (!value) return null;
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : null;
  }

  function rewardLabel(type) {
    return type === 'coins' ? 'moedas' : (type === 'shield' ? 'escudo(s)' : 'giros');
  }

  function unitLabel(type) {
    return type === 'coins' ? 'moedas' : (type === 'shield' ? 'escudos' : 'giros');
  }

  function symbolsList() {
    return (state.config && Array.isArray(state.config.symbols) && state.config.symbols.length) ? state.config.symbols : FALLBACK_SYMBOLS;
  }

  function symbolInfo(id) {
    return symbolsList().find((s) => s.id === id) || { id: id, name: id, emoji: '❔' };
  }

  function symbolsHtml(ids) {
    return (ids || []).map((id) => {
      const s = symbolInfo(id);
      return '<span class="reel-symbol" title="' + esc(s.name) + '">' + esc(s.emoji) + '</span>';
    }).join('');
  }

  function emptyHtml(icon, text) {
    return '<div class="empty"><span class="empty-ico" aria-hidden="true">' + icon + '</span>' + esc(text) + '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* Toast / API / Sessão                                                */
  /* ------------------------------------------------------------------ */

  function toast(message, type, ms) {
    const root = $('#toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'success' ? ' is-success' : (type === 'error' ? ' is-error' : ''));
    el.textContent = String(message || '');
    root.appendChild(el);
    const life = ms || (type === 'error' ? 5200 : 3400);
    setTimeout(() => {
      el.classList.add('is-out');
      setTimeout(() => { try { el.remove(); } catch (e) {} }, 240);
    }, life);
  }

  function saveSession() {
    try {
      localStorage.setItem(TOKEN_KEY, state.token);
      localStorage.setItem(ADMIN_KEY, JSON.stringify(state.admin || {}));
    } catch (e) {}
  }

  function clearSession() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(ADMIN_KEY);
    } catch (e) {}
  }

  async function api(path, opts) {
    const o = opts || {};
    const headers = Object.assign({}, o.headers || {});
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    let body;
    if (o.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(o.body);
    }
    let res;
    try {
      res = await fetch(path, { method: o.method || 'GET', headers: headers, body: body });
    } catch (e) {
      const err = new Error('Falha de conexão com o servidor. Verifique sua internet.');
      err.network = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = new Error((data && data.error) || ('Erro ' + res.status + ' no servidor.'));
      err.status = res.status;
      err.data = data;
      if (res.status === 401 && !o.noAuthRedirect) sessionExpired();
      throw err;
    }
    return data;
  }

  function sessionExpired() {
    if (!state.token) return;
    state.token = '';
    clearSession();
    closeSSE();
    closeModal();
    showAuth('Sua sessão expirou. Entre novamente para continuar.');
  }

  function showAuth(message) {
    $('#adminShell').hidden = true;
    $('#adminAuth').hidden = false;
    const err = $('#authError');
    if (message) { err.textContent = message; err.hidden = false; } else { err.hidden = true; err.textContent = ''; }
    $('#authSubmit').disabled = false;
    $('#authSubmit').textContent = 'Entrar no painel';
    const pass = $('#authPass');
    if (pass) pass.value = '';
    setTimeout(() => { const u = $('#authUser'); if (u && !u.value) u.focus(); else if (pass) pass.focus(); }, 40);
  }

  function closeSSE() {
    if (state.sse) { try { state.sse.close(); } catch (e) {} state.sse = null; }
    const dot = $('#sseDot'); if (dot) dot.className = 'dot';
    const label = $('#sseLabel'); if (label) label.textContent = 'offline';
  }

  function connectSSE() {
    closeSSE();
    if (!state.token) return;
    let es;
    try { es = new EventSource('/api/admin/stream?token=' + encodeURIComponent(state.token)); }
    catch (e) { return; }
    state.sse = es;
    es.onopen = function () {
      if (state.sse !== es) return;
      const dot = $('#sseDot'); if (dot) dot.className = 'dot is-on';
      const label = $('#sseLabel'); if (label) label.textContent = 'ao vivo';
    };
    es.onerror = function () {
      if (state.sse !== es) return;
      const dot = $('#sseDot'); if (dot) dot.className = 'dot is-off';
      const label = $('#sseLabel'); if (label) label.textContent = 'reconectando…';
    };
    es.onmessage = function (event) {
      if (state.sse !== es) return;
      let msg = null;
      try { msg = JSON.parse(event.data); } catch (e) { return; }
      if (!msg || !msg.type) return;
      if (msg.type === 'refresh' || msg.type === 'feed' || msg.type === 'broadcast' || msg.type === 'presence' || msg.type === 'online') {
        scheduleRefresh();
      }
    };
  }

  function scheduleRefresh() {
    if (state.refreshTimer) clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(async () => {
      state.refreshTimer = null;
      if (!state.token) return;
      await loadOverview({ silent: true });
      if (state.tab === 'users') loadUsers({ silent: true });
      else if (state.tab === 'audit') loadAudit({ silent: true });
    }, 900);
  }

  /* ------------------------------------------------------------------ */
  /* Modais                                                              */
  /* ------------------------------------------------------------------ */

  function modalFrame(opts) {
    const size = opts.size === 'lg' ? ' modal-lg' : (opts.size === 'sm' ? ' modal-sm' : '');
    return '<div class="modal-overlay">' +
      '<div class="modal' + size + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.ariaLabel || 'Janela') + '">' +
        '<div class="modal-head">' +
          '<div class="modal-head-text"><h2>' + opts.title + '</h2>' + (opts.sub ? '<p class="modal-sub">' + opts.sub + '</p>' : '') + '</div>' +
          '<button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button>' +
        '</div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        (opts.footer ? '<div class="modal-foot">' + opts.footer + '</div>' : '') +
      '</div></div>';
  }

  function showModal(html) {
    const root = $('#modalRoot');
    root.innerHTML = html;
    document.body.classList.add('modal-open');
    const overlay = root.querySelector('.modal-overlay');
    if (overlay) {
      overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeModal(); });
    }
    $$('[data-close]', root).forEach((b) => b.addEventListener('click', closeModal));
    const target = root.querySelector('[autofocus]') || root.querySelector('input:not([type="hidden"]):not([disabled]), select, textarea');
    if (target) setTimeout(() => { try { target.focus(); } catch (e) {} }, 40);
  }

  function closeModal() {
    const root = $('#modalRoot');
    if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
    state.userModalId = null;
  }

  function confirmAction(opts) {
    const html = modalFrame({
      size: 'sm',
      ariaLabel: opts.title,
      title: esc(opts.title),
      body: '<p class="confirm-text">' + (opts.html || esc(opts.text || '')) + '</p>',
      footer: '<button type="button" class="btn btn-ghost" data-confirm-cancel>Cancelar</button>' +
        '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-gold') + '" data-confirm-ok>' + esc(opts.confirmLabel || 'Confirmar') + '</button>'
    });
    showModal(html);
    const cancel = $('[data-confirm-cancel]');
    const ok = $('[data-confirm-ok]');
    cancel.addEventListener('click', () => { closeModal(); if (opts.onCancel) opts.onCancel(); });
    ok.addEventListener('click', async () => {
      if (ok.disabled) return;
      ok.disabled = true;
      closeModal();
      try {
        await opts.onConfirm();
      } catch (err) {
        toast(err && err.message ? err.message : 'Não foi possível concluir a ação.', 'error');
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Navegação / Sidebar                                                 */
  /* ------------------------------------------------------------------ */

  function openSidebar() {
    $('#sidebar').classList.add('is-open');
  }
  function closeSidebar() {
    const s = $('#sidebar');
    if (s) s.classList.remove('is-open');
  }

  function tabFromHash() {
    const t = String(location.hash || '').replace(/^#/, '');
    return TABS[t] ? t : null;
  }

  function switchTab(tab, opts) {
    const o = opts || {};
    if (!TABS[tab]) tab = 'overview';
    state.tab = tab;
    $$('.side-link[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
    $$('.tab-panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === tab));
    $('#pageTitle').textContent = TABS[tab].title;
    $('#pageSubtitle').textContent = TABS[tab].subtitle;
    closeSidebar();
    if (!o.keepHash) {
      try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; }
    }
    if (tab === 'users') loadUsers();
    else if (tab === 'audit') loadAudit();
    else if (tab === 'spin') { loadForcedTargets(); updateForcedPreview(); }
    else if (tab === 'events') { if (state.overview) renderEvents(); }
    else if (tab === 'config') { if (!state.configBuilt && state.config) buildConfigForm(state.config); }
  }

  /* ------------------------------------------------------------------ */
  /* Overview                                                            */
  /* ------------------------------------------------------------------ */

  async function loadOverview(opts) {
    const o = opts || {};
    const initial = !!o.initial;
    const silent = !!o.silent;
    try {
      const data = await api('/api/admin/overview');
      state.overview = data;
      state.config = data.config;
      const gameName = (data.config && data.config.gameName) || 'Reino da Sorte';
      document.title = 'Painel — ' + gameName;
      $('#sidebarGameName').textContent = gameName;
      $('#maintenancePill').hidden = !data.config.maintenance;
      const firstConfig = initial || !state.configBuilt;
      if (firstConfig) setupForcedForm();
      if (firstConfig || (!silent && !state.configDirty)) buildConfigForm(data.config);
      if (initial || (!silent && !state.announcementDirty)) fillAnnouncementForm(data.config);
      if (state.realUsers && !silent) loadForcedTargets();
      renderOverview();
      renderEvents();
      renderForced();
      renderBroadcastRecent();
      updateNavBadges();
    } catch (err) {
      if (err && err.status === 401) return;
      if (!silent) toast(err.message || 'Não foi possível carregar os dados.', 'error');
    }
  }

  function renderOverview() {
    const o = state.overview;
    if (!o) return;
    const s = o.stats || {};
    const stats = [
      { cls: 'is-gold', ico: '👥', label: 'Jogadores reais', value: fmt(s.totalPlayers), raw: s.totalPlayers, foot: fmt(s.guests) + ' convidados · ' + fmt(s.totalBots) + ' bots' },
      { cls: 'is-green', ico: '🟢', label: 'Online agora', value: fmt(s.online), raw: s.online, foot: 'de ' + fmt(s.totalAccounts) + ' contas criadas' },
      { cls: 'is-purple', ico: '🎰', label: 'Giros hoje', value: fmt(s.spinsToday), raw: s.spinsToday, foot: 'total histórico: <strong>' + shortNum(s.totalSpins) + '</strong>' },
      { cls: 'is-gold', ico: '🪙', label: 'Moedas ganhas hoje', value: shortNum(s.coinsWonToday), raw: s.coinsWonToday, foot: 'apostado hoje: <strong>' + shortNum(s.coinsSpentToday) + '</strong>' },
      { cls: 'is-blue', ico: '🎉', label: 'Eventos ativos', value: fmt(s.activeEvents), raw: s.activeEvents, foot: 'resgates hoje: <strong>' + fmt(s.claimsToday) + '</strong>' },
      { cls: 'is-green', ico: '💰', label: 'Moedas em circulação', value: shortNum(s.coinsInCirculation), raw: s.coinsInCirculation, foot: 'reais: <strong>' + shortNum(s.coinsRealPlayers) + '</strong> · bots: ' + shortNum(s.coinsBots) },
      { cls: 'is-purple', ico: '✨', label: 'Novos hoje', value: fmt(s.newToday), raw: s.newToday, foot: 'total ganho: <strong>' + shortNum(s.totalCoinsWon) + '</strong>' },
      { cls: 'is-red', ico: '⛔', label: 'Banidos / VIP', value: fmt(s.banned) + ' / ' + fmt(s.vip), raw: s.banned, foot: 'banidos hoje não são contabilizados' },
      (() => {
        const tc = o.tripleCounter || {};
        const every = Number(tc.every) || 0;
        const since = Number(tc.since) || 0;
        const until = Number(tc.until) || 0;
        return { cls: 'is-gold', ico: '🎪', label: 'Trinca do evento', value: every > 0 ? (fmt(since) + '/' + fmt(every)) : 'Desligada', raw: since,
          foot: every > 0 ? 'falta' + (until === 1 ? '' : 'm') + ' <strong>' + fmt(until) + '</strong> giro(s) para 3x 🎪' : 'configure "a cada N giros"' };
      })()
    ];
    $('#overviewStats').innerHTML = stats.map((st) =>
      '<div class="stat ' + st.cls + '">' +
        '<div class="stat-label"><span>' + st.ico + '</span>' + esc(st.label) + '</div>' +
        '<div class="stat-value" title="' + esc(fmt(st.raw)) + '">' + esc(st.value) + '</div>' +
        '<div class="stat-foot">' + st.foot + '</div>' +
      '</div>'
    ).join('');

    const chart = Array.isArray(o.chart) ? o.chart : [];
    const maxSpins = Math.max(1, ...chart.map((d) => d.spins || 0));
    const totalSpins = chart.reduce((sum, d) => sum + (d.spins || 0), 0);
    const totalNew = chart.reduce((sum, d) => sum + (d.newUsers || 0), 0);
    const totalWon = chart.reduce((sum, d) => sum + (d.coinsWon || 0), 0);
    $('#chartTotal').textContent = fmt(totalSpins) + ' giros';
    const weekdays = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    $('#overviewChart').innerHTML = chart.map((d, i) => {
      const parts = String(d.date || '').split('-').map(Number);
      const dt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
      const isToday = i === chart.length - 1;
      const dayLabel = isToday ? 'Hoje' : weekdays[dt.getDay()] + ' ' + pad2(dt.getDate());
      const pct = d.spins > 0 ? Math.max(6, Math.round((d.spins / maxSpins) * 100)) : 2;
      const tip = d.spins + ' giros · ' + d.newUsers + ' novos · ' + fmt(d.coinsWon) + ' moedas ganhas · ' + fmt(d.coinsSpent) + ' apostadas';
      return '<div class="chart-col' + (isToday ? ' is-today' : '') + '" title="' + esc(tip) + '">' +
        '<span class="chart-val">' + esc(shortNum(d.spins)) + '</span>' +
        '<div class="chart-bar-wrap"><div class="chart-bar" style="height:' + pct + '%"></div></div>' +
        '<span class="chart-day">' + esc(dayLabel) + '</span>' +
      '</div>';
    }).join('');
    $('#overviewChartLegend').innerHTML =
      '<span><strong>' + fmt(totalSpins) + '</strong> giros em 7 dias</span>' +
      '<span><strong>' + fmt(totalNew) + '</strong> novos jogadores</span>' +
      '<span><strong>' + shortNum(totalWon) + '</strong> moedas ganhas</span>';

    const events = (o.events || []).slice(0, 5);
    $('#overviewEvents').innerHTML = events.length ? events.map((ev) => {
      const st = eventStatusInfo(ev);
      return '<div class="mini-row">' +
        '<span class="mini-ico">' + esc(ev.emoji || '🎉') + '</span>' +
        '<div class="mini-body"><div class="mini-title">' + esc(ev.name) + '</div>' +
        '<div class="mini-sub">' + esc(ev.type === 'bar' ? 'Barra de prêmios' : (ev.type === 'tournament' ? 'Torneio' : 'Meta de progresso')) + ' · ' + fmt(ev.participants) + ' participante(s)</div></div>' +
        '<div class="mini-right"><span class="pill ' + st.cls + '">' + esc(st.label) + '</span></div>' +
      '</div>';
    }).join('') : emptyHtml('🎉', 'Nenhum evento cadastrado ainda.');

    const feed = (o.feed || []).slice(0, 22);
    $('#overviewFeed').innerHTML = feed.length ? feed.map((f) =>
      '<div class="feed-item">' +
        '<span class="feed-emoji">' + esc(f.icon || '✨') + '</span>' +
        '<div class="feed-text">' + esc(f.text || '') + '</div>' +
        '<span class="feed-time">' + esc(timeAgo(f.ts)) + '</span>' +
      '</div>'
    ).join('') : emptyHtml('📰', 'O feed está vazio por enquanto.');

    const logs = (o.spinLogs || []).slice(0, 16);
    $('#overviewSpinLogs').innerHTML = logs.length ? logs.map((l) => {
      const syms = (l.symbols || []).map((id) => symbolInfo(id).emoji).join(' ');
      const bits = ['aposta ' + fmt(l.bet), 'prêmio ' + fmt(l.payout)];
      if (l.steal) bits.push('saque ' + fmt(l.steal));
      if (l.spinsGain || l.energy) bits.push('+' + fmt(l.spinsGain || l.energy) + ' giros');
      if (l.forced) bits.push('forçado');
      return '<div class="mini-row">' +
        '<span class="mini-ico">' + esc(syms || '🎰') + '</span>' +
        '<div class="mini-body"><div class="mini-title">' + esc(l.name || 'Jogador') + '</div>' +
        '<div class="mini-sub">' + esc(bits.join(' · ')) + '</div></div>' +
        '<div class="mini-right">' + esc(timeAgo(l.ts)) + '</div>' +
      '</div>';
    }).join('') : emptyHtml('🎰', 'Nenhum giro registrado ainda.');
  }

  function updateNavBadges() {
    const o = state.overview;
    if (!o) return;
    const s = o.stats || {};
    const online = Number(s.online || 0);
    const bOnline = $('#navBadgeOnline');
    bOnline.textContent = fmt(online); bOnline.hidden = !online;
    const activeEvents = (o.events || []).filter((e) => e.activeNow).length;
    const bEvents = $('#navBadgeEvents');
    bEvents.textContent = String(activeEvents); bEvents.hidden = !activeEvents;
    const forced = (o.forcedSpins || []).length;
    const bForced = $('#navBadgeForced');
    bForced.textContent = String(forced); bForced.hidden = !forced;
  }

  /* ------------------------------------------------------------------ */
  /* Jogadores                                                           */
  /* ------------------------------------------------------------------ */

  function upsertUser(user) {
    if (!user || !user.id) return;
    state.userCache[user.id] = user;
    const idx = state.users.findIndex((u) => u.id === user.id);
    if (idx >= 0) state.users[idx] = user;
    state.realUsers = null;
  }

  async function loadUsers(opts) {
    const o = opts || {};
    if (!state.token) return;
    if (!o.silent) $('#usersMeta').textContent = 'Carregando jogadores…';
    const params = new URLSearchParams();
    params.set('filter', state.usersFilter);
    if (state.usersQuery) params.set('q', state.usersQuery);
    try {
      const data = await api('/api/admin/users?' + params.toString());
      if (state.usersFilter !== 'all' || state.usersQuery) {
        state.users = data.users || [];
      } else {
        state.users = data.users || [];
      }
      state.users.forEach((u) => { state.userCache[u.id] = u; });
      state.usersTotal = data.total || state.users.length;
      renderUsers(data.online);
    } catch (err) {
      if (err && err.status === 401) return;
      if (!o.silent) { $('#usersMeta').textContent = 'Não foi possível carregar os jogadores.'; toast(err.message, 'error'); }
    }
  }

  function renderUsers(onlineCount) {
    const list = state.users || [];
    const meta = $('#usersMeta');
    const filterLabel = {
      all: 'todos', real: 'reais', online: 'online', guests: 'convidados',
      vip: 'VIP', banned: 'banidos', bots: 'bots'
    }[state.usersFilter] || state.usersFilter;
    let text = fmt(list.length) + ' jogador(es) · filtro: ' + filterLabel;
    if (state.usersQuery) text += ' · busca: “' + state.usersQuery + '”';
    if (typeof onlineCount === 'number') text += ' · ' + fmt(onlineCount) + ' online no reino';
    if (list.length > 300) text += ' · exibindo os 300 primeiros (refine a busca)';
    meta.textContent = text;

    const root = $('#usersList');
    if (!list.length) {
      root.innerHTML = emptyHtml('🔎', 'Nenhum jogador encontrado com esses filtros.');
      return;
    }
    root.innerHTML = list.slice(0, 300).map((u) => {
      const tags = [];
      if (u.banned) tags.push('<span class="tag tag-banned">Banido</span>');
      if (u.online) tags.push('<span class="tag tag-online">Online</span>');
      if (u.vip) tags.push('<span class="tag tag-vip">VIP</span>');
      if (u.isBot) tags.push('<span class="tag tag-bot">Bot</span>');
      if (u.isGuest) tags.push('<span class="tag tag-guest">Convidado</span>');
      const built = Array.isArray(u.villageBuilt) ? u.villageBuilt.filter((p) => Number(p) >= 6).length : 0;
      return '<div class="user-row' + (u.banned ? ' is-banned' : '') + '">' +
        '<div class="user-id">' +
          '<span class="avatar-chip">' + esc(u.avatar || '🙂') + '</span>' +
          '<div class="user-id-text">' +
            '<div class="user-name-line"><span>' + esc(u.name) + '</span>' + tags.join('') + '</div>' +
            '<div class="user-handle">@' + esc(u.username) + ' · ' + esc(u.id) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="user-metrics">' +
          '<div class="metric"><span>Moedas</span><strong title="' + esc(fmt(u.coins)) + '">' + esc(shortNum(u.coins)) + '</strong></div>' +
          '<div class="metric"><span>Giros</span><strong>' + esc(shortNum(u.spins)) + '</strong></div>' +
          '<div class="metric"><span>Estrelas</span><strong>' + esc(shortNum(u.stars)) + '</strong></div>' +
          '<div class="metric"><span>Vila</span><strong>' + esc(u.village) + ' · ' + built + '/5</strong></div>' +
        '</div>' +
        '<div class="user-activity">' +
          '<span>Visto <strong>' + esc(timeAgo(u.lastSeenAt)) + '</strong></span>' +
          '<span>Criado em ' + esc(fmtDate(u.createdAt)) + '</span>' +
        '</div>' +
        '<div class="user-actions">' +
          '<button type="button" class="btn btn-ghost btn-small" data-user-open="' + esc(u.id) + '">Gerenciar</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  async function findUser(id) {
    if (state.userCache[id]) return state.userCache[id];
    const inList = state.users.find((u) => u.id === id);
    if (inList) { state.userCache[id] = inList; return inList; }
    try {
      const data = await api('/api/admin/users?filter=all');
      (data.users || []).forEach((u) => { state.userCache[u.id] = u; });
      return state.userCache[id] || null;
    } catch (err) {
      if (err && err.status !== 401) toast(err.message, 'error');
      return null;
    }
  }

  async function openUserModal(id) {
    const u = await findUser(id);
    if (!u) { toast('Jogador não encontrado. Ele pode ter sido excluído.', 'error'); return; }
    state.userModalId = u.id;
    const cfg = state.config || {};
    const bets = Array.isArray(cfg.bets) ? cfg.bets : [1, 2, 3, 5, 10, 15, 20, 30, 50, 100];
    const betOptions = bets.map((b, i) => '<option value="' + i + '"' + (i === u.betIndex ? ' selected' : '') + '>' + i + ' — ' + fmt(b) + ' moedas</option>').join('');
    const avatarOptions = AVATARS.map((a) => '<option value="' + esc(a) + '"' + (a === u.avatar ? ' selected' : '') + '>' + esc(a) + '</option>').join('');
    let avatarExtra = '';
    if (u.avatar && !AVATARS.includes(u.avatar)) avatarExtra = '<option value="' + esc(u.avatar) + '" selected>' + esc(u.avatar) + '</option>';
    const built = [0, 1, 2, 3, 4].map((i) => {
      const v = Array.isArray(u.villageBuilt) ? u.villageBuilt[i] : 0;
      return v === true ? 6 : (Number(v) || 0);
    });
    const checkPills = built.map((steps, i) =>
      '<label class="field built-step"><span>Item ' + (i + 1) + ' <small>' + steps + '/6 ⭐</small></span><input type="number" name="built" data-build-index="' + i + '" min="0" max="6" step="1" value="' + steps + '"></label>'
    ).join('');
    const st = u.stats || {};
    const statsKv = [
      ['Giros', fmt(st.spins)], ['Moedas ganhas', shortNum(st.coinsWon)], ['Maior prêmio', shortNum(st.biggestWin)],
      ['Ataques feitos', fmt(st.attacks)], ['Roubos feitos', fmt(st.raids)], ['Cofres abertos', fmt(st.chests)],
      ['Moedas roubadas', shortNum(st.stolen)], ['Vezes atacado', fmt(st.timesAttacked)], ['Vezes roubado', fmt(st.timesRaided)],
      ['Resgates em eventos', fmt(st.eventClaims)], ['Vilas completas', fmt(st.villageCompletions)], ['Último giro', u.lastSpinAt ? timeAgo(u.lastSpinAt) : '—']
    ];
    const presetOptions = Object.keys(PRESETS).map((k) => '<option value="' + k + '">' + esc(PRESETS[k].label) + '</option>').join('');

    const body =
      '<div class="kv-grid">' +
        '<div class="kv"><span>ID</span><strong>' + esc(u.id) + '</strong></div>' +
        '<div class="kv"><span>Usuário</span><strong>@' + esc(u.username) + '</strong></div>' +
        '<div class="kv"><span>Status</span><strong>' + (u.banned ? 'Banido' : (u.online ? 'Online' : 'Offline')) + '</strong></div>' +
        '<div class="kv"><span>Vila</span><strong>' + esc(u.villageName || ('Vila ' + u.village)) + ' · ' + (u.builtCount != null ? u.builtCount : built.filter(Boolean).length) + '/5</strong></div>' +
        '<div class="kv"><span>Criado em</span><strong>' + esc(fmtDate(u.createdAt)) + '</strong></div>' +
        '<div class="kv"><span>Último acesso</span><strong>' + esc(timeAgo(u.lastSeenAt)) + '</strong></div>' +
      '</div>' +
      '<div class="kv-grid">' + statsKv.map((kv) => '<div class="kv"><span>' + esc(kv[0]) + '</span><strong>' + esc(kv[1]) + '</strong></div>').join('') + '</div>' +
      '<form id="userEditForm" class="modal-section" novalidate>' +
        '<h3>✏️ Editar jogador</h3>' +
        '<div class="form-grid">' +
          '<label class="field"><span>Nome</span><input name="name" type="text" value="' + esc(u.name) + '" maxlength="24" required></label>' +
          '<label class="field"><span>Avatar</span><select name="avatar">' + avatarExtra + avatarOptions + '</select></label>' +
          '<label class="field"><span>Moedas</span><input name="coins" type="number" min="0" max="1000000000000" step="1" value="' + esc(u.coins) + '" required></label>' +
          '<label class="field"><span>Giros</span><input name="spins" type="number" min="0" max="1000000000" step="1" value="' + esc(u.spins) + '" required></label>' +
          '<label class="field"><span>Estrelas</span><input name="stars" type="number" min="0" max="1000000000" step="1" value="' + esc(u.stars) + '" required></label>' +
          '<label class="field"><span>Escudos <small>máx. ' + esc(cfg.maxShields != null ? cfg.maxShields : 5) + '</small></span><input name="shields" type="number" min="0" max="' + esc(cfg.maxShields != null ? cfg.maxShields : 5) + '" step="1" value="' + esc(u.shields) + '" required></label>' +
          '<label class="field"><span>Número da vila</span><input name="village" type="number" min="1" max="100000" step="1" value="' + esc(u.village) + '" data-initial="' + esc(u.village) + '" required></label>' +
          '<label class="field"><span>Aposta selecionada</span><select name="betIndex">' + betOptions + '</select></label>' +
        '</div>' +
        '<div class="field"><span>Construções da vila <small>cada item tem 6 etapas (6 ⭐); 5 itens completos = 30 ⭐ e conclui a vila automaticamente</small></span><div class="form-grid built-grid" id="userBuiltRow">' + checkPills + '</div></div>' +
        '<div class="form-grid">' +
          '<div class="field"><span>Conta</span>' +
            '<div class="config-toggle-row" style="margin:0">' +
              '<label class="switch-row"><input type="checkbox" name="vip"' + (u.vip ? ' checked' : '') + '><span class="switch-track"></span><span class="switch-label"><strong>VIP</strong><small>Destaque no ranking</small></span></label>' +
              '<label class="switch-row is-danger"><input type="checkbox" name="banned"' + (u.banned ? ' checked' : '') + '><span class="switch-track"></span><span class="switch-label"><strong>Banido</strong><small>Bloqueia o acesso</small></span></label>' +
            '</div>' +
          '</div>' +
          '<label class="field"><span>Motivo do banimento</span><input name="banReason" type="text" maxlength="120" value="' + esc(u.banReason || '') + '" placeholder="Ex.: uso de programas externos"></label>' +
        '</div>' +
        '<label class="field"><span>Nota interna <small>visível apenas no painel</small></span><textarea name="note" rows="2" maxlength="240" placeholder="Anotações sobre este jogador…">' + esc(u.note || '') + '</textarea></label>' +
        '<div class="form-actions"><button type="submit" class="btn btn-gold" id="userSaveBtn">💾 Salvar alterações</button></div>' +
      '</form>' +
      (u.isBot ? '<div class="form-note">🤖 Esta é uma conta de bot. Ela não recebe notificações nem transmissões, e presentes não alteram o jogo.</div>' : '') +
      '<form id="grantForm" class="modal-section" novalidate>' +
        '<h3>🎁 Dar presente <small>adicione recursos sem custo</small></h3>' +
        '<div class="form-grid">' +
          '<label class="field"><span>Moedas</span><input name="coins" type="number" min="0" max="1000000000000" step="1" placeholder="0"></label>' +
          '<label class="field"><span>Giros</span><input name="spins" type="number" min="0" max="1000000000" step="1" placeholder="0"></label>' +
          '<label class="field"><span>Estrelas</span><input name="stars" type="number" min="0" max="1000000000" step="1" placeholder="0"></label>' +
          '<label class="field"><span>Escudos</span><input name="shields" type="number" min="0" max="' + esc(cfg.maxShields != null ? cfg.maxShields : 5) + '" step="1" placeholder="0"></label>' +
        '</div>' +
        '<div class="form-grid">' +
          '<label class="field"><span>Ícone</span><input name="icon" type="text" maxlength="8" value="🎁"></label>' +
          '<label class="field"><span>Título <small>opcional</small></span><input name="title" type="text" maxlength="60" placeholder="Ex.: Presente do reino"></label>' +
        '</div>' +
        '<label class="field"><span>Mensagem <small>opcional</small></span><textarea name="text" rows="2" maxlength="240" placeholder="Ex.: Aproveite seu bônus especial!"></textarea></label>' +
        '<div class="form-actions"><button type="submit" class="btn btn-ghost">🎁 Enviar presente</button></div>' +
      '</form>' +
      (u.isBot ? '' :
      '<form id="notifyForm" class="modal-section" novalidate>' +
        '<h3>📩 Enviar notificação <small>aparece na caixa de avisos do jogador</small></h3>' +
        '<div class="form-grid">' +
          '<label class="field"><span>Ícone</span><input name="icon" type="text" maxlength="8" value="📩"></label>' +
          '<label class="field"><span>Título</span><input name="title" type="text" maxlength="60" placeholder="Título da notificação" required></label>' +
        '</div>' +
        '<label class="field"><span>Mensagem</span><textarea name="text" rows="2" maxlength="240" placeholder="Escreva a mensagem…" required></textarea></label>' +
        '<div class="form-actions"><button type="submit" class="btn btn-ghost">📩 Notificar</button></div>' +
      '</form>') +
      '<form id="userForceForm" class="modal-section" novalidate>' +
        '<h3>🎰 Forçar giro para este jogador <small>o próximo giro terá os símbolos escolhidos</small></h3>' +
        '<div class="form-grid">' +
          '<label class="field"><span>Resultado</span><select name="preset">' + presetOptions + '</select></label>' +
          '<label class="field"><span>Quantidade de giros</span><input name="count" type="number" min="1" max="100" step="1" value="1" required></label>' +
        '</div>' +
        '<div class="form-actions"><button type="submit" class="btn btn-ghost">🎰 Programar giro</button></div>' +
      '</form>' +
      '<div class="modal-section is-danger">' +
        '<h3>⚠️ Zona de risco</h3>' +
        '<div class="danger-row">' +
          '<button type="button" class="btn btn-ghost btn-small" data-user-reset>🔄 Reiniciar progresso</button>' +
          '<button type="button" class="btn btn-danger btn-small" data-user-delete>🗑️ Excluir conta</button>' +
        '</div>' +
        '<div class="card-sub">Reiniciar devolve o jogador ao estado inicial. Excluir remove a conta, sessões e giros forçados permanentemente.</div>' +
      '</div>';

    const html = modalFrame({
      size: 'lg',
      ariaLabel: 'Gerenciar jogador ' + u.name,
      title: esc(u.avatar || '🙂') + ' ' + esc(u.name) + (u.banned ? ' <span class="pill pill-red">Banido</span>' : ''),
      sub: '@' + esc(u.username) + ' · ' + esc(u.id),
      body: body
    });
    showModal(html);
    state.userModalId = u.id;
    bindUserModal(u);
  }

  function bindUserModal(u) {
    const root = $('#modalRoot');
    const editForm = $('#userEditForm', root);
    const editError = null;

    const villageInput = editForm.querySelector('input[name="village"]');
    villageInput.addEventListener('change', () => {
      if (String(villageInput.value) !== String(villageInput.dataset.initial || '')) {
        $$('input[name="built"]', editForm).forEach((inp) => { inp.value = '0'; const sm = inp.closest('.built-step'); if (sm) sm.querySelector('small').textContent = '0/6 ⭐'; });
      }
    });
    $$('input[name="built"]', editForm).forEach((inp) => {
      inp.addEventListener('input', () => {
        const v = Math.max(0, Math.min(6, Math.round(Number(inp.value) || 0)));
        inp.value = String(v);
        const sm = inp.closest('.built-step');
        if (sm) sm.querySelector('small').textContent = v + '/6 ⭐';
      });
    });

    editForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#userSaveBtn', editForm);
      const payload = {
        name: editForm.querySelector('input[name="name"]').value.trim(),
        avatar: editForm.querySelector('select[name="avatar"]').value,
        coins: Number(editForm.querySelector('input[name="coins"]').value),
        spins: Number(editForm.querySelector('input[name="spins"]').value),
        stars: Number(editForm.querySelector('input[name="stars"]').value),
        shields: Number(editForm.querySelector('input[name="shields"]').value),
        village: Number(villageInput.value),
        betIndex: Number(editForm.querySelector('select[name="betIndex"]').value),
        vip: editForm.querySelector('input[name="vip"]').checked,
        banned: editForm.querySelector('input[name="banned"]').checked,
        banReason: editForm.querySelector('input[name="banReason"]').value.trim(),
        note: editForm.querySelector('textarea[name="note"]').value.trim(),
        villageBuilt: [0, 1, 2, 3, 4].map((i) => Number((editForm.querySelector('input[name="built"][data-build-index="' + i + '"]') || {}).value) || 0)
      };
      if (!payload.name) { toast('Informe o nome do jogador.', 'error'); return; }
      if (Object.values({ coins: payload.coins, spins: payload.spins, stars: payload.stars, shields: payload.shields, village: payload.village }).some((n) => !Number.isInteger(n) || n < 0)) {
        toast('Preencha os campos numéricos com números inteiros válidos.', 'error'); return;
      }
      btn.disabled = true; btn.textContent = 'Salvando…';
      try {
        const data = await api('/api/admin/users/' + encodeURIComponent(u.id), { method: 'PATCH', body: payload });
        upsertUser(data.user);
        toast(data.bannedNow ? 'Jogador banido e desconectado.' : 'Jogador atualizado com sucesso.', 'success');
        if (state.tab === 'users') renderUsers();
        loadOverview({ silent: true });
        loadForcedTargets();
        openUserModal(u.id);
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível salvar.', 'error');
        btn.disabled = false; btn.textContent = '💾 Salvar alterações';
      }
    });

    const grantForm = $('#grantForm', root);
    grantForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {};
      ['coins', 'spins', 'stars', 'shields'].forEach((key) => {
        const raw = grantForm.querySelector('input[name="' + key + '"]').value.trim();
        if (raw !== '') { const n = Number(raw); if (!Number.isInteger(n) || n < 0) body['__bad_' + key] = true; else if (n > 0) body[key] = n; }
      });
      if (Object.keys(body).some((k) => k.indexOf('__bad_') === 0)) { toast('Os valores do presente devem ser inteiros não negativos.', 'error'); return; }
      if (!Object.keys(body).length) { toast('Informe ao menos um recurso para dar de presente.', 'error'); return; }
      const title = grantForm.querySelector('input[name="title"]').value.trim();
      const text = grantForm.querySelector('textarea[name="text"]').value.trim();
      const icon = grantForm.querySelector('input[name="icon"]').value.trim();
      if (title) body.title = title;
      if (text) body.text = text;
      if (icon) body.icon = icon;
      const btn = grantForm.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = 'Enviando…';
      try {
        const data = await api('/api/admin/users/' + encodeURIComponent(u.id) + '/grant', { method: 'POST', body: body });
        upsertUser(data.user);
        toast('Presente enviado para ' + u.name + '.', 'success');
        if (state.tab === 'users') renderUsers();
        loadOverview({ silent: true });
        loadForcedTargets();
        openUserModal(u.id);
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível enviar o presente.', 'error');
        btn.disabled = false; btn.textContent = '🎁 Enviar presente';
      }
    });

    const notifyForm = $('#notifyForm', root);
    if (notifyForm) {
      notifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = notifyForm.querySelector('button[type="submit"]');
        const body = {
          icon: notifyForm.querySelector('input[name="icon"]').value.trim() || '📩',
          title: notifyForm.querySelector('input[name="title"]').value.trim(),
          text: notifyForm.querySelector('textarea[name="text"]').value.trim()
        };
        if (body.title.length < 2) { toast('O título deve ter ao menos 2 caracteres.', 'error'); return; }
        if (!body.text) { toast('Escreva a mensagem da notificação.', 'error'); return; }
        btn.disabled = true; btn.textContent = 'Enviando…';
        try {
          await api('/api/admin/users/' + encodeURIComponent(u.id) + '/notify', { method: 'POST', body: body });
          toast('Notificação enviada para ' + u.name + '.', 'success');
          notifyForm.querySelector('input[name="title"]').value = '';
          notifyForm.querySelector('textarea[name="text"]').value = '';
        } catch (err) {
          if (err && err.status !== 401) toast(err.message || 'Não foi possível enviar a notificação.', 'error');
        }
        btn.disabled = false; btn.textContent = '📩 Notificar';
      });
    }

    const forceForm = $('#userForceForm', root);
    forceForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = forceForm.querySelector('button[type="submit"]');
      const count = Number(forceForm.querySelector('input[name="count"]').value);
      const preset = forceForm.querySelector('select[name="preset"]').value;
      if (!Number.isInteger(count) || count < 1 || count > 100) { toast('Informe de 1 a 100 giros.', 'error'); return; }
      btn.disabled = true; btn.textContent = 'Programando…';
      try {
        await api('/api/admin/forced', { method: 'POST', body: { userId: u.id, preset: preset, count: count } });
        toast('Giro forçado programado para ' + u.name + '.', 'success');
        forceForm.querySelector('input[name="count"]').value = '1';
        loadOverview({ silent: true });
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível programar o giro.', 'error');
      }
      btn.disabled = false; btn.textContent = '🎰 Programar giro';
    });

    const resetBtn = $('[data-user-reset]', root);
    resetBtn.addEventListener('click', () => {
      const id = u.id;
      confirmAction({
        title: 'Reiniciar progresso',
        text: 'Isso devolve ' + u.name + ' ao estado inicial: moedas, giros, vila, estrelas, estatísticas e eventos. A conta é mantida. Continuar?',
        confirmLabel: 'Reiniciar jogador',
        onCancel: () => openUserModal(id),
        onConfirm: async () => {
          const data = await api('/api/admin/users/' + encodeURIComponent(id) + '/reset', { method: 'POST', body: {} });
          upsertUser(data.user);
          toast('Progresso de ' + u.name + ' reiniciado.', 'success');
          if (state.tab === 'users') renderUsers();
          loadOverview({ silent: true });
          loadForcedTargets();
          openUserModal(id);
        }
      });
    });

    const deleteBtn = $('[data-user-delete]', root);
    deleteBtn.addEventListener('click', () => {
      const id = u.id;
      confirmAction({
        title: 'Excluir conta permanentemente',
        text: 'Excluir ' + u.name + ' (@' + u.username + ')? A conta, sessões e giros forçados serão removidos e não há como desfazer.',
        confirmLabel: 'Excluir definitivamente',
        danger: true,
        onCancel: () => openUserModal(id),
        onConfirm: async () => {
          await api('/api/admin/users/' + encodeURIComponent(id), { method: 'DELETE' });
          delete state.userCache[id];
          state.users = state.users.filter((x) => x.id !== id);
          state.realUsers = null;
          toast('Conta de ' + u.name + ' excluída.', 'success');
          if (state.tab === 'users') { loadUsers({ silent: true }); }
          loadOverview({ silent: true });
          loadForcedTargets();
        }
      });
    });
  }

  async function ensureRealUsers(force) {
    if (state.realUsers && !force) return state.realUsers;
    const data = await api('/api/admin/users?filter=real');
    state.realUsers = (data.users || []).filter((u) => !u.isBot && !u.banned);
    (data.users || []).forEach((u) => { state.userCache[u.id] = u; });
    return state.realUsers;
  }

  async function loadForcedTargets() {
    const sel = $('#forcedTarget');
    if (!sel) return;
    try {
      const list = await ensureRealUsers();
      const cur = sel.value || 'all';
      sel.innerHTML = '<option value="all">Todos os jogadores</option>' + list.map((u) =>
        '<option value="' + esc(u.id) + '">' + esc((u.avatar || '🙂') + ' ' + u.name + ' (@' + u.username + ')') + '</option>'
      ).join('');
      if (Array.from(sel.options).some((o) => o.value === cur)) sel.value = cur;
      else sel.value = 'all';
    } catch (err) {
      if (err && err.status !== 401) { /* mantém apenas "Todos" */ }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                             */
  /* ------------------------------------------------------------------ */

  function eventStatusInfo(ev) {
    if (ev.status === 'ended') return { label: 'Encerrado', cls: 'pill-purple' };
    if (ev.activeNow) return { label: 'Ativo', cls: 'pill-green' };
    if (ev.status === 'scheduled') return { label: 'Agendado', cls: 'pill-blue' };
    if (ev.status === 'active') return { label: 'Ativo', cls: 'pill-green' };
    return { label: 'Rascunho', cls: '' };
  }

  function renderEvents() {
    const root = $('#eventsList');
    if (!root) return;
    const events = (state.overview && state.overview.events) || [];
    if (!events.length) {
      root.innerHTML = '<div class="card">' + emptyHtml('🎉', 'Nenhum evento cadastrado. Crie o primeiro para engajar os jogadores!') + '</div>';
      return;
    }
    root.innerHTML = events.map((ev) => {
      const st = eventStatusInfo(ev);
      const isProgress = ev.type === 'progress';
      const isBar = ev.type === 'bar';
      const typeLabel = isBar ? 'Barra de prêmios' : (isProgress ? 'Meta de progresso' : 'Torneio');
      const rows = ev.status === 'ended' && Array.isArray(ev.results) ? ev.results : (ev.leaderboard || []);
      const topRows = rows.slice(0, 5);
      const coinPrizes = Array.isArray(ev.prizeCoins) ? ev.prizeCoins : [0, 0, 0];
      const podium = (ev.prizes || []).slice(0, 3).map((p, i) => {
        const bits = [];
        if (p > 0) bits.push(fmt(p) + ' ' + unitLabel(ev.prizeType));
        if (Number(coinPrizes[i]) > 0) bits.push(fmt(coinPrizes[i]) + ' moedas');
        return bits.length ? (i + 1) + 'º ' + bits.join(' + ') : '';
      }).filter(Boolean).join(' · ');
      const metaStats =
        (isBar
          ? '<div class="event-stat"><span>Marcos</span><strong>' + fmt((ev.milestones || []).length) + ' prêmios</strong></div>' +
            '<div class="event-stat"><span>Meta final</span><strong>' + fmt(ev.goal) + ' pts</strong></div>'
          : (isProgress
            ? '<div class="event-stat"><span>Meta</span><strong>' + fmt(ev.goal) + ' pts</strong></div>' +
              '<div class="event-stat"><span>Prêmio</span><strong>+' + fmt(ev.rewardAmount) + ' ' + esc(rewardLabel(ev.rewardType)) + '</strong></div>'
            : '<div class="event-stat"><span>Pódio (' + esc(unitLabel(ev.prizeType)) + ')</span><strong>' + esc(podium || 'sem prêmios') + '</strong></div>'));
      const actions =
        '<button type="button" class="btn btn-ghost btn-small" data-ev-action="edit" data-ev-id="' + esc(ev.id) + '">✏️ Editar</button>' +
        (ev.status === 'draft' || ev.status === 'scheduled'
          ? '<button type="button" class="btn btn-success btn-small" data-ev-action="activate" data-ev-id="' + esc(ev.id) + '">▶️ Ativar agora</button>' : '') +
        (ev.status !== 'ended'
          ? '<button type="button" class="btn btn-ghost btn-small" data-ev-action="grant" data-ev-id="' + esc(ev.id) + '">➕ Dar pontos</button>' : '') +
        (ev.status === 'active'
          ? '<button type="button" class="btn btn-danger btn-small" data-ev-action="end" data-ev-id="' + esc(ev.id) + '">🏁 Encerrar e premiar</button>' : '') +
        (ev.status !== 'active'
          ? '<button type="button" class="btn btn-danger btn-small" data-ev-action="delete" data-ev-id="' + esc(ev.id) + '">🗑️ Excluir</button>' : '');
      const ladder = topRows.length
        ? '<div class="ladder"><div class="ladder-title">' + (ev.status === 'ended' ? 'Pódio final' : 'Ranking ao vivo (top 5)') + '</div>' +
            topRows.map((r, idx) => {
              const rank = r.rank || (idx + 1);
              const cls = rank === 1 ? ' is-first' : (rank === 2 ? ' is-second' : (rank === 3 ? ' is-third' : ''));
              const rBits = [];
              if (r.reward > 0) rBits.push('+' + fmt(r.reward) + ' ' + esc(rewardLabel(r.rewardType || ev.prizeType)));
              if (r.rewardCoins > 0) rBits.push('+' + fmt(r.rewardCoins) + ' moedas');
              const reward = rBits.length ? '<span class="result-reward">' + rBits.join(' + ') + '</span>' : '';
              return '<div class="result-row' + cls + '">' +
                '<span class="result-rank">' + rank + '</span>' +
                '<span class="result-name">' + esc((r.avatar ? r.avatar + ' ' : '') + (r.name || 'Jogador')) + '</span>' +
                '<span class="result-points">' + fmt(r.points) + ' pts</span>' +
                reward +
              '</div>';
            }).join('') + '</div>'
        : '';
      return '<div class="card event-card" data-event-card="' + esc(ev.id) + '">' +
        '<div class="event-top">' +
          '<span class="event-emoji" style="box-shadow: inset 0 0 0 1px ' + esc(ev.color || '#ffb347') + '55">' + esc(ev.emoji || '🎉') + '</span>' +
          '<div class="event-title">' +
            '<h3>' + esc(ev.name) + ' <span class="pill ' + st.cls + '">' + esc(st.label) + '</span> <span class="pill">' + esc(typeLabel) + '</span></h3>' +
            (ev.description ? '<p class="event-desc">' + esc(ev.description) + '</p>' : '') +
            '<div class="event-meta">' +
              '<span>Período: <strong>' + esc(ev.startsAt ? fmtDate(ev.startsAt) : 'início livre') + '</strong> até <strong>' + esc(ev.endsAt ? fmtDate(ev.endsAt) : 'sem término') + '</strong></span>' +
              (ev.createdBy ? '<span>Criado por <strong>' + esc(ev.createdBy) + '</strong></span>' : '') +
              (ev.endedAt ? '<span>Encerrado em <strong>' + esc(fmtDate(ev.endedAt)) + '</strong></span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="event-stats">' +
          '<div class="event-stat"><span>Participantes</span><strong>' + fmt(ev.participants) + '</strong></div>' +
          metaStats +
          '<div class="event-stat"><span>Pontos por aposta</span><strong>x' + esc(ev.rate) + (isProgress ? '' : ' (top 3)') + '</strong></div>' +
          '<div class="event-stat"><span>Início</span><strong>' + esc(ev.startsAt ? fmtDate(ev.startsAt) : 'ao ativar') + '</strong></div>' +
          '<div class="event-stat"><span>Término</span><strong>' + esc(ev.endsAt ? fmtDate(ev.endsAt) : 'sem término') + '</strong></div>' +
        '</div>' +
        ladder +
        '<div class="event-actions">' + actions + '</div>' +
      '</div>';
    }).join('');
  }

  function eventFromForm(root) {
    const val = (name) => root.querySelector('[name="' + name + '"]');
    const name = val('name').value.trim();
    const description = val('description').value.trim();
    const emoji = val('emoji').value.trim() || '🎉';
    const type = val('type').value;
    const color = val('color').value;
    const rate = Number(val('rate').value);
    const startsRaw = val('startsAt').value;
    const endsRaw = val('endsAt').value;
    const startsAt = fromLocalInput(startsRaw);
    const endsAt = fromLocalInput(endsRaw);
    if (name.length < 2 || name.length > 40) throw new Error('O nome do evento precisa ter entre 2 e 40 caracteres.');
    if (description.length > 200) throw new Error('A descrição pode ter no máximo 200 caracteres.');
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error('Cor inválida.');
    if (!Number.isFinite(rate) || rate < 0.1 || rate > 100) throw new Error('O multiplicador deve estar entre 0,1 e 100.');
    if (startsRaw && startsAt == null) throw new Error('Data de início inválida.');
    if (endsRaw && endsAt == null) throw new Error('Data de término inválida.');
    if (startsAt != null && endsAt != null && endsAt <= startsAt) throw new Error('O término precisa ser depois do início.');
    const payload = { name: name, description: description, emoji: emoji, type: type, color: color, rate: rate, startsAt: startsAt, endsAt: endsAt };
    if (type === 'progress') {
      const goal = Number(val('goal').value);
      const rewardAmount = Number(val('rewardAmount').value);
      if (!Number.isInteger(goal) || goal < 1) throw new Error('A meta deve ser um número inteiro maior que zero.');
      if (!Number.isInteger(rewardAmount) || rewardAmount < 1) throw new Error('A quantidade do prêmio deve ser um inteiro maior que zero.');
      payload.goal = goal;
      payload.rewardType = val('rewardType').value;
      payload.rewardAmount = rewardAmount;
    } else if (type === 'bar') {
      const raw = String(val('milestones').value || '').trim();
      const milestones = [];
      if (raw) {
        raw.split(/\r?\n/).forEach((line, idx) => {
          const txt = line.trim();
          if (!txt) return;
          const parts = txt.split('|').map((p) => p.trim());
          const points = Number(parts[0]);
          if (!Number.isInteger(points) || points < 1) throw new Error('Marco ' + (idx + 1) + ': os pontos precisam ser um inteiro maior que zero.');
          const num = (i) => { const n = Number(parts[i] || 0); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
          milestones.push({ points: points, emoji: parts[1] || '🎁', label: parts[2] || '', spins: num(3), coins: num(4), cards: num(5), shields: num(6) });
        });
      }
      if (milestones.length > 20) throw new Error('A barra pode ter no máximo 20 marcos.');
      payload.milestones = milestones;
    } else {
      const prizes = ['prize0', 'prize1', 'prize2'].map((n) => Number(val(n).value));
      if (prizes.some((p) => !Number.isInteger(p) || p < 0)) throw new Error('Os prêmios do pódio devem ser inteiros não negativos.');
      if (prizes.every((p) => p === 0)) throw new Error('Defina ao menos um prêmio maior que zero para o pódio.');
      const prizeCoins = ['prizeCoin0', 'prizeCoin1', 'prizeCoin2'].map((n) => Number(val(n).value || 0));
      if (prizeCoins.some((p) => !Number.isInteger(p) || p < 0)) throw new Error('As moedas do pódio devem ser inteiros não negativos.');
      payload.prizeType = val('prizeType').value;
      payload.prizes = prizes;
      payload.prizeCoins = prizeCoins;
    }
    return payload;
  }

  function openEventModal(ev) {
    const isEdit = !!ev;
    const e = ev || {
      name: '', description: '', emoji: '🎉', type: 'progress', goal: 100, rate: 1,
      rewardType: 'spins', rewardAmount: 10, prizeType: 'spins', prizes: [300, 150, 80], prizeCoins: [50000, 25000, 10000],
      milestones: [], color: '#ffb347', startsAt: null, endsAt: null
    };
    const prizes = (e.prizes && e.prizes.length ? e.prizes : [0, 0, 0]).slice();
    while (prizes.length < 3) prizes.push(0);
    const prizeCoins = (e.prizeCoins && e.prizeCoins.length ? e.prizeCoins : [0, 0, 0]).slice();
    while (prizeCoins.length < 3) prizeCoins.push(0);
    const msText = (e.milestones || []).map((m) =>
      [m.points, m.emoji || '🎁', m.label || '', m.spins || 0, m.coins || 0, m.cards || 0, m.shields || 0].join(' | ')
    ).join('\n');
    const rewardTypeOptions = [['spins', 'Giros'], ['coins', 'Moedas'], ['shield', 'Escudo']].map(([v, l]) =>
      '<option value="' + v + '"' + (e.rewardType === v ? ' selected' : '') + '>' + l + '</option>').join('');
    const prizeTypeOptions = [['coins', 'Moedas'], ['spins', 'Giros'], ['shield', 'Escudo']].map(([v, l]) =>
      '<option value="' + v + '"' + (e.prizeType === v ? ' selected' : '') + '>' + l + '</option>').join('');

    const body =
      '<form id="eventForm" class="stack" novalidate>' +
        '<div id="eventFormError" class="form-error" hidden></div>' +
        '<div class="form-grid">' +
          '<label class="field span-2"><span>Nome do evento <small>2 a 40 caracteres</small></span><input name="name" type="text" maxlength="40" value="' + esc(e.name) + '" placeholder="Ex.: Corrida das Estrelas" required autofocus></label>' +
          '<label class="field"><span>Ícone</span><input name="emoji" type="text" maxlength="8" value="' + esc(e.emoji || '🎉') + '" style="text-align:center;font-size:18px"></label>' +
          '<label class="field"><span>Cor</span><input name="color" type="color" value="' + esc(e.color || '#ffb347') + '"></label>' +
          '<label class="field span-2"><span>Descrição <small>opcional, até 200 caracteres</small></span><textarea name="description" rows="2" maxlength="200" placeholder="Explique como o evento funciona…">' + esc(e.description || '') + '</textarea></label>' +
          '<label class="field"><span>Tipo de evento</span><select name="type"><option value="bar"' + (e.type === 'bar' ? ' selected' : '') + '>Barra de prêmios (estilo Coin Master, vários marcos)</option><option value="progress"' + (e.type === 'progress' ? ' selected' : '') + '>Meta de progresso (resgate individual)</option><option value="tournament"' + (e.type === 'tournament' ? ' selected' : '') + '>Torneio (pódio premiado no encerramento)</option></select></label>' +
          '<label class="field"><span>Multiplicador de pontos (rate)</span><input name="rate" type="number" min="0.1" max="100" step="0.1" value="' + esc(e.rate || 1) + '" required><small>Barra: 1/2/10 pts fixos do símbolo 🎪. Torneio: bet × rate. Meta: rate × aposta.</small></label>' +
        '</div>' +
        '<div class="modal-section" id="evBarGroup"' + (e.type === 'bar' ? '' : ' hidden') + '>' +
          '<h3>🎪 Barra de prêmios — marcos</h3>' +
          '<label class="field"><span>Um marco por linha <small>pontos | emoji | nome | giros | moedas | cartas | escudos</small></span>' +
            '<textarea name="milestones" rows="6" placeholder="5 | ⚡ | Giros grátis | 10 | 0 | 0 | 0&#10;20 | 🪙 | Saco de moedas | 0 | 5000 | 0 | 0&#10;50 | 🎁 | Baú com cartas | 0 | 0 | 2 | 0">' + esc(msText) + '</textarea></label>' +
          '<div class="card-sub">Se deixar em branco, o servidor cria os 9 marcos padrão (5 a 220 pts). O símbolo 🎪 dá 1 pt (1 igual), 2 pts (2 iguais) ou 10 pts × aposta (3 iguais). Os jogadores resgatam cada marco na ordem ao atingir os pontos.</div>' +
        '</div>' +
        '<div class="modal-section" id="evProgressGroup"' + (e.type === 'progress' ? '' : ' hidden') + '>' +
          '<h3>🎯 Meta de progresso</h3>' +
          '<div class="form-grid">' +
            '<label class="field"><span>Pontos necessários (meta)</span><input name="goal" type="number" min="1" max="100000000" step="1" value="' + esc(e.goal || 100) + '"></label>' +
            '<label class="field"><span>Tipo de prêmio</span><select name="rewardType">' + rewardTypeOptions + '</select></label>' +
            '<label class="field"><span>Quantidade do prêmio</span><input name="rewardAmount" type="number" min="1" max="100000000" step="1" value="' + esc(e.rewardAmount || 10) + '"></label>' +
          '</div>' +
          '<div class="card-sub">Cada jogador que atingir a meta pode resgatar o prêmio uma vez enquanto o evento estiver ativo.</div>' +
        '</div>' +
        '<div class="modal-section" id="evTourneyGroup"' + (e.type === 'tournament' ? '' : ' hidden') + '>' +
          '<h3>🏆 Torneio — pódio</h3>' +
          '<div class="form-grid">' +
            '<label class="field"><span>Tipo de prêmio</span><select name="prizeType">' + prizeTypeOptions + '</select></label>' +
            '<div></div>' +
            ['1º lugar', '2º lugar', '3º lugar'].map((label, i) =>
              '<label class="field"><span>' + label + ' — ' + esc(unitLabel(e.prizeType)) + '</span><input name="prize' + i + '" type="number" min="0" max="100000000" step="1" value="' + esc(prizes[i] || 0) + '"></label>'
            ).join('') +
            ['1º lugar', '2º lugar', '3º lugar'].map((label, i) =>
              '<label class="field"><span>' + label + ' — moedas extras</span><input name="prizeCoin' + i + '" type="number" min="0" max="100000000" step="1" value="' + esc(prizeCoins[i] || 0) + '"></label>'
            ).join('') +
          '</div>' +
          '<div class="card-sub">Os três primeiros do ranking recebem os prêmios (e moedas extras, se definidas) automaticamente quando o evento for encerrado. Use 0 para não premiar uma posição.</div>' +
        '</div>' +
        '<div class="modal-section">' +
          '<h3>🗓️ Período <small>horário do seu dispositivo</small></h3>' +
          '<div class="form-grid">' +
            '<label class="field"><span>Início <small>vazio = ao ativar</small></span><input name="startsAt" type="datetime-local" value="' + esc(toLocalInput(e.startsAt)) + '"></label>' +
            '<label class="field"><span>Término <small>vazio = sem término</small></span><input name="endsAt" type="datetime-local" value="' + esc(toLocalInput(e.endsAt)) + '"></label>' +
          '</div>' +
          '<div class="card-sub">Ao agendar, o início precisa estar no futuro. Ao ativar agora, o início é ajustado para este momento. Eventos sem término só encerram manualmente.</div>' +
        '</div>' +
      '</form>';

    const footer = '<button type="button" class="btn btn-ghost" data-close>Cancelar</button>' +
      (isEdit
        ? '<button type="button" class="btn btn-gold" id="evSaveEdit">💾 Salvar alterações</button>'
        : '<button type="button" class="btn btn-ghost" data-ev-create="draft">📝 Salvar rascunho</button>' +
          '<button type="button" class="btn btn-ghost" data-ev-create="schedule">🗓️ Agendar</button>' +
          '<button type="button" class="btn btn-gold" data-ev-create="activate">🚀 Criar e ativar</button>');

    const html = modalFrame({
      size: 'lg',
      ariaLabel: isEdit ? 'Editar evento' : 'Novo evento',
      title: isEdit ? '✏️ Editar evento' : '🎉 Novo evento',
      sub: isEdit ? 'Alterações afetam o evento já existente.' : 'Escolha entre barra de prêmios, meta de progresso ou torneio com pódio.',
      body: body,
      footer: footer
    });
    showModal(html);
    const form = $('#eventForm');
    const errEl = $('#eventFormError');
    const typeSel = form.querySelector('[name="type"]');
    typeSel.addEventListener('change', () => {
      $('#evBarGroup').hidden = typeSel.value !== 'bar';
      $('#evProgressGroup').hidden = typeSel.value !== 'progress';
      $('#evTourneyGroup').hidden = typeSel.value !== 'tournament';
    });

    async function submit(actionOrNull) {
      errEl.hidden = true;
      let payload;
      try { payload = eventFromForm(form); } catch (err) { errEl.textContent = err.message; errEl.hidden = false; return; }
      const buttons = $$('button', $('#modalRoot'));
      buttons.forEach((b) => { if (b.id === 'evSaveEdit' || b.dataset.evCreate) b.disabled = true; });
      try {
        if (isEdit) {
          await api('/api/admin/events/' + encodeURIComponent(ev.id), { method: 'PATCH', body: payload });
          toast('Evento atualizado.', 'success');
        } else {
          payload.action = actionOrNull || 'draft';
          const data = await api('/api/admin/events', { method: 'POST', body: payload });
          const labels = { draft: 'Rascunho salvo.', schedule: 'Evento agendado.', activate: 'Evento criado e ativado!' };
          toast(labels[payload.action] || 'Evento criado.', 'success');
          if (data && data.event) state.userCache = state.userCache;
        }
        closeModal();
        await loadOverview({ silent: true });
      } catch (err) {
        if (err && err.status !== 401) {
          errEl.textContent = err.message || 'Não foi possível salvar o evento.';
          errEl.hidden = false;
          toast(err.message || 'Não foi possível salvar o evento.', 'error');
        }
        buttons.forEach((b) => { if (b.id === 'evSaveEdit' || b.dataset.evCreate) b.disabled = false; });
      }
    }

    if (isEdit) {
      $('#evSaveEdit').addEventListener('click', () => submit(null));
    } else {
      $$('[data-ev-create]').forEach((b) => b.addEventListener('click', () => submit(b.dataset.evCreate)));
    }
  }

  async function openGrantPointsModal(ev) {
    let list = [];
    try { list = await ensureRealUsers(); } catch (err) { list = []; }
    const targetOptions = '<option value="all">Todos os jogadores elegíveis</option>' + list.map((u) =>
      '<option value="' + esc(u.id) + '">' + esc((u.avatar || '🙂') + ' ' + u.name + ' (@' + u.username + ')') + '</option>'
    ).join('');
    const body =
      '<form id="evGrantForm" class="stack" novalidate>' +
        '<div class="form-note">Os pontos entram direto na pontuação do evento "' + esc(ev.name) + '". No torneio, isso altera o ranking ao vivo; na meta, aproxima o jogador do resgate.</div>' +
        '<label class="field"><span>Jogador</span><select name="target">' + targetOptions + '</select></label>' +
        '<label class="field"><span>Pontos a adicionar</span><input name="points" type="number" min="1" max="100000000" step="1" value="10" required></label>' +
        '<div class="form-actions"><button type="submit" class="btn btn-gold">➕ Adicionar pontos</button></div>' +
      '</form>';
    showModal(modalFrame({
      ariaLabel: 'Dar pontos no evento',
      title: '➕ Dar pontos — ' + esc(ev.emoji || '🎉') + ' ' + esc(ev.name),
      sub: 'Distribua pontos extras manualmente.',
      body: body
    }));
    const form = $('#evGrantForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const points = Number(form.querySelector('[name="points"]').value);
      const target = form.querySelector('[name="target"]').value;
      if (!Number.isInteger(points) || points < 1) { toast('Informe uma quantidade de pontos maior que zero.', 'error'); return; }
      btn.disabled = true; btn.textContent = 'Distribuindo…';
      try {
        const res = await api('/api/admin/events/' + encodeURIComponent(ev.id) + '/grant', {
          method: 'POST', body: { userId: target === 'all' ? null : target, points: points }
        });
        toast('+' + fmt(points) + ' ponto(s) para ' + fmt(res.recipients) + ' jogador(es).', 'success');
        closeModal();
        await loadOverview({ silent: true });
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível distribuir os pontos.', 'error');
        btn.disabled = false; btn.textContent = '➕ Adicionar pontos';
      }
    });
  }

  async function handleEventAction(action, evId, btn) {
    const ev = ((state.overview && state.overview.events) || []).find((x) => x.id === evId);
    if (!ev) { toast('Evento não encontrado. Atualize a página.', 'error'); return; }
    if (action === 'edit') { openEventModal(ev); return; }
    if (action === 'grant') { openGrantPointsModal(ev); return; }
    if (action === 'activate') {
      confirmAction({
        title: 'Ativar evento',
        text: 'Ativar "' + ev.name + '" agora? O evento começa imediatamente e passa a valer para todos os jogadores.',
        confirmLabel: 'Ativar evento',
        onConfirm: async () => {
          await api('/api/admin/events/' + encodeURIComponent(ev.id) + '/activate', { method: 'POST', body: {} });
          toast('Evento "' + ev.name + '" ativado.', 'success');
          await loadOverview({ silent: true });
        }
      });
      return;
    }
    if (action === 'end') {
      confirmAction({
        title: 'Encerrar evento',
        text: 'Encerrar "' + ev.name + '" agora? No torneio, os prêmios do pódio são creditados imediatamente e não há como reabrir.',
        confirmLabel: 'Encerrar e premiar',
        danger: true,
        onConfirm: async () => {
          const res = await api('/api/admin/events/' + encodeURIComponent(ev.id) + '/end', { method: 'POST', body: {} });
          const winners = res && res.settlement && res.settlement.winners ? res.settlement.winners.length : 0;
          toast('Evento encerrado.' + (winners ? ' ' + winners + ' vencedor(es) premiado(s).' : ''), 'success');
          await loadOverview({ silent: true });
        }
      });
      return;
    }
    if (action === 'delete') {
      confirmAction({
        title: 'Excluir evento',
        text: 'Excluir "' + ev.name + '"? O histórico de pontuação deste evento será perdido.',
        confirmLabel: 'Excluir evento',
        danger: true,
        onConfirm: async () => {
          await api('/api/admin/events/' + encodeURIComponent(ev.id), { method: 'DELETE' });
          toast('Evento excluído.', 'success');
          await loadOverview({ silent: true });
        }
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Roleta / giros forçados                                             */
  /* ------------------------------------------------------------------ */

  function populateSymbolSelects() {
    const symbols = symbolsList();
    const defaults = ['coin', 'hammer', 'pig'];
    [0, 1, 2].forEach((i) => {
      const sel = $('#forcedSym' + i);
      if (!sel) return;
      const prev = sel.value || sel.dataset.init || defaults[i];
      sel.innerHTML = symbols.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.emoji + ' ' + s.name) + '</option>').join('');
      sel.value = symbols.some((s) => s.id === prev) ? prev : symbols[0].id;
      sel.dataset.init = sel.value;
    });
  }

  function setupForcedForm() {
    const preset = $('#forcedPreset');
    if (preset && !preset.options.length) {
      preset.innerHTML = Object.keys(PRESETS).map((k) => '<option value="' + k + '">' + esc(PRESETS[k].label) + '</option>').join('') +
        '<option value="custom">🎛️ Personalizado (escolher 3 símbolos)</option>';
      preset.value = 'coin';
    }
    populateSymbolSelects();
    updateForcedPreview();
  }

  function updateForcedPreview() {
    const wrap = $('#forcedCustomWrap');
    const presetSel = $('#forcedPreset');
    const preview = $('#forcedPreview');
    if (!wrap || !presetSel || !preview) return;
    const isCustom = presetSel.value === 'custom';
    wrap.hidden = !isCustom;
    let ids;
    if (isCustom) ids = [0, 1, 2].map((i) => $('#forcedSym' + i).value || 'coin');
    else ids = (PRESETS[presetSel.value] || PRESETS.coin).symbols;
    preview.innerHTML = ids.map((id) => {
      const s = symbolInfo(id);
      return '<span class="reel-symbol" title="' + esc(s.name) + '">' + esc(s.emoji) + '</span>';
    }).join('');
  }

  function renderForced() {
    const root = $('#forcedList');
    if (!root) return;
    const list = (state.overview && state.overview.forcedSpins) || [];
    $('#forcedCountPill').textContent = fmt(list.length) + ' ativo(s)';
    if (!list.length) {
      root.innerHTML = emptyHtml('🎰', 'Nenhum giro forçado programado. Os resultados seguem a chance normal da roleta.');
      return;
    }
    root.innerHTML = list.map((f) => {
      const pct = f.initial > 0 ? Math.round((f.remaining / f.initial) * 100) : 0;
      const targetIsUser = !!f.userId;
      return '<div class="forced-card">' +
        '<div class="forced-top">' +
          '<div class="forced-symbols">' + symbolsHtml(f.symbols) + '</div>' +
          '<div class="forced-target">' + esc(f.userName) + (targetIsUser ? '' : ' <span class="pill pill-blue">Global</span>') + '</div>' +
          '<span class="pill pill-gold">' + fmt(f.remaining) + ' de ' + fmt(f.initial) + ' giro(s)</span>' +
        '</div>' +
        '<div class="progress' + (targetIsUser ? ' is-purple' : '') + '"><span style="width:' + pct + '%"></span></div>' +
        (f.note ? '<div class="forced-note">📝 ' + esc(f.note) + '</div>' : '') +
        '<div class="forced-top">' +
          '<span class="forced-note">Criado por ' + esc(f.createdBy || 'admin') + ' · ' + esc(timeAgo(f.createdAt)) + '</span>' +
          '<button type="button" class="btn btn-danger btn-small" style="margin-left:auto" data-forced-del="' + esc(f.id) + '">Remover</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function initForcedForm() {
    const form = $('#forcedForm');
    if (!form) return;
    $('#forcedPreset').addEventListener('change', updateForcedPreview);
    [0, 1, 2].forEach((i) => { const sel = $('#forcedSym' + i); if (sel) sel.addEventListener('change', updateForcedPreview); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const target = $('#forcedTarget').value || 'all';
      const preset = $('#forcedPreset').value;
      const count = Number($('#forcedCount').value);
      const note = $('#forcedNote').value.trim();
      if (!Number.isInteger(count) || count < 1 || count > 100) { toast('A quantidade de giros deve ser um inteiro de 1 a 100.', 'error'); return; }
      const body = { userId: target === 'all' ? null : target, preset: preset, count: count };
      if (preset === 'custom') body.symbols = [0, 1, 2].map((i) => $('#forcedSym' + i).value);
      if (note) body.note = note;
      btn.disabled = true; btn.textContent = 'Programando…';
      try {
        const data = await api('/api/admin/forced', { method: 'POST', body: body });
        toast('Giro forçado programado (' + data.forced.initial + 'x).', 'success');
        $('#forcedCount').value = '1';
        $('#forcedNote').value = '';
        await loadOverview({ silent: true });
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível programar o giro.', 'error');
      }
      btn.disabled = false; btn.textContent = '🎰 Programar giro';
    });
  }

  /* ------------------------------------------------------------------ */
  /* Transmissões e aviso                                                */
  /* ------------------------------------------------------------------ */

  function renderBroadcastRecent() {
    const root = $('#broadcastRecent');
    if (!root) return;
    const items = ((state.overview && state.overview.feed) || []).filter((f) => f.type === 'broadcast').slice(0, 10);
    root.innerHTML = items.length ? items.map((f) =>
      '<div class="feed-item">' +
        '<span class="feed-emoji">' + esc(f.icon || '📣') + '</span>' +
        '<div class="feed-text">' + esc(f.text || '') + '</div>' +
        '<span class="feed-time">' + esc(timeAgo(f.ts)) + '</span>' +
      '</div>'
    ).join('') : emptyHtml('📣', 'Nenhuma transmissão enviada ainda.');
  }

  function fillAnnouncementForm(cfg) {
    const a = (cfg && cfg.announcement) || { active: false, text: '' };
    const text = $('#annText');
    const active = $('#annActive');
    if (!text || !active) return;
    text.value = a.text || '';
    active.checked = !!a.active;
    state.announcementDirty = false;
    updateCounter($('#annCounter'), text.value, 240);
  }

  function updateCounter(el, value, max) {
    if (el) el.textContent = String((value || '').length) + '/' + max;
  }

  function initBroadcastForms() {
    const bcText = $('#bcText');
    const bcTitle = $('#bcTitle');
    const bcIcon = $('#bcIcon');
    $('#bcText').addEventListener('input', () => updateCounter($('#bcCounter'), bcText.value, 240));

    $('#broadcastForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const title = bcTitle.value.trim();
      const text = bcText.value.trim();
      if (title.length < 2) { toast('O título deve ter ao menos 2 caracteres.', 'error'); return; }
      if (!text) { toast('Escreva a mensagem da transmissão.', 'error'); return; }
      btn.disabled = true; btn.textContent = 'Transmitindo…';
      try {
        const data = await api('/api/admin/broadcast', { method: 'POST', body: { icon: bcIcon.value.trim() || '📣', title: title, text: text } });
        toast('Transmissão enviada para ' + fmt(data.recipients) + ' jogador(es).', 'success');
        bcTitle.value = ''; bcText.value = '';
        updateCounter($('#bcCounter'), '', 240);
        await loadOverview({ silent: true });
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível enviar a transmissão.', 'error');
      }
      btn.disabled = false; btn.textContent = '📣 Transmitir para todos';
    });

    const annText = $('#annText');
    const annActive = $('#annActive');
    const markAnnDirty = () => {
      state.announcementDirty = true;
      updateCounter($('#annCounter'), annText.value, 240);
    };
    annText.addEventListener('input', markAnnDirty);
    annActive.addEventListener('change', () => { state.announcementDirty = true; });

    $('#announcementForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const text = annText.value.trim();
      const active = annActive.checked;
      if (active && !text) { toast('Escreva o texto do aviso antes de ativá-lo.', 'error'); return; }
      btn.disabled = true; btn.textContent = 'Salvando…';
      try {
        const data = await api('/api/admin/config', { method: 'PATCH', body: { announcement: { active: active, text: text } } });
        state.config = data.config;
        state.announcementDirty = false;
        fillAnnouncementForm(data.config);
        toast('Aviso do jogo atualizado.', 'success');
        await loadOverview({ silent: true });
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível salvar o aviso.', 'error');
      }
      btn.disabled = false; btn.textContent = 'Salvar aviso';
    });
  }

  /* ------------------------------------------------------------------ */
  /* Configurações                                                       */
  /* ------------------------------------------------------------------ */

  function updateConfigSavebar() {
    const bar = $('.config-savebar');
    const label = $('#configDirty');
    if (!bar || !label) return;
    bar.classList.toggle('is-dirty', state.configDirty);
    label.textContent = state.configDirty ? '● Alterações não salvas' : 'Nenhuma alteração pendente';
  }

  function buildConfigForm(cfg) {
    if (!cfg) return;
    state.config = cfg;
    state.configBuilt = true;
    const root = $('#configFields');
    if (!root) return;

    const numField = (key, label, hint, opts) => {
      const o = opts || {};
      return '<label class="field"><span>' + esc(label) + '</span>' +
        '<input type="number" data-cfg="' + key + '"' + (o.pct ? ' data-pct="1"' : '') +
          ' value="' + esc(o.value != null ? o.value : cfg[key]) + '"' +
          (o.min != null ? ' min="' + o.min + '"' : '') + (o.max != null ? ' max="' + o.max + '"' : '') +
          ' step="' + (o.step || '1') + '" required>' +
        (hint ? '<small>' + esc(hint) + '</small>' : '') + '</label>';
    };
    const pctVal = (key) => Number((Number(cfg[key]) * 100).toFixed(2));
    const betOptions = (cfg.bets || []).map((b, i) => '<option value="' + i + '"' + (i === cfg.defaultBetIndex ? ' selected' : '') + '>' + i + ' — ' + fmt(b) + ' moedas</option>').join('');
    const symRows = (cfg.symbols || []).map((s) =>
      '<tr data-sym="' + esc(s.id) + '">' +
        '<td class="sym-id">' + esc(s.id) + '</td>' +
        '<td><input class="input sym-emoji" data-sym-field="emoji" type="text" maxlength="8" value="' + esc(s.emoji) + '" aria-label="Emoji de ' + esc(s.name) + '"></td>' +
        '<td><input class="input" data-sym-field="name" type="text" maxlength="24" value="' + esc(s.name) + '" aria-label="Nome de ' + esc(s.id) + '"></td>' +
        '<td><input class="input" data-sym-field="weight" type="number" min="0" max="1000" step="1" value="' + esc(s.weight) + '" aria-label="Peso de ' + esc(s.name) + '"></td>' +
        '<td><input class="input" data-sym-field="payout" type="number" min="0" max="1000000" step="1" value="' + esc(s.payout) + '" aria-label="Prêmio de ' + esc(s.name) + '"></td>' +
        '<td>' + (s.id === 'coin'
          ? '<input class="input" data-sym-field="pairPayout" type="number" min="0" max="1000000" step="1" value="' + esc(s.pairPayout) + '" aria-label="Prêmio de par de moedas">'
          : '<span class="muted">—</span>') + '</td>' +
        '<td class="sym-toggle"><input type="checkbox" data-sym-field="enabled"' + (s.enabled ? ' checked' : '') + ' aria-label="Ativar ' + esc(s.name) + '"></td>' +
      '</tr>'
    ).join('');

    root.innerHTML =
      '<div class="card config-section">' +
        '<div class="config-section-head"><span class="mini-ico">🏰</span><div><h3>Identidade e acesso</h3><p>Nome, visual e disponibilidade do reino.</p></div></div>' +
        '<div class="config-toggle-row">' +
          '<label class="switch-row is-danger"><input type="checkbox" data-cfg="maintenance"' + (cfg.maintenance ? ' checked' : '') + '><span class="switch-track"></span><span class="switch-label"><strong>Modo manutenção</strong><small>Bloqueia giros, construções, bônus e eventos para os jogadores.</small></span></label>' +
          '<label class="switch-row"><input type="checkbox" data-cfg="registrationOpen"' + (cfg.registrationOpen !== false ? ' checked' : '') + '><span class="switch-track"></span><span class="switch-label"><strong>Novos cadastros abertos</strong><small>Permite criar conta e entrar como convidado.</small></span></label>' +
        '</div>' +
        '<div class="config-grid cols-2">' +
          '<label class="field"><span>Nome do jogo <small>2 a 32 caracteres</small></span><input type="text" data-cfg="gameName" maxlength="32" value="' + esc(cfg.gameName) + '" required></label>' +
          '<label class="field"><span>Cor de destaque</span><div style="display:flex;gap:8px;align-items:center"><input type="color" data-cfg="accentColor" value="' + esc(cfg.accentColor) + '" style="width:64px;flex:none"><span class="card-sub">Usada em botões e detalhes do jogo.</span></div></label>' +
          '<label class="field span-2"><span>Frase de destaque <small>até 90 caracteres</small></span><input type="text" data-cfg="tagline" maxlength="90" value="' + esc(cfg.tagline || '') + '"></label>' +
          '<label class="field span-2"><span>Mensagem de manutenção <small>até 220 caracteres</small></span><input type="text" data-cfg="maintenanceMessage" maxlength="220" value="' + esc(cfg.maintenanceMessage || '') + '" required></label>' +
        '</div>' +
      '</div>' +
      '<div class="card config-section">' +
        '<div class="config-section-head"><span class="mini-ico">🪙</span><div><h3>Economia e giros</h3><p>Valores iniciais, recarga, bônus diário e custo das construções.</p></div></div>' +
        '<div class="config-grid">' +
          numField('initialCoins', 'Moedas iniciais', 'Saldo ao criar a conta.', { min: 0, max: 1000000000 }) +
          numField('initialSpins', 'Giros iniciais', 'Quantidade ao criar a conta.', { min: 0, max: 1000000 }) +
          numField('initialShields', 'Escudos iniciais', 'Não pode passar do máximo.', { min: 0, max: 20 }) +
          numField('maxShields', 'Máximo de escudos', 'Limite de escudos por jogador.', { min: 1, max: 20 }) +
          numField('spinCap', 'Limite base de giros', 'Limite na Vila 1. Acima disso a recarga automática pausa.', { min: 1, max: 1000000 }) +
          numField('spinCapPerVillage', 'Giros extras por vila', 'Cada vila concluída soma isso ao limite de giros.', { min: 0, max: 1000 }) +
          numField('tripleEverySpins', 'Trinca do evento a cada N giros', '0 desliga. Ao chegar em N, o próximo giro força 3x 🎪 (10 pts × aposta). O contador zera.', { min: 0, max: 1000000 }) +
          numField('spinRegenSeconds', 'Recarga de 1 giro (segundos)', 'Ex.: 60 = 1 giro por minuto. Use 0 para desativar a recarga.', { min: 0, max: 86400 }) +
          numField('dailyBonusCoins', 'Bônus diário — moedas', 'Prêmio do check-in diário.', { min: 0, max: 1000000000 }) +
          numField('dailyBonusSpins', 'Bônus diário — giros', 'Prêmio do check-in diário.', { min: 0, max: 100000 }) +
          numField('itemBaseCost', 'Custo base da construção', 'Primeiro item da vila.', { min: 1, max: 1000000000 }) +
          numField('itemCostGrowth', 'Crescimento do custo', 'Fator por item. Ex.: 1,35 = +35% a cada item.', { min: 1.01, max: 5, step: '0.01' }) +
          numField('villageCompleteCoins', 'Bônus por concluir vila — moedas', 'Pago ao construir o 5º item.', { min: 0, max: 1000000000 }) +
          numField('villageCompleteStars', 'Bônus por concluir vila — estrelas', 'Estrelas ganhas ao concluir a vila.', { min: 0, max: 1000000 }) +
        '</div>' +
      '</div>' +
      '<div class="card config-section">' +
        '<div class="config-section-head"><span class="mini-ico">⚔️</span><div><h3>Ataque, invasão, pet e apostas</h3><p>As ações de ataque e invasão são minigames interativos: a base é multiplicada pela aposta e pelo multiplicador global; o escudo reduz o ataque pela metade e o tigre dobra o ataque.</p></div></div>' +
        '<div class="config-grid">' +
          numField('attackBaseReward', 'Ataque: base (x aposta)', 'Recompensa base do ataque antes dos multiplicadores do minigame.', { min: 0, max: 10000, step: '0.5' }) +
          numField('raidBaseReward', 'Invasão: base (x aposta)', 'Recompensa base da invasão antes dos multiplicadores do minigame.', { min: 0, max: 10000, step: '0.5' }) +
          numField('tigerMultiplier', 'Pet Tigre: multiplicador', 'Multiplicador do ataque quando o tigre está ativo.', { min: 1, max: 20, step: '0.1' }) +
          numField('lokiCooldownHours', 'Roda de Loki: recarga (horas)', 'Tempo entre giros grátis da Roda de Loki.', { min: 0, max: 168, step: '0.5' }) +
          numField('payoutMultiplier', 'Multiplicador global de prêmios', '1 = normal; 2 = dobra todos os prêmios da roleta e das ações.', { min: 0.1, max: 20, step: '0.05' }) +
          '<label class="field"><span>Aposta padrão</span><select data-cfg="defaultBetIndex" id="defaultBetSelect">' + betOptions + '</select><small>Opção pré-selecionada para novos jogadores.</small></label>' +
          '<label class="field span-2"><span>Lista de apostas <small>valores em moedas, separados por vírgula</small></span><input type="text" data-cfg="bets" id="betsInput" class="bets-input" value="' + esc((cfg.bets || []).join(', ')) + '" required><small>De 2 a 20 valores únicos, entre 1 e 1.000.000.000. A ordem é crescente.</small></label>' +
        '</div>' +
      '</div>' +
      '<div class="card config-section">' +
        '<div class="config-section-head"><span class="mini-ico">🎰</span><div><h3>Símbolos da roleta</h3><p>Peso define a chance (maior = mais frequente). Em 3 iguais: 🪙/💰/⚡ usam o Prêmio 3x; 🔨/🐷 abrem o minigame; 🛡️ dá 1 escudo independente do prêmio; 🎪 pontua no evento (1/2/10 pts × aposta, o Prêmio 3x não é usado). O par 🪙🪙 paga “Par”.</p></div></div>' +
        '<div style="overflow-x:auto">' +
          '<table class="sym-table"><thead><tr><th>Símbolo</th><th>Emoji</th><th>Nome</th><th>Peso (0–1000)</th><th>Prêmio 3x</th><th>Par (moedas)</th><th>Ativo</th></tr></thead><tbody>' + symRows + '</tbody></table>' +
        '</div>' +
        '<div class="card-sub" style="margin-top:8px">O prêmio de cada símbolo é multiplicado pela aposta e pelo multiplicador global. Mantenha ao menos um símbolo ativo com peso maior que zero.</div>' +
      '</div>';

    state.configDirty = false;
    updateConfigSavebar();

    root.oninput = (e) => {
      if (e.target && e.target.closest && e.target.closest('[data-cfg], [data-sym-field]')) {
        if (!state.configDirty) { state.configDirty = true; updateConfigSavebar(); }
      }
    };
    root.onchange = (e) => {
      if (e.target && e.target.closest && e.target.closest('[data-cfg], [data-sym-field]')) {
        if (!state.configDirty) { state.configDirty = true; updateConfigSavebar(); }
      }
      if (e.target && e.target.id === 'betsInput') syncBetOptions();
    };
    const betsInput = $('#betsInput');
    if (betsInput) {
      betsInput.addEventListener('input', () => {
        // Atualiza o seletor de aposta padrão em tempo real sem perder o índice escolhido.
        if (syncBetOptions()) { state.configDirty = true; updateConfigSavebar(); }
      });
    }
    populateSymbolSelects();
    updateForcedPreview();
  }

  function syncBetOptions() {
    const input = $('#betsInput');
    const sel = $('#defaultBetSelect');
    if (!input || !sel) return false;
    let prevIndex = sel.value === '' ? 0 : Number(sel.value);
    let prevValue = null;
    if (Array.isArray(state.config && state.config.bets) && state.config.bets[prevIndex] != null) prevValue = state.config.bets[prevIndex];
    const bets = input.value.split(/[;,\s]+/).map((s) => Number(s)).filter((n) => Number.isFinite(n) && n > 0);
    if (!bets.length) return false;
    let newIndex = prevIndex;
    if (prevValue != null) {
      const byValue = bets.indexOf(prevValue);
      if (byValue >= 0) newIndex = byValue;
    }
    if (newIndex >= bets.length) newIndex = bets.length - 1;
    sel.innerHTML = bets.map((b, i) => '<option value="' + i + '">' + i + ' — ' + fmt(b) + ' moedas</option>').join('');
    sel.value = String(newIndex);
    return true;
  }

  function collectConfig() {
    const root = $('#configFields');
    const el = (key) => root.querySelector('[data-cfg="' + key + '"]');
    const str = (key) => { const e = el(key); if (!e) throw new Error('Campo ausente: ' + key); return String(e.value); };
    const bool = (key) => { const e = el(key); return !!(e && e.checked); };
    const num = (key, label, opts) => {
      const e = el(key);
      const raw = e ? String(e.value).trim() : '';
      if (raw === '') throw new Error('Preencha o campo “' + label + '”.');
      const n = Number(raw);
      if (!Number.isFinite(n)) throw new Error('Valor inválido em “' + label + '”.');
      if (opts && opts.pct) return n / 100;
      return n;
    };
    const payload = {
      gameName: str('gameName').trim(),
      tagline: str('tagline').trim(),
      accentColor: str('accentColor'),
      maintenance: bool('maintenance'),
      maintenanceMessage: str('maintenanceMessage').trim(),
      registrationOpen: bool('registrationOpen'),
      initialCoins: num('initialCoins', 'Moedas iniciais'),
      initialSpins: num('initialSpins', 'Giros iniciais'),
      initialShields: num('initialShields', 'Escudos iniciais'),
      maxShields: num('maxShields', 'Máximo de escudos'),
      spinCap: num('spinCap', 'Limite base de giros'),
      spinCapPerVillage: num('spinCapPerVillage', 'Giros extras por vila'),
      tripleEverySpins: num('tripleEverySpins', 'Trinca do evento a cada N giros'),
      spinRegenSeconds: num('spinRegenSeconds', 'Recarga de 1 giro'),
      dailyBonusCoins: num('dailyBonusCoins', 'Bônus diário — moedas'),
      dailyBonusSpins: num('dailyBonusSpins', 'Bônus diário — giros'),
      itemBaseCost: num('itemBaseCost', 'Custo base da construção'),
      itemCostGrowth: num('itemCostGrowth', 'Crescimento do custo'),
      villageCompleteCoins: num('villageCompleteCoins', 'Bônus por concluir vila — moedas'),
      villageCompleteStars: num('villageCompleteStars', 'Bônus por concluir vila — estrelas'),
      attackBaseReward: num('attackBaseReward', 'Ataque: base'),
      raidBaseReward: num('raidBaseReward', 'Invasão: base'),
      tigerMultiplier: num('tigerMultiplier', 'Pet Tigre: multiplicador'),
      lokiCooldownHours: num('lokiCooldownHours', 'Roda de Loki: recarga'),
      payoutMultiplier: num('payoutMultiplier', 'Multiplicador global de prêmios'),
      defaultBetIndex: Number(str('defaultBetIndex'))
    };

    const betsRaw = str('bets').trim();
    if (!betsRaw) throw new Error('Informe a lista de apostas.');
    const bets = betsRaw.split(/[;,\s]+/).filter(Boolean).map(Number);
    if (bets.some((n) => !Number.isFinite(n))) throw new Error('A lista de apostas contém valores inválidos.');
    if (bets.length < 2 || bets.length > 20) throw new Error('A lista de apostas precisa ter entre 2 e 20 valores.');
    if (bets.some((n) => !Number.isInteger(n) || n < 1 || n > 1000000000)) throw new Error('As apostas devem ser inteiros entre 1 e 1.000.000.000.');
    if (new Set(bets).size !== bets.length) throw new Error('Não repita valores na lista de apostas.');
    payload.bets = bets.slice().sort((a, b) => a - b);
    if (!Number.isInteger(payload.defaultBetIndex) || payload.defaultBetIndex < 0 || payload.defaultBetIndex >= payload.bets.length) {
      throw new Error('Selecione uma aposta padrão válida para a lista informada.');
    }

    const symbols = [];
    $$('tr[data-sym]', root).forEach((tr) => {
      const id = tr.dataset.sym;
      const field = (name) => tr.querySelector('[data-sym-field="' + name + '"]');
      const emoji = field('emoji').value.trim();
      const name = field('name').value.trim();
      const weight = Number(field('weight').value);
      const payout = Number(field('payout').value);
      if (!emoji) throw new Error('Informe o emoji do símbolo "' + id + '".');
      if (!name) throw new Error('Informe o nome do símbolo "' + id + '".');
      if (!Number.isFinite(weight) || !Number.isInteger(weight) || weight < 0 || weight > 1000) throw new Error('Peso inválido para "' + name + '" (use inteiro de 0 a 1000).');
      if (!Number.isFinite(payout) || !Number.isInteger(payout) || payout < 0 || payout > 1000000) throw new Error('Prêmio inválido para "' + name + '" (use inteiro de 0 a 1.000.000).');
      const s = { id: id, emoji: emoji, name: name, weight: weight, payout: payout, enabled: field('enabled').checked };
      if (id === 'coin') {
        const pair = Number(field('pairPayout').value);
        if (!Number.isFinite(pair) || !Number.isInteger(pair) || pair < 0 || pair > 1000000) throw new Error('Prêmio de par inválido (use inteiro de 0 a 1.000.000).');
        s.pairPayout = pair;
      }
      symbols.push(s);
    });
    payload.symbols = symbols;
    return payload;
  }

  function initConfigForm() {
    const form = $('#configForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let payload;
      try { payload = collectConfig(); } catch (err) { toast(err.message, 'error'); return; }
      const btn = $('#configSubmit');
      btn.disabled = true; btn.textContent = 'Salvando…';
      try {
        const data = await api('/api/admin/config', { method: 'PATCH', body: payload });
        state.config = data.config;
        state.configDirty = false;
        toast(data.changed && data.changed.length ? 'Configurações salvas (' + data.changed.length + ' campo(s)).' : 'Nenhuma alteração para salvar.', 'success');
        buildConfigForm(data.config);
        await loadOverview({ silent: true });
        if (state.tab === 'spin') loadForcedTargets();
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível salvar as configurações.', 'error');
      }
      btn.disabled = false; btn.textContent = '💾 Salvar configurações';
    });
    $('#configReload').addEventListener('click', async () => {
      if (!state.configDirty) { toast('Nada para descartar.', 'info'); return; }
      state.configDirty = false;
      buildConfigForm(state.config);
      toast('Alterações descartadas.', 'info');
    });
  }

  function initPasswordForm() {
    const form = $('#passwordForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const current = $('#pwCurrent').value;
      const next = $('#pwNew').value;
      const confirm = $('#pwConfirm').value;
      if (next.length < 8 || next.length > 72) { toast('A nova senha deve ter entre 8 e 72 caracteres.', 'error'); return; }
      if (next !== confirm) { toast('A confirmação não coincide com a nova senha.', 'error'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = 'Alterando…';
      try {
        await api('/api/admin/password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
        form.reset();
        toast('Senha alterada. Outras sessões do painel foram encerradas.', 'success');
      } catch (err) {
        if (err && err.status !== 401) toast(err.message || 'Não foi possível alterar a senha.', 'error');
      }
      btn.disabled = false; btn.textContent = '🔒 Alterar senha';
    });
  }

  /* ------------------------------------------------------------------ */
  /* Auditoria                                                           */
  /* ------------------------------------------------------------------ */

  async function loadAudit(opts) {
    const o = opts || {};
    try {
      const data = await api('/api/admin/audit');
      state.audit = data.audit || [];
      renderAudit();
    } catch (err) {
      if (err && err.status === 401) return;
      if (!o.silent) { $('#auditList').innerHTML = emptyHtml('⚠️', 'Não foi possível carregar a auditoria.'); toast(err.message, 'error'); }
    }
  }

  function renderAudit() {
    const root = $('#auditList');
    if (!root) return;
    if (!state.audit.length) { root.innerHTML = emptyHtml('📜', 'Nenhuma ação registrada ainda.'); return; }
    root.innerHTML = state.audit.map((a) =>
      '<div class="audit-row">' +
        '<span class="audit-time">' + esc(fmtFull(a.ts)) + '</span>' +
        '<div class="audit-body">' +
          '<div class="audit-action">' + esc(a.action || 'Ação') + '</div>' +
          (a.details ? '<div class="audit-detail">' + esc(a.details) + '</div>' : '') +
          '<div class="audit-admin">por ' + esc(a.admin || 'sistema') + '</div>' +
        '</div>' +
      '</div>'
    ).join('');
  }

  /* ------------------------------------------------------------------ */
  /* Inicialização / eventos gerais                                      */
  /* ------------------------------------------------------------------ */

  async function enterApp() {
    $('#adminAuth').hidden = true;
    $('#adminShell').hidden = false;
    $('#adminName').textContent = (state.admin && state.admin.username) || 'admin';
    connectSSE();
    await loadOverview({ initial: true });
    loadForcedTargets();
    const initial = tabFromHash() || 'overview';
    switchTab(initial, { keepHash: false });
  }

  async function logout(force) {
    if (!force && state.token) {
      try { await api('/api/admin/logout', { method: 'POST', body: {}, noAuthRedirect: true }); } catch (e) {}
    }
    state.token = '';
    clearSession();
    closeSSE();
    closeModal();
    state.overview = null; state.config = null; state.configBuilt = false; state.configDirty = false;
    state.announcementDirty = false; state.users = []; state.userCache = {}; state.realUsers = null; state.audit = [];
    showAuth();
  }

  function refreshActive() {
    const btn = $('#refreshBtn');
    if (btn.disabled) return;
    btn.disabled = true; const old = btn.textContent; btn.textContent = 'Atualizando…';
    Promise.resolve()
      .then(() => loadOverview({ silent: false }))
      .then(() => {
        if (state.tab === 'users') return loadUsers();
        if (state.tab === 'audit') return loadAudit();
        if (state.tab === 'spin') return loadForcedTargets();
        return null;
      })
      .then(() => { toast('Dados atualizados.', 'info', 1800); })
      .catch((err) => { if (err && err.status !== 401) toast(err.message || 'Falha ao atualizar.', 'error'); })
      .finally(() => { btn.disabled = false; btn.textContent = old; });
  }

  function bindEvents() {
    // Login
    $('#authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = $('#authUser').value.trim();
      const password = $('#authPass').value;
      const errEl = $('#authError');
      errEl.hidden = true;
      if (!username || !password) { errEl.textContent = 'Informe usuário e senha.'; errEl.hidden = false; return; }
      const btn = $('#authSubmit');
      btn.disabled = true; btn.textContent = 'Entrando…';
      try {
        const data = await api('/api/admin/login', { method: 'POST', body: { username: username, password: password }, noAuthRedirect: true });
        state.token = data.token;
        state.admin = data.admin || { username: username };
        saveSession();
        $('#authPass').value = '';
        await enterApp();
      } catch (err) {
        errEl.textContent = err.message || 'Não foi possível entrar.';
        errEl.hidden = false;
        btn.disabled = false; btn.textContent = 'Entrar no painel';
      }
    });

    // Navegação
    $$('.side-link[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    document.addEventListener('click', (e) => {
      const goto = e.target.closest('[data-goto]');
      if (goto) { switchTab(goto.dataset.goto); }
    });
    $('#menuBtn').addEventListener('click', openSidebar);
    $('#sidebarClose').addEventListener('click', closeSidebar);
    $('#sidebarBackdrop').addEventListener('click', closeSidebar);
    window.addEventListener('hashchange', () => {
      if (!state.token) return;
      const t = tabFromHash();
      if (t && t !== state.tab) switchTab(t, { keepHash: true });
    });
    $('#logoutBtn').addEventListener('click', () => {
      confirmAction({
        title: 'Sair do painel',
        text: 'Encerrar a sessão administrativa neste dispositivo?',
        confirmLabel: 'Sair',
        onConfirm: async () => { await logout(); }
      });
    });
    $('#refreshBtn').addEventListener('click', refreshActive);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('#modalRoot').children.length) closeModal();
    });

    // Jogadores
    $('#userSearch').addEventListener('input', (e) => {
      state.usersQuery = e.target.value.trim();
      if (state.searchTimer) clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => { loadUsers(); }, 260);
    });
    $('#userFilters').addEventListener('click', (e) => {
      const chip = e.target.closest('.chip[data-filter]');
      if (!chip) return;
      state.usersFilter = chip.dataset.filter;
      $$('.chip', $('#userFilters')).forEach((c) => c.classList.toggle('is-active', c === chip));
      loadUsers();
    });
    $('#usersList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-user-open]');
      if (btn) openUserModal(btn.dataset.userOpen);
    });

    // Eventos
    $('#newEventBtn').addEventListener('click', () => openEventModal(null));
    $('#eventsList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ev-action]');
      if (!btn || btn.disabled) return;
      handleEventAction(btn.dataset.evAction, btn.dataset.evId, btn);
    });

    // Roleta
    initForcedForm();
    $('#forcedList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-forced-del]');
      if (!btn) return;
      const id = btn.dataset.forcedDel;
      const entry = ((state.overview && state.overview.forcedSpins) || []).find((f) => f.id === id);
      confirmAction({
        title: 'Remover giro forçado',
        text: 'Remover o giro programado' + (entry ? ' para ' + entry.userName : '') + '? Se ainda não foi usado, a roleta volta ao resultado normal.',
        confirmLabel: 'Remover',
        danger: true,
        onConfirm: async () => {
          await api('/api/admin/forced/' + encodeURIComponent(id), { method: 'DELETE' });
          toast('Giro forçado removido.', 'success');
          await loadOverview({ silent: true });
        }
      });
    });

    // Transmissões / aviso
    initBroadcastForms();

    // Configurações / senha
    initConfigForm();
    initPasswordForm();

    // Auditoria
    $('#auditRefresh').addEventListener('click', () => loadAudit());
  }

  async function init() {
    bindEvents();
    let savedToken = '';
    let savedAdmin = null;
    try {
      savedToken = localStorage.getItem(TOKEN_KEY) || '';
      savedAdmin = JSON.parse(localStorage.getItem(ADMIN_KEY) || 'null');
    } catch (e) {}
    if (savedToken) {
      state.token = savedToken;
      state.admin = savedAdmin || { username: 'admin' };
      await enterApp();
    } else {
      showAuth();
    }
  }

  init();
})();
