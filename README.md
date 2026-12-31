# 👑 Reino da Sorte

Jogo online estilo Coin Master feito em **Node.js puro** (sem dependências externas): roleta de 3 rolos, moedas, giros, escudos, construção de vila, ataques e roubos entre jogadores, bônus diário, eventos, torneios, ranking, avisos em tempo real (SSE) e **painel administrativo completo**.

Funciona em celular e desktop, com interface em português. Moedas e giros são virtuais — não há compras.

## 🚀 Rodar localmente

Requer **Node.js 18 ou superior**.

```bash
npm start
# ou: node server.js
```

- Jogo: `http://localhost:3000`
- Painel admin: `http://localhost:3000/admin`
- Health check: `http://localhost:3000/api/health`

Sem `npm install`: o projeto não tem dependências.

### Credenciais padrão do admin

- Usuário: `admin`
- Senha: `admin123`

> Troque a senha em **Configurações → Senha do administrador** no primeiro acesso. Em produção, defina `ADMIN_USER` e `ADMIN_PASSWORD` **antes do primeiro boot** (a senha é gravada na criação do banco; mudar a env depois não altera um banco existente).

## ⚙️ Variáveis de ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3000` | Porta HTTP |
| `HOST` | `0.0.0.0` | Interface de escuta |
| `DATA_DIR` | `./data` | Pasta do banco `db.json` |
| `ADMIN_USER` | `admin` | Usuário admin inicial |
| `ADMIN_PASSWORD` | `admin123` | Senha admin inicial (mín. 6 caracteres) |
| `TRUST_PROXY` | desligado | Defina `1` atrás de proxy reverso (usa `X-Forwarded-For`) |
| `UPSTASH_REDIS_REST_URL` | — | URL REST do banco Upstash Redis (ativa a persistência externa) |
| `UPSTASH_REDIS_REST_TOKEN` | — | Token REST do Upstash Redis |
| `UPSTASH_DB_KEY` | `reino-da-sorte:db` | Nome da chave onde o banco é salvo no Upstash |

## ☁️ Persistência gratuita com Upstash (recomendado para Render Free)

Em planos gratuitos sem disco (como a Render Free), o sistema de arquivos é temporário. Para os dados sobreviverem a reinícios e hibernações, o jogo usa um banco externo **Upstash Redis** (plano grátis, sem cartão de crédito):

1. Crie uma conta grátis em https://console.upstash.com (dá para entrar com GitHub).
2. **Create Database**: nome `reino-da-sorte`, região mais próxima (ex.: `us-east-1`), plano **Free**, TLS ativado.
3. Abra o banco → aba **REST API** (ou **Details**) e copie:
   - `UPSTASH_REDIS_REST_URL` (ex.: `https://xxxx.upstash.io`)
   - `UPSTASH_REDIS_REST_TOKEN`
4. No painel da hospedagem (Render → serviço → **Environment**), adicione:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
   - `UPSTASH_DB_KEY` = `reino-da-sorte:db`
   - `ADMIN_PASSWORD` = sua senha forte de administrador
5. Salve/redeploy. Confira em `GET /api/health`: o campo `storage.mode` deve mostrar `upstash`.

Como funciona: o jogo mantém o banco em memória para velocidade, grava uma cópia local a cada alteração e sincroniza o JSON no Upstash (com agrupamento de escritas a cada ~250 ms e nova tentativa em caso de falha). Ao iniciar, carrega o Upstash primeiro; se a chave ainda não existir, migra a cópia local (ou cria um banco novo). Na primeira subida com Upstash vazio, o `ADMIN_PASSWORD` define a senha do admin. Limite grátis do Upstash: 500 mil comandos/mês e 256 MB — suficiente para milhares de jogadores casuais.

> Sem `UPSTASH_REDIS_REST_URL`/`TOKEN`, o jogo continua funcionando exatamente como antes, salvando só em `DATA_DIR/db.json` (bom para local, VPS com disco ou Docker com volume).

## 🎮 Como jogar

