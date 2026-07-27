# bot-reze

Bot privado de anúncios para Discord. Padroniza os avisos de live e de post de uma
streamer em um único servidor, operado a partir de um canal privado da staff.

```
/live  → anuncia o início da live, notifica @Live
/off   → anuncia o encerramento, notifica @Live
/post  → anuncia um novo post, notifica @Posts
```

---

## Como funciona

Os comandos não publicam direto. Todos passam pelo mesmo fluxo, disparado a
partir do **canal da staff**:

```
/live no canal da staff
      ↓
valida canal → cargo → parâmetros
      ↓
bot monta o embed e mostra um PREVIEW (só quem executou vê)
      ↓
   ┌──────────────┬──────────────┐
Cancelar      2 min sem ação   Publicar
   ↓              ↓              ↓
 nada           nada       publica + notifica @Live
                                 ↓
                    remove o anúncio anterior do canal
                                 ↓
                     registra no log da staff
```

**Por que o preview existe.** Uma notificação não pode ser desfeita. Se o título
sai com typo ou o link quebrado, os membros já foram pingados — e deletar e
republicar **pinga todo mundo de novo**. Não existe correção silenciosa. Um
clique elimina a classe inteira desse erro.

**Por que não há banco de dados.** O canal do Discord é a fonte de verdade. Antes
de publicar, o bot varre o canal e identifica as próprias mensagens anteriores.
Isso é auto-corretivo: se alguém apagar o anúncio na mão, ou o processo
reiniciar, o estado converge sozinho. Um message ID guardado em arquivo
dessincronizaria.

---

## Stack

| Camada | Escolha |
| --- | --- |
| Runtime | Node.js 24 + pnpm 10 |
| Linguagem | TypeScript 7 (ESM) |
| Discord | discord.js 14 |
| Validação | Zod 4 |
| Testes | Vitest 4 |
| Lint/format | Biome 2 |
| Container | Docker multi-stage |
| Host | Fly.io — instância única |

---

## Rodando localmente

