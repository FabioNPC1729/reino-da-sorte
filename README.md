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

## 🎮 Como jogar

- **Cada giro custa 1 ⚡** e usa a aposta selecionada (x1 a x1.000 por padrão).
- Combinações:
  - 3 iguais pagam o prêmio do símbolo; 2 💰 já pagam um prêmio menor.
  - 🔨 ativa **Ataque** (até 60x a aposta, limitado pelas moedas do alvo).
  - 🐷 ativa **Roubo** (até 120x a aposta, limitado pelas moedas do alvo).
  - 🛡️ dá escudo (bloqueia ataques/roubos; começa com 1, máximo 5).
  - ⚡ devolve giros; 🎁 paga o cofre mágico.
- **Vila**: construa os 5 itens em sequência (custo cresce 35% por item). Completar a vila dá estrelas e um bônus em moedas; depois recomeça em um novo tema.
- **Bônus diário**: moedas + giros grátis, com sequência de 7 dias (bônus extra de escudo).
- **Eventos**:
  - *Progresso*: cada giro rende pontos conforme a aposta; ao atingir a meta, resgate o prêmio uma vez.
  - *Torneio*: ranking por pontos; no encerramento os primeiros colocados recebem moedas automaticamente.
- **Ranking**: por estrelas, depois vila e moedas.
- **Ao vivo**: avisos do admin, transmissões, feed do reino e notificações chegam por SSE sem recarregar a página.

## 🛠️ Painel administrativo

Acesse `/admin`. Abas disponíveis:

- **Visão geral**: KPIs (jogadores, online, giros, moedas, eventos), gráfico de 7 dias, feed ao vivo, últimos giros.
- **Jogadores**: busca e filtros, edição de moedas/giros/escudos/estrelas/VIP/vila e itens construídos, ban/unban, nota administrativa, doar/remover recursos, notificar, forçar giro, resetar progresso e excluir.
- **Eventos**: criar rascunho, agendar ou ativar agora; editar/duplicar; encerrar e premiar; dar pontos individuais; excluir; ranking/pódio.
- **Roleta / Giros**: forçar resultado para todos os jogadores ou para um jogador específico (presets ou 3 símbolos personalizados), com quantidade de giros e nota interna; remover programações.
- **Transmissões**: enviar mensagem para todos (toast + notificação + feed + histórico) e configurar o aviso fixo no topo do jogo.
- **Configurações**: nome/tagline/cor do jogo, cadastros abertos, manutenção e mensagem, economia (moedas/giros iniciais, escudos, bônus diário, recarga de giros, custo da vila, recompensa por vila completa), aposta padrão e lista de apostas, símbolos (peso, prêmio, par, ativação), multiplicador global, percentuais de ataque/roubo, limites; senha do admin.
- **Auditoria**: últimas 300 ações administrativas com data, ator e detalhes.

Alterações de configuração valem imediatamente para todos os jogadores e são persistidas em `DATA_DIR/db.json`.

## 🧪 Testes

```bash
npm test
# ou: node tests/smoke.js
```

A suíte cobre 247 verificações: arquivos estáticos e cabeçalhos de segurança, auth (cadastro/convidado/login/logout), SSE, giros e giros forçados, vila, bônus diário, eventos de progresso e torneios, CRUD de jogadores, ban/reset/grant/notify, configurações globais, senha do admin, auditoria, exclusão e persistência após reinício do servidor.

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

O repositório inclui `render.yaml` (Docker + disco persistente de 1 GB em `/var/data`). No Render:

1. Suba o projeto para um repositório GitHub.
2. **New → Blueprint** e selecione o repositório.
3. Informe `ADMIN_PASSWORD` quando solicitado.
4. Após o deploy, acesse `https://SEU-SERVICO.onrender.com` e `/admin`.

O blueprint usa plano `starter` porque discos persistentes não estão disponíveis no plano gratuito. Para testes rápidos sem disco, você pode trocar `plan` para `free` e remover o bloco `disk` — nesse caso os dados se perdem a cada novo deploy/restart.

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

Copie `DATA_DIR/db.json` (por exemplo, `/srv/reino-data/db.json` ou o volume `reino-data`). Ele contém jogadores, sessões, eventos, configurações, giros forçados, auditoria e feed. Para restaurar, pare o servidor, substitua o arquivo e inicie novamente.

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
