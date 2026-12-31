'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const PORT = 4400 + (process.pid % 400);
const BASE = 'http://127.0.0.1:' + PORT;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'reino-smoke-'));
const ADMIN_PASSWORD = 'admin123';
const NEW_ADMIN_PASSWORD = 'novaSenha123';
let passed = 0;
let logs = '';
let child = null;

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function ok(cond, msg) {
  if (!cond) throw new Error('FALHOU: ' + msg);
  passed++;
  console.log('  \x1b[32m✓\x1b[0m ' + msg);
}

function eq(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error('FALHOU: ' + msg + ' — esperado ' + JSON.stringify(expected) + ', recebido ' + JSON.stringify(actual));
  }
  passed++;
  console.log('  \x1b[32m✓\x1b[0m ' + msg);
}

async function request(method, pathname, opts) {
  const o = opts || {};
  const headers = Object.assign({}, o.headers || {});
  let body;
  if (o.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(o.body);
  }
  if (o.token) headers.Authorization = 'Bearer ' + o.token;
  const res = await fetch(BASE + pathname, { method: method, headers: headers, body: body });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch (err) {}
  return { status: res.status, ok: res.ok, data: data, text: text, headers: res.headers };
}

async function waitHealth(timeoutMs) {
  const limit = Date.now() + (timeoutMs || 10000);
  while (Date.now() < limit) {
    if (child && child.exitCode !== null) throw new Error('Servidor encerrou durante a inicialização.');
    try {
      const res = await fetch(BASE + '/api/health');
      if (res.ok) return;
    } catch (err) {}
    await sleep(100);
  }
  throw new Error('Servidor não respondeu em ' + BASE);
}

function startServer() {
  child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA_DIR,
      ADMIN_USER: 'admin', ADMIN_PASSWORD: ADMIN_PASSWORD
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', (d) => { logs += d.toString(); if (logs.length > 20000) logs = logs.slice(-12000); });
  child.stderr.on('data', (d) => { logs += d.toString(); if (logs.length > 20000) logs = logs.slice(-12000); });
  return child;
}

function stopServer() {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null) { child = null; return resolve(); }
    const c = child;
    const done = () => { child = null; resolve(); };
    c.once('exit', done);
    c.kill('SIGTERM');
    setTimeout(() => { try { c.kill('SIGKILL'); } catch (err) {} }, 2500).unref();
  });
}

async function readSse(url, wantedType, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 5000);
  try {
    const res = await fetch(BASE + url, { headers: { Accept: 'text/event-stream' }, signal: ctrl.signal });
    if (!res.ok) throw new Error('SSE respondeu HTTP ' + res.status);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const raw = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        for (const line of raw.split('\n')) {
          if (!line.startsWith('data:')) continue;
          try {
            const obj = JSON.parse(line.slice(5).trim());
            if (obj && obj.type === wantedType) return obj;
          } catch (err) {}
        }
      }
    }
  } catch (err) {
    if (err && err.name === 'AbortError') throw new Error('SSE: tempo esgotado esperando "' + wantedType + '".');
    throw err;
  } finally {
    clearTimeout(timer);
    try { ctrl.abort(); } catch (err) {}
  }
  throw new Error('SSE encerrado antes de receber "' + wantedType + '".');
}

