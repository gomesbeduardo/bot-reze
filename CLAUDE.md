# CLAUDE.md — Discord Announcement Bot

> Quickref. Convenções completas em `AGENTS.md`. Decisões e porquês em `docs/DECISIONS.md`.
> Requisito de produto em `docs/PRD.md`.

Bot privado de anúncios para um único servidor Discord. Quatro comandos —
`/live`, `/off`, `/post`, `/anuncio` — cada um com um gêmeo `/test-…` que publica
no canal da staff sem notificar ninguém (D-19). Os campos são preenchidos em
**modal**, não em opção de slash (D-16). Node + TypeScript + discord.js v14, no
Fly.io.

## Travas absolutas

Não negociáveis. Cada uma já quebrou um bot em produção:

- **`deferReply({ flags: MessageFlags.Ephemeral })` é a primeira linha de todo
  handler** — a interação expira em 3s. Nunca `interaction.reply()` antes de I/O.
  Nunca `ephemeral: true` (depreciado no v14).
- **A única exceção é o modal**: `showModal` precisa ser a **primeira** resposta
  da interação — deferir antes faz o Discord recusá-lo (D-16). A ordem é
  `authorize() → showModal → (envio) → deferReply`. Só funciona porque
  `authorize()` é síncrono. **Nenhum I/O pode entrar antes do `showModal`.**
- **Menção de cargo vai no `content`, nunca dentro do embed** — embed não
  notifica ninguém. Falha silenciosa que viola a RN-09 sem erro no log.
- **`allowedMentions` sempre explícito**, listando só os cargos pretendidos.
  Nunca omitir, nunca `parse: ['everyone']`. Publicação que não notifica leva
  `{ parse: [] }` — omitir deixa o default do Discord decidir.
- **Interação de botão também expira em 3s** — `deferUpdate()` é a primeira
  linha do handler de botão, igual ao `deferReply` do comando.
- **`10008 Unknown Message` não é erro** — mensagem já deletada é estado
  esperado. Capturar por `RESTJSONErrorCodes.UnknownMessage` e seguir.
- **Publicar antes de deletar** — capturar a lista antiga, publicar, então
  deletar a lista capturada. Deletar primeiro arrisca canal vazio com a live no
  ar (D-14).
- **"Mensagem do bot no canal de lives" não é mais sinônimo de "anúncio de
  live"** — desde o `/anuncio`, o canal tem duas classes de mensagem. Toda
  varredura precisa dizer qual delas quer, via o filtro de `captureOwnMessages`
  ou o `replace` do plano (D-22). Presumir o antigo sinônimo é o que fazia o
  `/off` encerrar uma live que nunca começou.
- **O aviso é sacrificável; o anúncio de live/off não** — `/live` e `/off` usam
  `replace: "tudo"`, `/anuncio` usa `"avisos"` e nunca toca no anúncio (D-22).
- **O prazo do aviso vive no embed, não em disco nem em `setTimeout`** — campo
  `Expira` com `<t:unix:R>` (D-21). Um timer de 6h morre no primeiro deploy e
  deixa o aviso no canal para sempre. Campo ilegível cai em `publicação + 6h`:
  nenhum aviso pode ficar imortal.
- **O embed do preview é o mesmo que vai ao ar** — construído uma vez pelo
  builder e reaproveitado. Preview divergente é pior que preview nenhum (D-13).
- **Nunca escalar além de 1 instância** — duas réplicas publicam o anúncio duas
  vezes e pingam o cargo duas vezes. Deploy sempre recreate, nunca rolling.
- **Nunca pedir a permissão `Manage Messages`** — o bot só deleta as próprias
  mensagens, o que não a exige. Pedi-la dá poder sobre o servidor inteiro.
- **Token só em variável de ambiente** — nunca em `config.ts`, nunca no git,
  nunca no `fly.toml`. Em produção, `pnpm secrets:push` (que valida o `.env` com
  o schema do boot antes de enviar) ou `fly secrets set` para uma chave só.