- **Cada giro custa 1 ⚡** e usa a aposta selecionada (x1 a x1.000 por padrão). O limite inicial é 50 giros e cresce +10 por vila concluída.
- Combinações (estilo Coin Master):
  - 🪙 3 iguais pagam 80x a aposta; 🪙🪙 já pagam 4x. 💰 3 sacos pagam 150x; ⚡ 3 relâmpagos dão +10 giros.
  - 🔨 3 martelos abrem o **Ataque interativo**: escolha 1 das 5 construções do alvo; a recompensa base é 40x a aposta × multiplicador do tigre, e o escudo do alvo reduz pela metade.
  - 🐷 3 porcos abrem a **Invasão interativa**: escolha 1 das 3 covas para cavar moedas (base 30x a aposta).
  - 🛡️ dá 1 escudo (bloqueia/reduz ataques; começa com 1, máximo 5).
  - 🎪 é o símbolo do evento: 1/2 iguais dão 1/2 pt × aposta, 3 iguais dão 10 pts × aposta. A cada 25 giros (configurável) o próximo força 3 🎪.
- **Vila**: cada um dos 5 objetos exige 6 cliques (+1 ⭐ por clique, 6/6 por objeto, 30 ⭐ por vila); o custo cresce 35% por objeto concluído. Completar a vila libera nova vila, +10 giros de limite e bônus.
- **Pet Tigre**: alterne na barra rápida; dobra as moedas do Ataque (multiplicador configurável).
- **A Roda de Loki**: 1 giro grátis a cada 4 horas (configurável) com moedas, giros, cartas, escudo, pontos de evento ou ativação do tigre.
- **Cartas**: 12 cartas em 4 raridades, obtidas em baús da barra de eventos e na Roda de Loki; álbum no botão Cartas.
- **Bônus diário**: moedas + giros grátis, com sequência de 7 dias (bônus extra de escudo).
- **Eventos**:
  - *Barra de prêmios* (Festa do Mel): 9 marcos de 5 a 220 pts com giros, moedas, baús de cartas e prêmio final; resgate cada marco na ordem.
  - *Progresso*: cada giro rende pontos conforme a aposta; ao atingir a meta, resgate o prêmio uma vez.
  - *Torneio* (Torneio Relâmpago): ranking por pontos; no encerramento os 3 primeiros recebem giros e moedas extras automaticamente.
- **Ranking**: por estrelas, depois vila e moedas.
- **Ao vivo**: avisos do admin, transmissões, feed do reino e notificações chegam por SSE sem recarregar a página.

## 🛠️ Painel administrativo

Acesse `/admin`. Abas disponíveis:

- **Visão geral**: KPIs (jogadores, online, giros, moedas, eventos, progresso da trinca garantida do evento), gráfico de 7 dias, feed ao vivo, últimos giros.
- **Jogadores**: busca e filtros, edição de moedas/giros/escudos/estrelas/VIP/vila e etapas construídas (0–6 por item), ban/unban, nota administrativa, doar/remover recursos, notificar, forçar giro, resetar progresso e excluir.
- **Eventos**: criar barra de prêmios (marcos personalizados), meta de progresso ou torneio (prêmios em giros/moedas/escudos + moedas extras); rascunho, agendamento ou ativação imediata; editar/duplicar; encerrar e premiar; dar pontos individuais; excluir; ranking/pódio.
- **Roleta / Giros**: forçar resultado para todos ou para um jogador (presets: moedas, par, saco, ataque, invasão, escudo, giros, evento, ou 3 símbolos personalizados), com quantidade e nota; remover programações.
- **Transmissões**: enviar mensagem para todos (toast + notificação + feed + histórico) e configurar o aviso fixo no topo do jogo.
- **Configurações**: nome/tagline/cor, cadastros, manutenção, economia (moedas/giros iniciais, limite base, giros extras por vila, trinca do evento a cada N giros, recarga, bônus diário, custo da vila), apostas, 7 símbolos (peso, prêmio, par, ativação), ataque/invasão base, multiplicador do tigre, recarga da Roda de Loki, multiplicador global e limites; senha do admin.
- **Auditoria**: últimas 300 ações administrativas com data, ator e detalhes.

Alterações de configuração valem imediatamente para todos os jogadores e são persistidas em `DATA_DIR/db.json`.

## 🧪 Testes

```bash
npm test
# ou: node tests/smoke.js
```

A suíte cobre 321 verificações: arquivos estáticos e cabeçalhos de segurança, auth (cadastro/convidado/login/logout), SSE, giros e giros forçados, ataque/invasão interativos, pet tigre, Roda de Loki, vila 5×6, bônus diário, barra de eventos, progresso e torneios com moedas extras, CRUD de jogadores, ban/reset/grant/notify, configurações globais, senha do admin, auditoria, exclusão e persistência após reinício do servidor.

## 🐳 Docker