async function run() {
  startServer();
  await waitHealth();
  console.log('\n\x1b[1m1. Arquivos estáticos e segurança\x1b[0m');

  let res = await fetch(BASE + '/');
  let text = await res.text();
  eq(res.status, 200, 'GET / serve o jogo');
  ok(text.includes('Reino da Sorte'), 'HTML do jogo contém o título');
  ok(String(res.headers.get('content-security-policy') || '').includes("default-src 'self'"), 'CSP presente na resposta');
  eq(res.headers.get('x-content-type-options'), 'nosniff', 'Cabeçalho nosniff presente');

  res = await fetch(BASE + '/admin');
  text = await res.text();
  eq(res.status, 200, 'GET /admin serve o painel');
  ok(text.includes('Painel do Reino') && text.includes('/admin.js'), 'HTML do painel correto');
  const adminCss = await fetch(BASE + '/admin.css');
  eq(adminCss.status, 200, 'admin.css disponível');
  ok(String(adminCss.headers.get('content-type')).includes('text/css'), 'admin.css com content-type correto');
  const adminJs = await fetch(BASE + '/admin.js');
  eq(adminJs.status, 200, 'admin.js disponível');
  ok((await adminJs.text()).includes('reino_admin_token'), 'admin.js servido');
  eq((await fetch(BASE + '/icon.svg')).status, 200, 'icon.svg disponível');
  eq((await fetch(BASE + '/manifest.webmanifest')).status, 200, 'manifest disponível');
  eq((await fetch(BASE + '/robots.txt')).status, 200, 'robots.txt disponível');
  eq((await fetch(BASE + '/nao-existe')).status, 404, 'arquivo inexistente retorna 404');
  eq((await fetch(BASE + '/../server.js')).status, 404, 'tentativa de path traversal é bloqueada');
  eq((await request('GET', '/api/admin/overview')).status, 401, 'rota admin exige autenticação');
  eq((await request('GET', '/api/game/state')).status, 401, 'rota de jogador exige autenticação');
  res = await request('GET', '/api/health');
  eq(res.status, 200, 'healthcheck responde');
  eq(res.data.players, 4, 'banco inicia com 4 bots');

  console.log('\n\x1b[1m2. Login administrativo e visão geral\x1b[0m');
  eq((await request('POST', '/api/admin/login', { body: { username: 'admin', password: 'errada' } })).status, 401, 'senha admin errada é rejeitada');
  res = await request('POST', '/api/admin/login', { body: { username: 'admin', password: ADMIN_PASSWORD } });
  eq(res.status, 200, 'login admin com credenciais padrão');
  ok(typeof res.data.token === 'string' && res.data.token.length >= 32, 'token admin emitido');
  eq(res.data.admin.username, 'admin', 'usuário admin retornado');
  let adminToken = res.data.token;

  res = await request('GET', '/api/admin/overview', { token: adminToken });
  eq(res.status, 200, 'overview carrega');
  let overview = res.data;
  eq(overview.stats.totalPlayers, 0, 'inicialmente nenhum jogador real');
  eq(overview.stats.totalBots, 4, '4 bots no total');
  eq(overview.events.length, 2, '2 eventos de demonstração criados');
  eq(overview.stats.activeEvents, 2, '2 eventos ativos');
  eq(overview.config.symbols.length, 7, '7 símbolos configurados');
  eq(overview.config.symbols.find((s) => s.id === 'coin').payout, 80, 'payout padrão de moedas é 80');
  ok(overview.config.symbols.some((s) => s.id === 'bag') && overview.config.symbols.some((s) => s.id === 'spins') && overview.config.symbols.some((s) => s.id === 'event'), 'símbolos bag, spins e event presentes');
  eq(overview.config.spinCap, 50, 'limite base de giros é 50');
  eq(overview.config.tripleEverySpins, 25, 'trinca do evento a cada 25 giros por padrão');
  ok(overview.events.some((e) => e.type === 'bar') && overview.events.some((e) => e.type === 'tournament'), 'eventos padrão são barra e torneio');
  eq(overview.tripleCounter.every, 25, 'overview expõe configuração do contador da trinca');
  eq(overview.tripleCounter.symbol, 'event', 'trinca forçada é do símbolo do evento');
  eq(overview.config.defaultBetIndex, 3, 'aposta padrão inicial é índice 3 (5 moedas)');
  ok(Array.isArray(overview.chart) && overview.chart.length === 7, 'gráfico de 7 dias presente');
  ok(Array.isArray(overview.feed) && overview.feed.length >= 1, 'feed inicial presente');
  eq((await request('GET', '/api/public/info')).data.registrationOpen, true, 'cadastros abertos inicialmente');

  console.log('\n\x1b[1m3. Cadastro, login e estado do jogador\x1b[0m');
  res = await request('POST', '/api/auth/register', { body: { username: 'teste_um', password: 'senha12345', name: 'Teste Um' } });
  eq(res.status, 200, 'cadastro do jogador 1');
  const t1 = res.data.token;
  const p1 = res.data.user;
  ok(p1.id.startsWith('u_'), 'ID de jogador gerado');
  res = await request('POST', '/api/auth/register', { body: { username: 'teste_dois', password: 'senha12345', name: 'Teste Dois' } });
  eq(res.status, 200, 'cadastro do jogador 2');
  let t2 = res.data.token;
  const p2 = res.data.user;
  eq((await request('POST', '/api/auth/register', { body: { username: 'teste_um', password: 'senha12345', name: 'Duplicado' } })).status, 409, 'usuário duplicado rejeitado');
  eq((await request('POST', '/api/auth/login', { body: { username: 'teste_um', password: 'errada' } })).status, 401, 'login com senha errada rejeitado');
  eq((await request('POST', '/api/auth/login', { body: { username: 'teste_um', password: 'senha12345' } })).status, 200, 'login com senha correta');
  res = await request('POST', '/api/auth/guest', { body: { name: 'Convidado Teste' } });
  eq(res.status, 200, 'entrada como convidado');
  const tg = res.data.token;
  const guest = res.data.user;
  eq(guest.isGuest, true, 'conta de convidado marcada');

  res = await request('GET', '/api/game/state', { token: t1 });
  eq(res.status, 200, 'estado do jogador 1 carrega');
  let st1 = res.data;
  eq(st1.user.coins, 5000, 'jogador começa com 5000 moedas');
  eq(st1.user.spins, 50, 'jogador começa com 50 giros');
  eq(st1.user.maxSpins, 50, 'limite inicial de giros é 50');
  eq(st1.user.shields, 1, 'jogador começa com 1 escudo');
  eq(st1.village.number, 1, 'jogador começa na vila 1');
  eq(st1.village.starsGoal, 30, 'vila exige 30 estrelas');
  ok(st1.village.builtCount === 0 && st1.village.builtSteps === 0 && Array.isArray(st1.village.items) && st1.village.items.every((it) => it.progress === 0), 'vila começa com 5 itens em 0/6');
  eq(st1.events.length, 2, 'jogador vê os 2 eventos ativos');
  eq(st1.config.symbols.length, 7, 'estado inclui configuração dos 7 símbolos');
  eq(st1.lokiWheel.length, 8, 'roda de Loki tem 8 segmentos');
  eq(st1.cardsCatalog.length, 12, 'catálogo de cartas tem 12 cartas');
  ok(st1.user.lokiAvailable === true, 'roda de Loki disponível no início');
  ok(st1.user.tigerActive === false, 'tigre começa desativado');
  ok(st1.leaderboard.some((r) => r.userId === p1.id), 'ranking inclui o próprio jogador');
  ok(st1.serverTime > 0, 'estado inclui horário do servidor');

  console.log('\n\x1b[1m4. SSE e transmissão\x1b[0m');
  const hello = await readSse('/api/stream?token=' + encodeURIComponent(t1), 'hello');
  ok(typeof hello.online === 'number' && hello.online >= 1, 'SSE do jogador envia hello com online');
  const waitBroadcast = readSse('/api/stream?token=' + encodeURIComponent(t1), 'broadcast');
  await sleep(300);
  res = await request('POST', '/api/admin/broadcast', { token: adminToken, body: { icon: '📣', title: 'Manutenção programada', text: 'O reino ficará em manutenção por 10 minutos.' } });
  eq(res.status, 200, 'transmissão enviada');
  ok(res.data.recipients >= 3, 'transmissão entregue aos jogadores reais');
  const sseBroadcast = await waitBroadcast;
  eq(sseBroadcast.title, 'Manutenção programada', 'jogador recebe transmissão em tempo real via SSE');
  eq((await request('POST', '/api/admin/broadcast', { token: adminToken, body: { title: 'x', text: 'oi' } })).status, 400, 'título curto de transmissão rejeitado');

  res = await request('GET', '/api/game/state', { token: t1 });
  st1 = res.data;
  ok(st1.notifications.some((n) => n.title === 'Manutenção programada'), 'transmissão também entra nas notificações');
  ok(st1.unread >= 1, 'notificação não lida contabilizada');
  eq((await request('POST', '/api/notifications/read', { token: t1, body: {} })).data.unread, 0, 'marcar notificações como lidas');
  eq((await request('GET', '/api/game/state', { token: t1 })).data.unread, 0, 'contador de não lidas zerado');

  console.log('\n\x1b[1m5. Roleta: giros forçados e apostas\x1b[0m');
  eq((await request('POST', '/api/admin/forced', { token: adminToken, body: { preset: 'inexistente' } })).status, 400, 'preset inválido rejeitado');
  res = await request('POST', '/api/admin/forced', { token: adminToken, body: { userId: p1.id, preset: 'bag', count: 1, note: 'Teste de jackpot' } });
  eq(res.status, 200, 'giro forçado individual criado');
  eq(res.data.forced.remaining, 1, 'giro forçado tem 1 uso');
  res = await request('POST', '/api/game/spin', { token: t1, body: { bet: 1 } });
  eq(res.status, 200, 'giro do jogador 1 executado');
  eq(res.data.outcome.type, 'bag', 'resultado forçado foi saco de moedas');
  eq(res.data.outcome.payout, 150, 'saco pagou 150x a aposta de 1');
  ok(res.data.outcome.symbols.every((s) => s === 'bag'), 'símbolos do giro forçado aplicados');
  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  ok(!overview.forcedSpins.some((f) => f.userId === p1.id), 'giro forçado consumido e removido da lista');

  res = await request('POST', '/api/admin/forced', { token: adminToken, body: { preset: 'spins', count: 2, note: 'Giros grátis globais' } });
  eq(res.status, 200, 'giro forçado global criado');
  await sleep(120);
  const spin1 = await request('POST', '/api/game/spin', { token: t1, body: { bet: 1 } });
  eq(spin1.data.outcome.type, 'spins', 'jogador 1 recebeu giros grátis forçados');
  eq(spin1.data.outcome.spinsGain, 10, 'relâmpagos pagaram 10 giros');
  const spin2 = await request('POST', '/api/game/spin', { token: t2, body: { bet: 1 } });
  eq(spin2.data.outcome.type, 'spins', 'jogador 2 recebeu giros grátis forçados');
  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  ok(!overview.forcedSpins.some((f) => f.preset === 'spins'), 'giros globais consumidos após 2 usos');

  res = await request('POST', '/api/admin/forced', { token: adminToken, body: { userId: p1.id, preset: 'custom', symbols: ['shield', 'shield', 'shield'], count: 1 } });
  eq(res.status, 200, 'giro forçado personalizado criado');
  const spinsBefore = (await request('GET', '/api/game/state', { token: t1 })).data.user.spins;
  await sleep(120);
  res = await request('POST', '/api/game/spin', { token: t1, body: { bet: 1 } });
  eq(res.data.outcome.type, 'shield', 'giro personalizado aplicou 3 escudos');
  eq(res.data.outcome.shieldsGain, 1, 'escudo ganho com o giro personalizado');
  eq(res.data.state.user.spins, spinsBefore - 1, 'saldo de giros consistente após o giro');
  eq((await request('POST', '/api/admin/forced', { token: adminToken, body: { preset: 'custom', symbols: ['coin', 'coin'], count: 1 } })).status, 400, 'personalizado com menos de 3 símbolos rejeitado');

  res = await request('POST', '/api/game/pet/tiger', { token: t1, body: { active: true } });
  eq(res.status, 200, 'pet tigre ativado');
  eq(res.data.tigerActive, true, 'estado do tigre ativo refletido');
  eq(res.data.state.user.tigerActive, true, 'tigre ativo no estado do jogador');
  eq(res.data.state.user.tigerMultiplier, 2, 'multiplicador do tigre é 2');

  res = await request('POST', '/api/admin/forced', { token: adminToken, body: { userId: p1.id, preset: 'hammer', count: 1 } });
  eq(res.status, 200, 'ataque forçado criado');
  await sleep(120);
  res = await request('POST', '/api/game/spin', { token: t1, body: { bet: 1 } });
  eq(res.status, 200, 'giro de ataque executado');
  eq(res.data.outcome.type, 'attack', 'trinca de martelos abre ataque');
  const attackPa = res.data.outcome.pendingAction;
  ok(attackPa && attackPa.kind === 'attack' && attackPa.options.length === 5, 'ação de ataque pendente com 5 construções');
  eq(res.data.state.user.pendingAction.id, attackPa.id, 'ação pendente salva no estado');
  await sleep(120);
  eq((await request('POST', '/api/game/spin', { token: t1, body: { bet: 1 } })).status, 409, 'novo giro bloqueado com ação pendente');
  res = await request('POST', '/api/game/action', { token: t1, body: { kind: 'attack', actionId: attackPa.id, choice: 0 } });
  eq(res.status, 200, 'ataque resolvido pela escolha do jogador');
  eq(res.data.result.kind, 'attack', 'resultado do ataque identificado');
  eq(res.data.result.option.index, 0, 'construção escolhida aplicada');
  ok(res.data.result.reward > 0, 'ataque pagou moedas');
  eq(res.data.result.tigerApplied, true, 'tigre dobrou o ataque');
  ok(res.data.state.user.pendingAction === null, 'ação pendente limpa após resolução');
  eq((await request('POST', '/api/game/action', { token: t1, body: { kind: 'attack', actionId: attackPa.id, choice: 0 } })).status, 409, 'ação já resolvida não pode ser usada duas vezes');

  res = await request('POST', '/api/admin/forced', { token: adminToken, body: { userId: p1.id, preset: 'pig', count: 1 } });
  eq(res.status, 200, 'invasão forçada criada');
  await sleep(120);
  res = await request('POST', '/api/game/spin', { token: t1, body: { bet: 1 } });
  eq(res.data.outcome.type, 'raid', 'trinca de porcos abre invasão');
  const raidPa = res.data.outcome.pendingAction;
  ok(raidPa && raidPa.kind === 'raid' && raidPa.options.length === 3, 'ação de invasão pendente com 3 covas');
  res = await request('POST', '/api/game/action', { token: t1, body: { kind: 'raid', actionId: raidPa.id, choice: 2 } });
  eq(res.status, 200, 'invasão resolvida pela escolha do jogador');
  ok(res.data.result.reward > 0 && res.data.result.option.index === 2, 'escolha da cova pagou moedas');

  res = await request('POST', '/api/game/loki', { token: t1, body: {} });
  eq(res.status, 200, 'roda de Loki girada');
  ok(Number.isInteger(res.data.index) && res.data.index >= 0 && res.data.index < 8, 'segmento sorteado válido');
  ok(res.data.prize && res.data.prize.label, 'prêmio da roda informado');
  eq(res.data.state.user.lokiAvailable, false, 'roda entra em recarga');
  eq((await request('POST', '/api/game/loki', { token: t1, body: {} })).status, 429, 'segundo giro da roda bloqueado por recarga');

  res = await request('POST', '/api/game/bet', { token: t1, body: { index: 2 } });
  eq(res.status, 200, 'troca de aposta aceita');
  eq(res.data.user.betIndex, 2, 'aposta selecionada atualizada');
  eq((await request('POST', '/api/game/bet', { token: t1, body: { index: 999 } })).status, 400, 'índice de aposta inválido rejeitado');

  res = await request('POST', '/api/admin/forced', { token: adminToken, body: { preset: 'none', count: 1 } });
  const forcedId = res.data.forced.id;
  eq((await request('DELETE', '/api/admin/forced/' + forcedId, { token: adminToken })).status, 200, 'giro forçado removido manualmente');
  eq((await request('DELETE', '/api/admin/forced/' + forcedId, { token: adminToken })).status, 404, 'remover giro inexistente retorna 404');

  console.log('\n\x1b[1m6. Vila (5x6 estrelas), bônus diário e eventos\x1b[0m');
  res = await request('POST', '/api/game/build', { token: t1, body: {} });
  eq(res.status, 200, 'primeira etapa da construção concluída');
  eq(res.data.builtIndex, 0, 'primeiro item da vila recebeu estrela');
  eq(res.data.cost, 500, 'custo base de 500 moedas cobrado');
  eq(res.data.progress, 1, 'item fica em 1/6 estrelas');
  eq(res.data.itemCompleted, false, 'item ainda não foi concluído');
  eq(res.data.state.village.builtCount, 0, 'nenhum item concluído ainda');
  eq(res.data.state.user.stars, 1, 'estrela do clique creditada');
  for (let i = 0; i < 5; i++) res = await request('POST', '/api/game/build', { token: t1, body: {} });
  eq(res.status, 200, 'quinto clique conclui o item');
  eq(res.data.itemCompleted, true, 'item concluído com 6/6 estrelas');
  eq(res.data.state.village.builtCount, 1, 'vila contabiliza 1 item concluído');
  eq(res.data.state.user.stars, 6, '6 estrelas pelo primeiro item');
  res = await request('POST', '/api/game/build', { token: t1, body: {} });
  eq(res.data.cost, 675, 'custo do segundo item sobe para 675 moedas');
  eq(res.data.builtIndex, 1, 'segundo item começa a ser construído');
  eq((await request('POST', '/api/game/build', { token: tg, body: {} })).status, 200, 'convidado também constrói');

  res = await request('POST', '/api/game/daily', { token: t1, body: {} });
  eq(res.status, 200, 'bônus diário resgatado');
  eq(res.data.rewards.coins, 1000, 'bônus diário de moedas correto');
  eq(res.data.rewards.spins, 20, 'bônus diário de giros correto');
  eq(res.data.streak, 1, 'sequência diária inicia em 1');
  eq((await request('POST', '/api/game/daily', { token: t1, body: {} })).status, 409, 'bônus diário não pode ser resgatado duas vezes');

  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  const barEv = overview.events.find((e) => e.type === 'bar' && e.activeNow);
  ok(!!barEv, 'evento de barra ativo encontrado');
  ok(Array.isArray(barEv.milestones) && barEv.milestones.length >= 5, 'barra traz marcos configurados');
  eq((await request('POST', '/api/events/' + barEv.id + '/claim', { token: t1, body: {} })).status, 400, 'resgate antes de marcos é rejeitado');
  let evBefore = (await request('GET', '/api/game/state', { token: t1 })).data.events.find((e) => e.id === barEv.id);
  const evPointsBefore = evBefore.myPoints;
  res = await request('POST', '/api/admin/events/' + barEv.id + '/grant', { token: adminToken, body: { userId: p1.id, points: 150 } });
  eq(res.status, 200, 'pontos do evento doados ao jogador 1');
  eq(res.data.recipients, 1, 'doação atingiu 1 jogador');
  res = await request('GET', '/api/game/state', { token: t1 });
  let evState = res.data.events.find((e) => e.id === barEv.id);
  eq(evState.myPoints, evPointsBefore + 150, 'pontos do evento refletidos no estado do jogador');
  ok(evState.milestones.some((m) => m.claimable), 'marcos da barra ficam resgatáveis');
  eq(evState.eligible, true, 'jogador elegível ao prêmio da barra');
  const spinsBeforeClaim = res.data.user.spins;
  const coinsBeforeClaim = res.data.user.coins;
  res = await request('POST', '/api/events/' + barEv.id + '/claim', { token: t1, body: {} });
  eq(res.status, 200, 'prêmio da barra resgatado');
  eq(res.data.reward.type, 'bar', 'resgate de marco da barra identificado');
  ok(res.data.reward.milestone && res.data.reward.milestone.points <= evState.myPoints, 'marco resgatado dentro dos pontos');
  ok(res.data.state.user.spins >= spinsBeforeClaim + (res.data.reward.spins || 0), 'giros do marco creditados');
  ok(res.data.state.user.coins >= coinsBeforeClaim + (res.data.reward.coins || 0) + (res.data.reward.spins || 0) * 0, 'moedas do marco creditadas');

  res = await request('POST', '/api/admin/events', { token: adminToken, body: { name: 'Meta Teste', description: 'Evento de progresso', emoji: '🎯', type: 'progress', goal: 50, rate: 1, rewardType: 'spins', rewardAmount: 25, color: '#ffb347', endsAt: Date.now() + 3600000, action: 'activate' } });
  eq(res.status, 200, 'evento de progresso criado e ativado');
  const progressEv = res.data.event;
  eq((await request('POST', '/api/events/' + progressEv.id + '/claim', { token: t1, body: {} })).status, 400, 'resgate antes da meta é rejeitado');
  evBefore = (await request('GET', '/api/game/state', { token: t1 })).data.events.find((e) => e.id === progressEv.id);
  const progPointsBefore = evBefore.myPoints;
  res = await request('POST', '/api/admin/events/' + progressEv.id + '/grant', { token: adminToken, body: { userId: p1.id, points: 150 } });
  eq(res.status, 200, 'pontos do evento de progresso doados');
  res = await request('GET', '/api/game/state', { token: t1 });
  evState = res.data.events.find((e) => e.id === progressEv.id);
  eq(evState.myPoints, progPointsBefore + 150, 'pontos do evento de progresso refletidos');
  eq(evState.eligible, true, 'jogador elegível ao prêmio de progresso');
  const spinsBeforeProg = res.data.user.spins;
  res = await request('POST', '/api/events/' + progressEv.id + '/claim', { token: t1, body: {} });
  eq(res.status, 200, 'prêmio do evento de progresso resgatado');
  eq(res.data.reward.type, 'spins', 'prêmio de progresso em giros');
  eq(res.data.reward.amount, 25, 'prêmio de 25 giros creditado');
  eq(res.data.state.user.spins, spinsBeforeProg + 25, 'saldo de giros atualizado após resgate');
  eq((await request('POST', '/api/events/' + progressEv.id + '/claim', { token: t1, body: {} })).status, 400, 'resgate duplicado bloqueado');
  eq((await request('POST', '/api/admin/events/' + progressEv.id + '/end', { token: adminToken, body: {} })).status, 200, 'evento de progresso de teste encerrado');
  eq((await request('DELETE', '/api/admin/events/' + progressEv.id, { token: adminToken })).status, 200, 'evento de progresso de teste removido');

  console.log('\n\x1b[1m7. Administração de jogadores\x1b[0m');
  res = await request('GET', '/api/admin/users?filter=all&q=teste_um', { token: adminToken });
  eq(res.status, 200, 'busca de jogadores funciona');
  eq(res.data.total, 1, 'busca encontra 1 jogador');
  eq(res.data.users[0].id, p1.id, 'busca retorna o jogador correto');
  res = await request('GET', '/api/admin/users?filter=real', { token: adminToken });
  eq(res.data.total, 3, 'filtro real mostra 3 jogadores');
  res = await request('GET', '/api/admin/users', { token: adminToken });
  const bot = res.data.users.find((u) => u.isBot);
  ok(!!bot, 'lista geral inclui bots');

  const coinsBefore = (await request('GET', '/api/admin/users?filter=all&q=teste_um', { token: adminToken })).data.users[0].coins;
  res = await request('PATCH', '/api/admin/users/' + p1.id, { token: adminToken, body: { coins: 123, villageBuilt: [true, true, true, true, true] } });
  eq(res.status, 400, 'não permite deixar os 5 itens construídos');
  eq((await request('GET', '/api/admin/users?filter=all&q=teste_um', { token: adminToken })).data.users[0].coins, coinsBefore, 'edição inválida não altera o jogador (validação antes de aplicar)');
  res = await request('PATCH', '/api/admin/users/' + p1.id, { token: adminToken, body: { coins: 4321, villageBuilt: [true, true, true, true, false] } });
  eq(res.status, 200, 'edição válida de moedas e construções');
  eq(res.data.user.coins, 4321, 'moedas atualizadas');
  eq(res.data.user.builtCount, 4, '4 construções registradas');
  res = await request('PATCH', '/api/admin/users/' + p1.id, { token: adminToken, body: { coins: 5000, village: 2, villageBuilt: [false, false, false, false, false] } });
  eq(res.status, 200, 'troca de vila do jogador');
  eq(res.data.user.village, 2, 'vila atualizada para 2');
  eq(res.data.user.builtCount, 0, 'construções zeradas na nova vila');
  eq((await request('PATCH', '/api/admin/users/nao_existe', { token: adminToken, body: { coins: 1 } })).status, 404, 'editar jogador inexistente retorna 404');

  const p2CoinsBeforeGift = (await request('GET', '/api/game/state', { token: t2 })).data.user.coins;
  res = await request('POST', '/api/admin/users/' + p2.id + '/grant', { token: adminToken, body: { coins: 1000, spins: 5, title: 'Presente teste', text: 'Aproveite!', icon: '🎁' } });
  eq(res.status, 200, 'presente enviado ao jogador 2');
  eq(res.data.user.coins, p2CoinsBeforeGift + 1000, 'moedas do presente creditadas');
  ok((res.data.user.spins === 50 - 1 + 10 + 5), 'giros do presente creditados');
  res = await request('GET', '/api/game/state', { token: t2 });
  ok(res.data.notifications.some((n) => n.title === 'Presente teste'), 'presente gera notificação');
  eq((await request('POST', '/api/admin/users/' + bot.id + '/grant', { token: adminToken, body: { coins: 10 } })).status, 200, 'presente pode ser aplicado a bot');
  eq((await request('POST', '/api/admin/users/' + p1.id + '/grant', { token: adminToken, body: {} })).status, 400, 'presente vazio rejeitado');

  eq((await request('POST', '/api/admin/users/' + p2.id + '/notify', { token: adminToken, body: { title: 'Aviso', text: 'Mensagem de teste' } })).status, 200, 'notificação individual enviada');
  eq((await request('POST', '/api/admin/users/' + bot.id + '/notify', { token: adminToken, body: { title: 'Aviso', text: 'Mensagem' } })).status, 400, 'notificação para bot rejeitada');
  ok((await request('GET', '/api/game/state', { token: t2 })).data.notifications.some((n) => n.title === 'Aviso'), 'notificação individual entregue');

  res = await request('PATCH', '/api/admin/users/' + p2.id, { token: adminToken, body: { banned: true, banReason: 'Teste de banimento' } });
  eq(res.status, 200, 'jogador 2 banido');
  eq(res.data.bannedNow, true, 'banimento derruba sessões');
  eq((await request('GET', '/api/game/state', { token: t2 })).status, 401, 'token antigo do jogador banido é invalidado');
  eq((await request('POST', '/api/auth/login', { body: { username: 'teste_dois', password: 'senha12345' } })).status, 403, 'login de jogador banido é bloqueado');
  res = await request('GET', '/api/admin/users?filter=banned', { token: adminToken });
  eq(res.data.users.some((u) => u.id === p2.id), true, 'filtro de banidos inclui o jogador');
  res = await request('PATCH', '/api/admin/users/' + p2.id, { token: adminToken, body: { banned: false } });
  eq(res.status, 200, 'jogador 2 desbanido');
  eq((await request('GET', '/api/game/state', { token: t2 })).status, 401, 'sessão antiga continua inválida após desbanir');
  res = await request('POST', '/api/auth/login', { body: { username: 'teste_dois', password: 'senha12345' } });
  eq(res.status, 200, 'jogador desbanido consegue entrar novamente');
  t2 = res.data.token;

  res = await request('POST', '/api/admin/users/' + p2.id + '/reset', { token: adminToken, body: {} });
  eq(res.status, 200, 'progresso do jogador 2 reiniciado');
  eq(res.data.user.coins, 5000, 'moedas voltam ao valor inicial');
  eq(res.data.user.village, 1, 'vila volta para 1');
  eq(res.data.user.stars, 0, 'estrelas zeradas');

  console.log('\n\x1b[1m8. Eventos: rascunho, agendamento, torneio e encerramento\x1b[0m');
  eq((await request('POST', '/api/admin/events', { token: adminToken, body: { name: 'x' } })).status, 400, 'evento com nome curto rejeitado');
  res = await request('POST', '/api/admin/events', { token: adminToken, body: { name: 'Barra Teste', emoji: '🍯', description: 'Barra personalizada', type: 'bar', rate: 1, color: '#ffb347', milestones: [{ points: 10, emoji: '⚡', label: 'Giros', spins: 5 }, { points: 30, emoji: '💎', label: 'Cartas', cards: 2 }], action: 'draft' } });
  eq(res.status, 200, 'barra personalizada criada como rascunho');
  eq(res.data.event.type, 'bar', 'evento de barra salvo');
  eq(res.data.event.milestones.length, 2, 'marcos personalizados salvos');
  eq(res.data.event.goal, 30, 'meta da barra é o último marco');
  eq((await request('DELETE', '/api/admin/events/' + res.data.event.id, { token: adminToken })).status, 200, 'rascunho de barra excluído');
  res = await request('POST', '/api/admin/events', { token: adminToken, body: { name: 'Rascunho Teste', emoji: '📝', description: 'Teste de rascunho', type: 'progress', goal: 50, rate: 1, rewardType: 'coins', rewardAmount: 200, color: '#ffb347', action: 'draft' } });
  eq(res.status, 200, 'evento rascunho criado');
  eq(res.data.event.status, 'draft', 'status rascunho');
  const draftId = res.data.event.id;
  const now = Date.now();
  res = await request('PATCH', '/api/admin/events/' + draftId, { token: adminToken, body: { name: 'Rascunho Editado', type: 'tournament', prizeType: 'spins', prizes: [100, 50, 10], rate: 2, startsAt: now + 60000, endsAt: now + 3600000 } });
  eq(res.status, 200, 'evento rascunho editado');
  eq(res.data.event.name, 'Rascunho Editado', 'nome do evento atualizado');
  eq(res.data.event.type, 'tournament', 'tipo alterado para torneio');
  eq(res.data.event.prizes[0], 100, 'prêmio do pódio atualizado');
  eq(res.data.event.status, 'draft', 'edição preserva status rascunho');

  res = await request('POST', '/api/admin/events', { token: adminToken, body: { name: 'Agendado Teste', emoji: '🗓️', type: 'progress', goal: 80, rate: 1, rewardType: 'spins', rewardAmount: 15, startsAt: now + 3600000, endsAt: now + 7200000, action: 'schedule' } });
  eq(res.status, 200, 'evento agendado criado');
  eq(res.data.event.status, 'scheduled', 'status agendado');
  const scheduledId = res.data.event.id;
  eq((await request('POST', '/api/admin/events', { token: adminToken, body: { name: 'Agendado Sem Data', type: 'progress', goal: 10, rate: 1, rewardType: 'spins', rewardAmount: 1, action: 'schedule' } })).status, 400, 'agendar sem data de início é rejeitado');
  eq((await request('DELETE', '/api/admin/events/' + scheduledId, { token: adminToken })).status, 200, 'evento agendado excluído');

  res = await request('POST', '/api/admin/events', { token: adminToken, body: { name: 'Torneio Teste', description: 'Torneio de teste', emoji: '🏆', type: 'tournament', rate: 1, prizeType: 'coins', prizes: [1000, 500, 250], prizeCoins: [50000, 25000, 10000], color: '#8b6bff', endsAt: now + 3600000, action: 'activate' } });
  eq(res.status, 200, 'torneio criado e ativado');
  eq(res.data.event.status, 'active', 'torneio ativo');
  eq(res.data.event.activeNow, true, 'torneio vale imediatamente');
  const tourId = res.data.event.id;
  ok(res.data.event.startsAt >= now - 5000, 'início do torneio ajustado para agora');
  eq(res.data.event.prizeCoins[0], 50000, 'prêmio extra em moedas registrado');

  res = await request('POST', '/api/admin/events/' + tourId + '/grant', { token: adminToken, body: { userId: p1.id, points: 100 } });
  eq(res.status, 200, 'pontos do torneio para jogador 1');
  eq(res.data.recipients, 1, 'doação individual no torneio');
  eq((await request('POST', '/api/admin/events/' + tourId + '/grant', { token: adminToken, body: { userId: p2.id, points: 30 } })).status, 200, 'pontos do torneio para jogador 2');
  eq((await request('POST', '/api/admin/events/' + tourId + '/grant', { token: adminToken, body: { userId: bot.id, points: 10 } })).status, 400, 'bot não recebe pontos de evento');
  eq((await request('POST', '/api/admin/events/' + tourId + '/grant', { token: adminToken, body: { userId: p1.id, points: 0 } })).status, 400, 'pontos zero rejeitados');
  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  let tour = overview.events.find((e) => e.id === tourId);
  eq(tour.leaderboard[0].userId, p1.id, 'jogador 1 lidera o torneio');
  eq(tour.leaderboard[0].points, 100, 'pontuação do líder correta');
  eq(tour.leaderboard[1].userId, p2.id, 'jogador 2 é o segundo');
  eq(tour.participants, 2, 'torneio tem 2 participantes');

  const p1CoinsBeforeEnd = (await request('GET', '/api/admin/users?filter=all&q=teste_um', { token: adminToken })).data.users[0].coins;
  const p2CoinsBeforeEnd = (await request('GET', '/api/admin/users?filter=all&q=teste_dois', { token: adminToken })).data.users[0].coins;
  res = await request('POST', '/api/admin/events/' + tourId + '/end', { token: adminToken, body: {} });
  eq(res.status, 200, 'torneio encerrado');
  eq(res.data.event.status, 'ended', 'status encerrado');
  eq(res.data.settlement.winners.length, 2, 'dois vencedores premiados');
  eq(res.data.settlement.winners[0].amount, 1000, 'campeão recebeu 1000 moedas');
  eq(res.data.settlement.winners[1].amount, 500, 'vice recebeu 500 moedas');
  eq(res.data.settlement.winners[0].coins, 50000, 'campeão recebeu 50000 moedas extras');
  eq(res.data.settlement.winners[1].coins, 25000, 'vice recebeu 25000 moedas extras');
  eq((await request('GET', '/api/admin/users?filter=all&q=teste_um', { token: adminToken })).data.users[0].coins, p1CoinsBeforeEnd + 1000 + 50000, 'prêmio do campeão creditado');
  eq((await request('GET', '/api/admin/users?filter=all&q=teste_dois', { token: adminToken })).data.users[0].coins, p2CoinsBeforeEnd + 500 + 25000, 'prêmio do vice creditado');
  eq((await request('PATCH', '/api/admin/events/' + tourId, { token: adminToken, body: { name: 'Tentativa' } })).status, 409, 'evento encerrado não pode ser editado');
  eq((await request('POST', '/api/admin/events/' + tourId + '/grant', { token: adminToken, body: { userId: p1.id, points: 5 } })).status, 409, 'evento encerrado não recebe pontos');
  eq((await request('POST', '/api/admin/events/' + tourId + '/end', { token: adminToken, body: {} })).status, 409, 'evento encerrado não é premiado duas vezes');
  eq((await request('DELETE', '/api/admin/events/' + draftId, { token: adminToken })).status, 200, 'rascunho excluído');
  eq((await request('DELETE', '/api/admin/events/' + tourId, { token: adminToken })).status, 200, 'evento encerrado excluído');

  console.log('\n\x1b[1m9. Configurações globais\x1b[0m');
  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { initialShields: 9, maxShields: 5 } })).status, 400, 'configuração inconsistente de escudos rejeitada');
  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  eq(overview.config.initialShields, 1, 'configuração inválida não foi aplicada');
  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { accentColor: 'roxo' } })).status, 400, 'cor de destaque inválida rejeitada');
  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { symbols: [{ id: 'coin', enabled: false }, { id: 'bag', enabled: false }, { id: 'hammer', enabled: false }, { id: 'pig', enabled: false }, { id: 'shield', enabled: false }, { id: 'spins', enabled: false }, { id: 'event', enabled: false }] } })).status, 400, 'não permite desativar todos os símbolos');

  res = await request('PATCH', '/api/admin/config', { token: adminToken, body: { tagline: 'Gire, construa e domine o reino!', accentColor: '#ffc94a', dailyBonusSpins: 25, payoutMultiplier: 1.5, itemCostGrowth: 1.4 } });
  eq(res.status, 200, 'configurações válidas salvas');
  ok(res.data.changed.includes('tagline') && res.data.changed.includes('payoutMultiplier'), 'campos alterados reportados');
  eq(res.data.config.tagline, 'Gire, construa e domine o reino!', 'tagline atualizada');
  eq(res.data.config.dailyBonusSpins, 25, 'bônus diário de giros atualizado');
  eq(res.data.config.payoutMultiplier, 1.5, 'multiplicador global atualizado');
  eq((await request('GET', '/api/public/info')).data.tagline, 'Gire, construa e domine o reino!', 'tagline refletida na API pública');
  eq((await request('GET', '/api/game/state', { token: t1 })).data.config.dailyBonusSpins, 25, 'jogador vê configuração atualizada');

  res = await request('PATCH', '/api/admin/config', { token: adminToken, body: { symbols: [{ id: 'coin', payout: 120, pairPayout: 6 }, { id: 'event', enabled: false }] } });
  eq(res.status, 200, 'símbolos atualizados');
  eq(res.data.config.symbols.find((s) => s.id === 'coin').payout, 120, 'payout de moedas atualizado');
  eq(res.data.config.symbols.find((s) => s.id === 'coin').pairPayout, 6, 'prêmio de par atualizado');
  eq(res.data.config.symbols.find((s) => s.id === 'event').enabled, false, 'símbolo do evento desativado');
  ok(res.data.config.symbols.find((s) => s.id === 'hammer').name === 'Martelo', 'símbolos não enviados permanecem intactos');

  res = await request('PATCH', '/api/admin/config', { token: adminToken, body: { attackBaseReward: 60, tigerMultiplier: 2.5, lokiCooldownHours: 6, spinCapPerVillage: 12, tripleEverySpins: 30, payoutMultiplier: 2 } });
  eq(res.status, 200, 'recompensas de ataque, tigre, Loki, giros e multiplicador atualizados');
  eq(res.data.config.attackBaseReward, 60, 'base do ataque atualizada');
  eq(res.data.config.tigerMultiplier, 2.5, 'multiplicador do tigre atualizado');
  eq(res.data.config.lokiCooldownHours, 6, 'recarga da Roda de Loki atualizada');
  eq(res.data.config.spinCapPerVillage, 12, 'giros extras por vila atualizados');
  eq(res.data.config.tripleEverySpins, 30, 'frequência da trinca atualizada');
  eq(res.data.config.payoutMultiplier, 2, 'multiplicador global 2');
  res = await request('POST', '/api/admin/forced', { token: adminToken, body: { userId: guest.id, preset: 'coin', count: 1 } });
  eq(res.status, 200, 'giro forçado de moedas para convidado');
  const guestBefore = (await request('GET', '/api/game/state', { token: tg })).data.user.coins;
  res = await request('POST', '/api/game/spin', { token: tg, body: { bet: 2 } });
  eq(res.data.outcome.type, 'coins', 'convidado ganhou moedas');
  eq(res.data.outcome.payout, 480, 'prêmio usa payout 120 x multiplicador 2 x aposta 2');
  eq(res.data.state.user.coins, guestBefore + 480, 'prêmio creditado com a configuração global');
  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { announcement: { active: true, text: 'Aviso de teste no topo do jogo.' } } })).status, 200, 'aviso ativado');
  eq((await request('GET', '/api/game/state', { token: t1 })).data.config.announcement.active, true, 'aviso visível no estado do jogador');
  eq((await request('GET', '/api/game/state', { token: t1 })).data.config.announcement.text, 'Aviso de teste no topo do jogo.', 'texto do aviso correto');
  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { announcement: { active: true, text: '   ' } } })).status, 400, 'aviso ativo sem texto rejeitado');
  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  eq(overview.config.announcement.text, 'Aviso de teste no topo do jogo.', 'aviso inválido não sobrescreve o atual');

  res = await request('PATCH', '/api/admin/config', { token: adminToken, body: { maintenance: true, maintenanceMessage: 'Voltamos em instantes!' } });
  eq(res.status, 200, 'manutenção ativada');
  eq(res.data.config.maintenance, true, 'modo manutenção ligado');
  res = await request('POST', '/api/game/spin', { token: t1, body: { bet: 1 } });
  eq(res.status, 503, 'giro bloqueado durante manutenção');
  ok(res.data && res.data.maintenance === true, 'resposta de manutenção sinalizada');
  eq((await request('GET', '/api/public/info')).data.maintenance, true, 'API pública informa manutenção');
  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { maintenance: false } })).status, 200, 'manutenção desativada');

  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { registrationOpen: false } })).status, 200, 'cadastros fechados');
  eq((await request('POST', '/api/auth/register', { body: { username: 'teste_tres', password: 'senha12345', name: 'Teste Três' } })).status, 403, 'cadastro bloqueado com cadastros fechados');
  eq((await request('PATCH', '/api/admin/config', { token: adminToken, body: { registrationOpen: true } })).status, 200, 'cadastros reabertos');
  res = await request('POST', '/api/auth/register', { body: { username: 'teste_tres', password: 'senha12345', name: 'Teste Três' } });
  eq(res.status, 200, 'cadastro volta a funcionar');
  const p3 = res.data.user;

  console.log('\n\x1b[1m10. Senha do admin, auditoria e exclusão de jogador\x1b[0m');
  eq((await request('POST', '/api/admin/password', { token: adminToken, body: { currentPassword: 'errada', newPassword: NEW_ADMIN_PASSWORD } })).status, 403, 'troca de senha com senha atual errada rejeitada');
  eq((await request('POST', '/api/admin/password', { token: adminToken, body: { currentPassword: ADMIN_PASSWORD, newPassword: 'curta' } })).status, 400, 'nova senha curta rejeitada');
  eq((await request('POST', '/api/admin/password', { token: adminToken, body: { currentPassword: ADMIN_PASSWORD, newPassword: NEW_ADMIN_PASSWORD } })).status, 200, 'senha do admin alterada');
  eq((await request('POST', '/api/admin/login', { body: { username: 'admin', password: ADMIN_PASSWORD } })).status, 401, 'senha antiga do admin não funciona mais');
  eq((await request('GET', '/api/admin/overview', { token: adminToken })).status, 200, 'sessão atual do admin permanece válida');
  res = await request('POST', '/api/admin/login', { body: { username: 'admin', password: NEW_ADMIN_PASSWORD } });
  eq(res.status, 200, 'login com nova senha do admin funciona');
  eq((await request('POST', '/api/admin/logout', { token: res.data.token, body: {} })).status, 200, 'logout administrativo funciona');
  eq((await request('GET', '/api/admin/overview', { token: res.data.token })).status, 401, 'token administrativo desconectado é inválido');

  res = await request('GET', '/api/admin/audit', { token: adminToken });
  eq(res.status, 200, 'auditoria carrega');
  ok(Array.isArray(res.data.audit) && res.data.audit.length >= 15, 'auditoria registra as ações');
  ok(res.data.audit.some((a) => a.action === 'Transmissão enviada'), 'auditoria registra transmissão');
  ok(res.data.audit.some((a) => a.action === 'Configurações atualizadas'), 'auditoria registra configurações');
  ok(res.data.audit.every((a) => a.ts && a.action), 'entradas de auditoria têm data e ação');

  res = await request('DELETE', '/api/admin/users/' + p2.id, { token: adminToken });
  eq(res.status, 200, 'jogador 2 excluído');
  eq((await request('GET', '/api/game/state', { token: t2 })).status, 401, 'sessões do jogador excluído são invalidadas');
  eq((await request('POST', '/api/auth/login', { body: { username: 'teste_dois', password: 'senha12345' } })).status, 401, 'login de jogador excluído falha');
  eq((await request('DELETE', '/api/admin/users/' + p2.id, { token: adminToken })).status, 404, 'excluir novamente retorna 404');
  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  eq(overview.stats.totalPlayers, 3, 'jogadores reais restantes: p1, convidado e p3');
  ok(overview.stats.totalAccounts === 7, 'total de contas inclui 4 bots + 3 reais');
  ok(overview.audit.some((a) => a.action === 'Jogador excluído'), 'exclusão registrada na auditoria');
  eq((await request('GET', '/api/game/state', { token: t1 })).status, 200, 'jogador 1 continua funcionando');
  ok(p3.id && !p3.isBot, 'jogador 3 permanece ativo');

  console.log('\n\x1b[1m11. Persistência após reinício\x1b[0m');
  const p1CoinsBeforeRestart = (await request('GET', '/api/game/state', { token: t1 })).data.user.coins;
  await stopServer();
  await sleep(200);
  startServer();
  await waitHealth();
  eq((await request('POST', '/api/admin/login', { body: { username: 'admin', password: ADMIN_PASSWORD } })).status, 401, 'senha antiga continua inválida após reinício');
  res = await request('POST', '/api/admin/login', { body: { username: 'admin', password: NEW_ADMIN_PASSWORD } });
  eq(res.status, 200, 'login admin com senha nova após reinício');
  adminToken = res.data.token;
  overview = (await request('GET', '/api/admin/overview', { token: adminToken })).data;
  eq(overview.config.tagline, 'Gire, construa e domine o reino!', 'configuração persistida');
  eq(overview.config.announcement.text, 'Aviso de teste no topo do jogo.', 'aviso persistido');
  eq(overview.stats.totalPlayers, 3, 'jogadores persistidos');
  eq(overview.stats.totalBots, 4, 'bots persistidos');
  const p1After = await request('GET', '/api/game/state', { token: t1 });
  eq(p1After.status, 200, 'sessão do jogador 1 persiste após reinício');
  eq(p1After.data.user.coins, p1CoinsBeforeRestart, 'moedas do jogador 1 persistidas');
  eq(p1After.data.user.village, 2, 'vila do jogador 1 persistida');
  ok(overview.audit.some((a) => a.action === 'Jogador excluído'), 'auditoria persistida');

  console.log('\n\x1b[32m\x1b[1mTodos os ' + passed + ' testes passaram!\x1b[0m\n');
}

(async () => {
  try {
    await run();
    await stopServer();
    try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch (err) {}
    process.exit(0);
  } catch (err) {
    console.error('\n\x1b[31m\x1b[1mERRO NO TESTE:\x1b[0m', err && err.stack ? err.stack : err);
    if (logs) console.error('\n--- log do servidor ---\n' + logs.slice(-5000));
    await stopServer();
    process.exit(1);
  }
})();