**Pré-requisitos**: Node 24+, pnpm 10+, e uma aplicação criada no
[Discord Developer Portal](https://discord.com/developers/applications).

```bash
pnpm install
cp .env.example .env      # preencha — ver "Configuração" abaixo
pnpm run verify           # confere token, canais, cargos e permissões
pnpm run deploy-commands  # registra os slash commands na guild
pnpm dev                  # sobe o bot com reload
```

`pnpm run verify` é somente leitura: não publica, não deleta e não registra
comandos. Rode-o sempre que mexer no `.env`.

> ⚠️ Use sempre `pnpm run <script>`. `pnpm doctor`, `pnpm check` e outros colidem
> com comandos embutidos do pnpm e executam a coisa errada, sem avisar.

---

## Configuração

Tudo vem de variáveis de ambiente, validadas com Zod na inicialização — falta ou
formato errado derruba o processo com mensagem explícita, em vez de quebrar no
primeiro comando. Ver `.env.example` para o template comentado.

| Variável | Onde encontrar |
| --- | --- |
| `DISCORD_TOKEN` 🔴 | Developer Portal → Bot → Reset Token |
| `DISCORD_APPLICATION_ID` | Developer Portal → General Information |
| `DISCORD_GUILD_ID` | Clique-direito no ícone do servidor → Copiar ID |
| `CHANNEL_STAFF_ID` | Clique-direito no canal → Copiar ID |
| `CHANNEL_LIVES_ID` | idem |
| `CHANNEL_POSTS_ID` | idem |
| `ROLE_STAFF_ID` | Config. do Servidor → Cargos → clique-direito → Copiar ID |
| `ROLE_LIVE_ID` | idem |
| `ROLE_POSTS_ID` | idem |
| `HEALTHCHECK_URL` 🔴 | [healthchecks.io](https://healthchecks.io) → New Check → Ping URL |
| `ALERT_WEBHOOK_URL` 🔴 | Canal privado → Integrações → Webhooks → Copiar URL |
| `STREAMER_NAME` | livre |

🔴 = segredo. Nunca commitar, nunca colar em chat. Em produção, `fly secrets set`.

Para ligar o "Copiar ID": Configurações do Usuário → Avançado → **Modo
Desenvolvedor**.

### Configuração do servidor Discord

Duas coisas precisam ser feitas na UI do Discord — o bot não as faz sozinho:

1. **Cargos `@Live` e `@Posts` não-mencionáveis.** Config. do Servidor → Cargos →
   desligar "Permitir que qualquer um mencione este cargo". Cargo de notificação
   aberto vira vetor de spam: qualquer membro pingaria todo mundo.
2. **Bot com permissão de menção, por canal.** Nos canais de lives e posts →
   Editar Canal → Permissões → adicionar o bot → ligar "Mencionar @everyone,
   @here e todos os cargos". **Não** fazer isso no canal da staff — o log não
   notifica ninguém.

### Permissões do bot

Convite com exatamente estas quatro (`permissions=84992`):

```
https://discord.com/api/oauth2/authorize?client_id=SEU_APPLICATION_ID&permissions=84992&scope=bot%20applications.commands
```

`View Channel` · `Send Messages` · `Embed Links` · `Read Message History`

**`Manage Messages` não está incluída de propósito.** O bot só apaga as próprias
mensagens, o que não a exige — pedi-la daria a ele poder de apagar qualquer
mensagem do servidor.

**Nenhuma intent privilegiada.** O bot usa só `Guilds`; não lê conteúdo de
mensagem, então não precisa de aprovação da Discord.

---

## Scripts

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | Sobe o bot com reload |
| `pnpm run verify` | Confere token, canais, cargos e permissões (só leitura) |
| `pnpm run deploy-commands` | Registra os slash commands na guild |
| `pnpm run check` | Lint + formatação (Biome) |
| `pnpm run check:fix` | Aplica as correções automáticas |
| `pnpm run typecheck` | `tsc --noEmit`, cobre também os testes |
| `pnpm run test` | Suíte de testes |
| `pnpm run build` | Compila para `dist/` |
| `pnpm start` | Roda o build compilado |

Antes de abrir PR: `pnpm run check && pnpm run typecheck && pnpm run test`.

---

## Estrutura

```
src/
├── commands/        # /live, /off, /post + o fluxo compartilhado
├── services/        # announce (varre/publica), confirm (preview), audit (log)
├── embeds/          # builders puros, sem I/O — 100% testáveis
├── events/          # roteamento de interações
├── config/          # env validado com Zod + constantes
├── lib/             # validação de input, heartbeat, alertas
├── deploy-commands.ts
├── verify.ts
└── index.ts
```

Os três comandos compartilham `run-announcement.ts`. A única diferença entre eles
é qual embed montar, qual cargo notificar e se as mensagens anteriores devem ser
removidas.

---

## Testes

```bash
pnpm run test
```

Duas camadas:

- **Puras** — builders de embed e validação de input. Sem mock, execução direta.
- **Handlers** — fluxo dos comandos com discord.js mockado. É onde moram os bugs
  que derrubam o bot: esquecer o `deferReply`, colocar a menção dentro do embed
  (que não notifica ninguém), não tratar mensagem já deletada, publicar na ordem
  errada.

---

## Deploy

Fly.io, imagem Docker, uma única máquina. `main` faz deploy automático via
GitHub Actions.

```bash
fly launch --no-deploy
fly secrets set DISCORD_TOKEN=... DISCORD_APPLICATION_ID=... # etc
fly deploy
```

### Invariantes que não podem ser alteradas

O `fly.toml` carrega três restrições, todas pela mesma razão:

1. **Uma única máquina.** Duas instâncias recebem a mesma interação e publicam o
   anúncio **duas vezes**, notificando os membros em duplicidade.
2. **`strategy = 'immediate'`.** Derruba a antiga antes de subir a nova. Rolling
   deploy manteria as duas vivas por alguns segundos — exatamente a janela de
   duplicação.
3. **Sem `[http_service]`.** O bot não serve HTTP. Declarar um serviço faria o
   Fly esperar por um health check que nunca responde, e habilitaria auto-stop.

Alguns segundos de indisponibilidade por deploy são aceitáveis. Um anúncio
duplicado pingando um cargo não é.

### Monitoramento

- **Heartbeat** — o bot pinga o healthchecks.io a cada 60s a partir do mesmo
  event loop que sustenta o websocket. Se o processo morrer **ou o loop travar**,
  os pings param e o alerta dispara. Um health check HTTP não pegaria o segundo
  caso.
- **Webhook** — erros do client e desconexões de shard vão para um canal privado.

---

## Solução de problemas

| Sintoma | Causa provável |
| --- | --- |
| Comando não aparece no Discord | Faltou `pnpm run deploy-commands` |
| "Você não pode usar este comando aqui" | Está fora do canal da staff, ou sem o cargo de `ROLE_STAFF_ID` |
| Ninguém é notificado, mas o anúncio sai | Bot sem "Mencionar todos os cargos" no canal — rode `pnpm run verify` |
| Bot não sobe, erro de ambiente | Alguma variável faltando ou malformada; a mensagem diz qual |
| Funciona local, quebra no Docker | Espaço em volta do valor no `.env` — `--env-file` não apara, `dotenv` apara |

A recusa de comando é **genérica de propósito**: não revela qual canal é o certo
nem qual cargo faltou. Use `pnpm run verify` para diagnosticar.

---

## Documentação

| Arquivo | Conteúdo |
| --- | --- |
| [`docs/PRD.md`](docs/PRD.md) | Requisito de produto (v1.1) — fluxos, regras de negócio, escopo |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | As 14 decisões técnicas, com o porquê e as alternativas descartadas |
| [`AGENTS.md`](AGENTS.md) | Convenções de implementação e armadilhas do discord.js |
| [`CLAUDE.md`](CLAUDE.md) | Quickref das travas absolutas |
| [`docs/PRD-1.0.md`](docs/PRD-1.0.md) | Versão original do PRD, arquivada |

---

## Licença

Privado. Todos os direitos reservados.