- **Texto de apresentação também vem do ambiente** (D-20) —
  `OFF_DEFAULT_MESSAGE`, `EMBED_THUMBNAIL_URL`, `STREAMER_NAME`. O literal em
  `config.ts` é só fallback neutro; o valor real nunca entra no repositório, e
  `.env.example` documenta a chave sem o valor.
- **Todo input de comando validado com Zod `.strict()`** antes de qualquer
  chamada de API. Link inválido faz o Discord rejeitar o embed inteiro.
- **Campo de modal em branco volta como `""`, não `null`** — `readModalFields`
  omite a chave. Com `exactOptionalPropertyTypes`, `{ mensagem: "" }` passa por
  `.optional()` e vira descrição vazia no embed.
- **Comando novo ou campo novo exige `pnpm deploy-commands`** — o deploy do Fly
  sobe o código, mas não registra slash command nenhum.
- **Nunca usar npm ou yarn** — sempre pnpm.

## Regras de negócio que o código precisa honrar

- **RN-06** — o canal de lives tem **exatamente um** anúncio ativo. Garantido por
  varredura do canal antes de publicar, não por ID salvo em arquivo (D-01). Os
  avisos do `/anuncio` não contam para essa conta — são outra classe de mensagem
  (D-22).
- **RN-07** — o canal de posts é histórico permanente. `/post` **nunca** deleta.
- **RN-09** — menção obrigatória em toda publicação que convoca: `/live` e
  `/anuncio` pingam `@Live`, `/post` pinga `@Posts`. **`/off` não pinga ninguém**
  (D-15) — publica com `allowedMentions: { parse: [] }`, nunca omitindo o campo.
- **RN-18** — `/off` aceita `mensagem` de agradecimento opcional; sem ela, cai na
  despedida de `OFF_DEFAULT_MESSAGE` (D-20). O encerramento nunca sai sem
  despedida.
- **RN-19** — os comandos `/test-…` publicam no canal da staff, **sem menção e
  sem apagar nada**. As três garantias moram no orquestrador
  (`run-announcement.ts`), nunca em cada comando — em especial
  `replace: "nada"`, porque no canal da staff apagar "mensagens anteriores do
  bot" apagaria o log de auditoria (D-19). A vassoura de avisos também nunca
  varre o canal da staff (D-21).
- **Teste não gera log de auditoria** — a RN-12 audita o que foi ao ar.
- **RN-20** — o aviso do `/anuncio` é temporário e expira sozinho: prazo do modal
  ou 6h (D-21). `/anuncio` **não** exige live ativa — o imprevisto mais comum
  acontece sem live no ar.
- **`/off` sem live ativa é recusado** — não publica e não pinga (D-02). "Live
  ativa" exclui avisos (D-22).
- **RN-01** — autorização checada em **código**, não só em
  `default_member_permissions` (que o admin do servidor pode sobrescrever).
- **Comandos só no canal da staff** — outro canal → recusa efêmera (D-11).
- **Nada é publicado sem confirmação** — preview efêmero com botões
  Publicar/Cancelar; o ping só sai após o clique (D-13).
- **Toda publicação gera log** no canal da staff: autor, comando, título,
  destino, horário. Cancelamento não é logado (D-12).

## Ponteiros

- **Armadilhas do discord.js** → `AGENTS.md` § Travas do Discord
- **Intents e permissões** → `AGENTS.md` § Intents e permissões, `DECISIONS.md` D-07, D-08
- **Registro de comandos** → `AGENTS.md` § Registro de comandos
- **Testes** → `AGENTS.md` § Testes
- **Deploy Fly.io** → `AGENTS.md` § Deploy, `DECISIONS.md` D-04
- **Alertas e heartbeat** → `AGENTS.md` § Observabilidade, `DECISIONS.md` D-05
- **Git workflow** → `AGENTS.md` § Git workflow