```bash
docker build -t reino-da-sorte .
docker run -d --name reino \
  -p 3000:3000 \
  -e ADMIN_PASSWORD='uma-senha-forte' \
  -e TRUST_PROXY=1 \
  -v reino-data:/app/data \
  reino-da-sorte
```

O volume `/app/data` guarda o `db.json`. **Não rode mais de uma réplica/instância usando o mesmo arquivo**: o armazenamento é JSON local em memória com escrita atômica, adequado para um servidor único.

## ☁️ Deploy online

### Render (Blueprint)

O repositório inclui `render.yaml` (Docker + plano **free** + variáveis do Upstash). No Render:

1. Suba o projeto para um repositório GitHub.
2. **New → Blueprint** e selecione o repositório.
3. Informe `ADMIN_PASSWORD`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (e `UPSTASH_DB_KEY` se quiser personalizar) quando solicitado.
4. Após o deploy, acesse `https://SEU-SERVICO.onrender.com` e `/admin`.

Com o Upstash configurado, os dados ficam salvos mesmo no plano gratuito da Render, que hiberna após 15 minutos sem acesso (a primeira visita depois disso pode levar ~30–60 segundos para acordar). Para não depender de banco externo, use o plano pago Starter com disco persistente em `/var/data` (ajuste `render.yaml` ou o painel).

### VPS / qualquer Docker

```bash
git clone <seu-repo> reino-da-sorte && cd reino-da-sorte
docker build -t reino-da-sorte .
docker run -d --restart unless-stopped --name reino \
  -p 80:3000 \
  -e PORT=3000 -e TRUST_PROXY=1 \
  -e ADMIN_USER=admin -e ADMIN_PASSWORD='troque-esta-senha' \
  -v /srv/reino-data:/app/data \
  reino-da-sorte
```

Coloque um proxy reverso (Caddy, Nginx ou Cloudflare Tunnel) na frente para HTTPS. Exemplo de Caddy:

```caddyfile
seu-dominio.com {
    reverse_proxy 127.0.0.1:3000
}
```

### Sem Docker (systemd)

```ini
[Unit]
Description=Reino da Sorte
After=network.target

[Service]
WorkingDirectory=/opt/reino-da-sorte
ExecStart=/usr/bin/node server.js
Restart=always
Environment=PORT=3000
Environment=DATA_DIR=/var/lib/reino-da-sorte
Environment=ADMIN_PASSWORD=troque-esta-senha
Environment=TRUST_PROXY=1
User=reino

[Install]
WantedBy=multi-user.target
```

## 💾 Backup

- Com Upstash: use o console do Upstash ou `curl -H "Authorization: Bearer $UPSTASH_REDIS_REST_TOKEN" "$UPSTASH_REDIS_REST_URL/get/reino-da-sorte:db"`.
- Sem Upstash: copie `DATA_DIR/db.json` (por exemplo, `/srv/reino-data/db.json` ou o volume `reino-data`).

O JSON contém jogadores, sessões, eventos, configurações, giros forçados, auditoria e feed. Para restaurar, pare o servidor, substitua o conteúdo (arquivo ou chave do Upstash) e inicie novamente.

## 🔐 Notas de segurança

- Senhas de jogadores e admin usam `scrypt` com salt; tokens de sessão são aleatórios e ficam apenas no servidor.
- Cabeçalhos CSP (`default-src 'self'`), `nosniff`, `no-referrer` e `no-store` nas APIs.
- Estáticos servidos por whitelist; corpo JSON limitado a 64 KB; rate limit básico em login/cadastro.
- Ban invalida todas as sessões do jogador; troca de senha do admin derruba as outras sessões administrativas.
- Páginas de jogo e admin renderizam conteúdo dinâmico com escape (`textContent`/escape HTML).
- Coloque atrás de HTTPS em produção e troque a senha padrão antes de abrir ao público.

## 📡 API resumida

- Público: `GET /api/public/info`, `GET /api/health`
- Sessão: `POST /api/auth/register|guest|login|logout`
- Jogo: `GET /api/game/state`, `POST /api/game/spin|bet|build|daily`, `POST /api/events/:id/claim`, `POST /api/notifications/read`, `GET|PATCH /api/me`, `GET /api/stream` (SSE)
- Admin: `POST /api/admin/login|logout|password`, `GET /api/admin/overview|audit|config|stream`, `PATCH /api/admin/config`, `POST /api/admin/broadcast`, CRUD em `/api/admin/users`, `/api/admin/events`, `/api/admin/forced`

Autenticação via `Authorization: Bearer <token>`.
