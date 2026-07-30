# AGENTS.md — Discord Announcement Bot

> Adaptado da estrutura de `mthbgomes/init`. O gerador original assume
> Next.js + Prisma + React; apenas os módulos agnósticos de stack
> (`agent-workflow`, `security-baseline`, `code-conventions`, `error-handling`,
> `testing-core`, `git-workflow`) foram aproveitados e reescritos para o contexto
> de bot. Decisões e seus porquês vivem em `docs/DECISIONS.md`.

---

## Stack

| Camada | Lib | Versão |
| --- | --- | --- |
| Runtime | Node + pnpm | 24 / 10 |
| Linguagem | TypeScript | 5 |
| Discord | discord.js | 14 |
| Validação | Zod | 4 |
| Testes | Vitest + coverage v8 | 4 |
| Lint/format | Biome | 2 |
| Container | Docker (multi-stage) | — |
| Host | Fly.io | — |

**Nunca usar npm ou yarn** — sempre pnpm. Lockfile é `pnpm-lock.yaml`.

Módulos ESM (`"type": "module"`). Configs gerados pelos inicializadores oficiais
(`pnpm init`, `tsc --init`, `biome init`) com deltas mínimos por cima — não
escrever config do zero à mão.

`pnpm run verify` checa token, canais, cargos e permissões contra a API do
Discord, sem publicar nada. Rodar depois de qualquer mudança no `.env`.

⚠️ Scripts sempre com `pnpm run <script>`. `pnpm doctor`, `pnpm check` e outros
colidem com comandos embutidos do pnpm e executam a coisa errada, silenciosamente.

---

## Estrutura de pastas

```
src/
 ├── commands/        # um arquivo por slash command: data + execute
 │    ├── live.ts
 │    ├── off.ts
 │    └── post.ts
 ├── events/          # handlers do client (ready, interactionCreate, error)
 ├── services/        # lógica que fala com a API do Discord
 │    ├── announce.ts # captura → publica → deleta (D-14)
 │    ├── confirm.ts  # preview + botões + coleta do clique (D-13)
 │    └── audit.ts    # log no canal da staff (D-12)
 ├── embeds/          # builders puros — sem I/O, 100% testáveis
 ├── config/          # env validado + constantes do servidor
 ├── utils/
 ├── deploy-commands.ts   # script avulso de registro (nunca roda no boot)
 └── index.ts
```

**Regra de camadas**: `embeds/` é puro e não importa `discord.js` além de
`EmbedBuilder`. `services/` concentra toda chamada de rede. `commands/` orquestra
e não constrói embed inline.

---

## Travas do Discord

As quatro armadilhas que quebram um bot em produção. Não são preferências.

### 1. `deferReply` é a primeira linha de todo handler

O Discord invalida a interação em **3 segundos**. Deletar mensagens + publicar
embed passa disso com folga.

```ts
await interaction.deferReply({ flags: MessageFlags.Ephemeral })
// ... trabalho ...
await interaction.editReply('Anúncio publicado.')
```

Nunca `interaction.reply()` em handler que faz I/O. Nunca `ephemeral: true`
(depreciado no v14) — usar `flags: MessageFlags.Ephemeral`.

**A única exceção é o modal** (D-16). `showModal` precisa ser a *primeira*
resposta da interação — deferir já responde, e o Discord recusa o modal depois
disso. A ordem vira:

```ts
const auth = authorize(interaction)          // síncrono: nenhuma ida à rede
if (!auth.allowed) return interaction.reply({ content: auth.reason, flags: MessageFlags.Ephemeral })

await interaction.showModal(modal)           // 1ª resposta da interação
const submitted = await interaction.awaitModalSubmit({ time, filter })
await submitted.deferReply({ flags: MessageFlags.Ephemeral })   // 1ª linha da 2ª interação
```

Os 3 segundos valem nos dois pontos. **Qualquer `await` de rede antes do
`showModal` quebra isto** — é o que torna a autorização síncrona um requisito, e
não um detalhe.

### 2. Menção vai no `content`, nunca no embed

**Embed não notifica ninguém.** Um `<@&ID>` dentro de `description` renderiza o
nome do cargo e não dispara notificação alguma — o que silenciosamente viola a
RN-09 sem erro nenhum no log.

```ts
await channel.send({
  content: `<@&${config.roles.live}>`,   // ← é isto que pinga
  embeds: [buildLiveEmbed(input)],
  allowedMentions: { roles: [config.roles.live] },
})
```

### 3. `allowedMentions` sempre explícito

Sem ele, a menção pode ser suprimida. E ele é também a trava de segurança: só o
que está listado pode pingar. Nunca omitir, nunca usar `parse: ['everyone']`.

Isso vale igualmente para publicação que **não** notifica ninguém — caso do
`/off` (D-15). O correto é `allowedMentions: { parse: [] }`; omitir o campo
entrega a decisão ao default do Discord.

### 4. Mensagem já deletada não é erro

Se alguém apagou o anúncio na mão, `.delete()` estoura `10008 Unknown Message`.
É estado esperado, não falha:

```ts
import { RESTJSONErrorCodes } from 'discord.js'

try {
  await message.delete()
} catch (error) {
  if (error.code !== RESTJSONErrorCodes.UnknownMessage) throw error
  // já não existe — o objetivo (mensagem ausente) está cumprido
}
```

---

### 5. Interação de botão também expira em 3s

A regra dos 3 segundos não vale só para o comando — vale para **toda** interação.
O handler do botão Publicar faz I/O (publica, deleta, loga), então:

```ts
const click = await reply.awaitMessageComponent({
  filter: (i) => i.user.id === interaction.user.id,
  time: 120_000,
})
await click.deferUpdate()   // ← primeira linha, antes de qualquer I/O
```

---

## Fluxo de publicação

Todo comando segue a mesma sequência. Nenhum passo é opcional.

```
1. authorize (síncrono) → showModal → aguarda envio → deferReply efêmero
2. valida canal (staff) → valida cargo → valida input (Zod)
3. monta o embed  ────────────────┐
4. exibe preview + botões          │ mesmo objeto,
5. aguarda clique (2 min)          │ construído uma vez
6. deferUpdate                     │
7. captura mensagens antigas       │
8. publica ◄───────────────────────┘
9. deleta as capturadas   (só /live e /off, e nunca em teste)
10. loga no canal da staff
11. editReply: remove componentes, confirma
```

**Passos 7-8-9 nessa ordem** (D-14): capturar antes de publicar dispensa excluir
a mensagem nova da varredura; publicar antes de deletar garante que uma falha
deixe o canal com embed a mais, nunca a menos.

**O embed dos passos 3-4-8 é o mesmo objeto.** Reconstruí-lo entre o preview e a
publicação abre espaço para divergência — e um preview que mente é pior que
nenhum.

`/post` pula o passo 9: o canal de posts é histórico permanente (RN-07).

### Timeout e cancelamento

- `awaitMessageComponent` estoura `InteractionCollectorError` em 2 minutos.
  Capturar, editar o reply para "expirado" e **remover os componentes** — botão
  órfão que não responde é pior que botão ausente.
- Cancelar edita o reply e encerra. Não publica, não loga (D-12).
- `custom_id` sempre carrega o `interaction.id`
  (`publish:${interaction.id}`) — dois comandos simultâneos não podem colidir.
- Após o clique, componentes são removidos antes de qualquer coisa: impede
  duplo-clique publicar duas vezes.

---

## Restrição de canal

Todos os comandos só executam no canal da staff (D-11). Duas camadas:

- **Código** (autoritativo): `interaction.channelId !== config.channels.staff`
  → recusa efêmera. Mensagem genérica, sem revelar qual é o canal correto.
- **Nativo** (UX): Configurações do Servidor → Integrações → bot → sobrescrita
  por canal. Esconde o comando dos demais canais. Não é segurança — o admin do
  servidor pode alterar.

---

## Log de auditoria

Após publicação bem-sucedida, o bot posta no canal da staff:

```
📋 @autor publicou /live — "Título" → #lives · 20:03
```

Registra: autor, comando, título, canal de destino, horário. **Sem menção de
cargo** — o log não deve notificar ninguém, então `allowedMentions: { parse: [] }`.

Cancelamento, timeout e recusa **não** são logados — ruído sem sinal. Audita-se o
que foi ao ar.

Falha ao logar **não** desfaz a publicação: o anúncio já saiu, e um log ausente é
menos grave que um estado inconsistente. Capturar, registrar no `console.error` e
seguir.

---

## Intents e permissões

**Intents**: apenas `GatewayIntentBits.Guilds`. O bot não lê conteúdo de
mensagem — nada de intents privilegiadas, nada de aprovação da Discord.

**Permissões** (ver `docs/DECISIONS.md` D-07, D-08):

| Permissão | Por quê |
| --- | --- |
| View Channel | ler os canais de anúncio **e o da staff** |
| Send Messages | publicar e escrever o log |
| Embed Links | renderizar os embeds |
| Read Message History | varrer as próprias mensagens (D-01) |
| Mention All Roles | **override de canal**, só nos dois canais de anúncio — não no da staff |

**Nunca pedir `Manage Messages`** — o bot só deleta as próprias mensagens, o que
não a exige. Pedi-la daria poder de apagar qualquer mensagem do servidor.

---

## Registro de comandos

Guild-scoped, via `Routes.applicationGuildCommands(clientId, guildId)` —
propaga instantaneamente, ao contrário do global (cache de ~1h).

Roda **por script manual** (`pnpm deploy-commands`), nunca no boot. Registrar a
cada start desperdiça rate limit e torna o startup dependente de uma escrita.

---

## Tratamento de erros

Nenhum erro cru chega ao usuário. O `editReply` é a fronteira — mensagem de
stack trace ali vaza estrutura interna dentro do Discord.

- **Handler de comando** — `try/catch` em volta, `editReply` com mensagem
  amigável, `console.error` com o erro real.
- **Erro de permissão (RN-01)** — mensagem genérica, sem revelar qual cargo
  faltou nem que o canal existe.
- **Erro de Zod** — traduzir para linguagem de usuário ("o link precisa começar
  com http:// ou https://"), nunca despejar o `ZodError`.
- **`error` / `shardDisconnect` do client** — nunca engolir: dispara o webhook de
  alerta (D-05).

Erro não capturado no top-level derruba o processo — e isso é **correto**: o Fly
reinicia, e o heartbeat perdido gera alerta. Prefira crashar a operar em estado
inconsistente.

---

## Validação

Todo input de slash command passa por Zod `.strict()` antes de qualquer chamada
de API.

- **Título** — obrigatório, não-vazio após trim, ≤256 chars (limite do Discord).
- **Mensagem** — opcional, ≤4096 chars (limite de `description`).
- **Link** — opcional, mas se presente **precisa** ser `http(s)` válido. O
  Discord **rejeita o embed inteiro** se `url` não for URL válida; sem validação
  prévia, o comando falha por inteiro por causa de um typo.

O env também é validado com Zod no boot. Falta de variável obrigatória derruba o
processo imediatamente, com mensagem clara — nunca `process.env.X!`.

---

## Segurança

- `.env.example` é a baseline — apenas chaves documentadas, zero valores reais.
- Token do bot **só** em variável de ambiente. Nunca em `config.ts`, nunca no git.
- Em produção, secrets via `fly secrets set` — não via `fly.toml`.
- Token vazado se revoga no Developer Portal e se rotaciona; não há mitigação
  parcial.
- `allowedMentions` explícito em toda publicação (trava contra menção acidental).
- Autorização checada em código, não só em `default_member_permissions` (D-06).

---

## Testes

### Escolher a camada certa

**Puro (`embeds/`, `utils/`, validação)** — default. Sem mock, execução direta.
Cobrir: cada variante de embed com e sem campos opcionais, limites de tamanho,
link válido/inválido.

**Handler com discord.js mockado** — para todo arquivo em `commands/`. Cobrir
obrigatoriamente:

1. `deferReply` é chamado **antes** de qualquer I/O.
2. Cargo não autorizado → recusa, e **nenhuma** publicação acontece.
3. A menção está em `content`, não no embed, e `allowedMentions` bate com o cargo.
4. Mensagem anterior inexistente (`10008`) → fluxo continua, não lança.
5. `/live` e `/off` deletam tudo do bot no canal (anúncio anterior **e** avisos);
   `/anuncio` deleta só avisos; `/post` **nunca** deleta (RN-07, D-22).
6. `/off` sem live ativa → recusa sem publicar (D-02). Aviso não conta como live
   ativa (D-22).
7. Comando fora do canal da staff → recusa sem publicar (D-11).
8. **Cancelar não publica nada** — nem anúncio, nem log.
9. **Timeout não publica nada** e remove os componentes.
10. Publicação ocorre **antes** da deleção das antigas (D-14).
11. O embed publicado é o mesmo exibido no preview (D-13).
12. Falha no log **não** impede nem desfaz a publicação (D-12).
13. `showModal` acontece **antes** de qualquer I/O, e a autorização antes dele (D-16).
14. Modal fechado sem enviar → nada publicado, nada a editar na tela.
15. Campo opcional em branco vira chave **ausente**, não `""` (D-16).
16. `/test-…` publica no canal da staff, com `roleId: null` e
    `replace: "nada"`, e **não** gera log (D-19). São as invariantes que
    protegem o canal da staff de ter o log apagado.
17. A vassoura de avisos varre **apenas** o canal de lives, nunca o da staff
    (D-21) — lá moram o log de auditoria e o aviso de `/test-anuncio`.
18. Aviso com campo `Expira` ausente ou ilegível expira em `publicação + 6h`.
    Nenhum caminho produz aviso imortal (D-21).

### Convenções

- Arquivos `*.test.ts` (nunca `*.spec.ts`).
- `vi.mock(...)` **antes** do import do código sob teste (Vitest faz hoisting).
- `beforeEach(() => vi.clearAllMocks())` em toda suite.
- Mocks tipados via `vi.mocked(fn)` — sem `as any`.
- Descrições em PT-BR são aceitas. `it` descreve comportamento, não implementação.

---

## Convenções de código

- **Imports relativos com extensão `.js`** — `import { config } from '../config/index.js'`.
  O projeto é ESM (`type: module` + `module: nodenext`), onde a extensão é
  obrigatória e o TS resolve o `.js` para o `.ts` correspondente.
  Não há alias `@/*`: fazê-lo funcionar em runtime exigiria `tsc-alias`
  reescrevendo caminhos no build, e maquinaria de build não se paga numa árvore
  de ~15 arquivos. (O alias do projeto LMS vem do Next.js, que já o traz pronto.)
- Arquivos em `kebab-case.ts`. Types em `PascalCase`. Resto em `camelCase`.
- Funções descrevem o quê, não o como: `clearPreviousAnnouncements()` >
  `fetchAndFilterAndDeleteMessages()`.
- Zero valor mágico: cores, emojis, textos padrão e IDs saem de `config/`.
- Sem `any`. Sem `!` de non-null assertion — validar e estreitar.

---

## Git workflow

```
feature/<nome> → PR → staging → merge → draft PR staging → main → merge
                      ↓                        ↓
                 CI obrigatório           CI obrigatório
```

- Nunca commitar direto em `staging` ou `main`.
- Feature branch sempre a partir de `staging`.
- Feature nova roda em worktree dedicada (`.claude/worktrees/<nome>`).
- CI bloqueia merge se falhar (lint + typecheck + test).
- Commits em Conventional Commits: `feat:`, `fix:`, `refactor:`, `test:`,
  `docs:`, `chore:`. Atômicos.
- Pré-PR local: `pnpm check && pnpm typecheck && pnpm test`.

---

## Deploy

Imagem Docker multi-stage → deploy no Fly.io.

**Invariantes não-negociáveis** (ver D-04):

- `count = 1`. Nunca escalar. Duas instâncias = anúncio duplicado pingando cargo.
- Estratégia **immediate/recreate**, nunca rolling.
- **Sem `[http_service]`** no `fly.toml` — o bot não serve HTTP. Isso também
  impede o auto-stop do Fly.
- Secrets via `fly secrets set`, jamais versionados.

### Atualizar configuração

Nenhum valor de configuração vive no repositório (D-20), então mudar a despedida
do `/off`, trocar um canal ou girar o token são todos a mesma operação: editar o
`.env` e mandar para o Fly.

```
pnpm secrets:push              # envia o .env inteiro; pede confirmação
pnpm secrets:push --dry-run    # valida e lista as chaves, sem enviar
pnpm secrets:push --stage      # grava sem reiniciar; aplica no próximo deploy
pnpm secrets:push outro.env    # confere um arquivo alternativo
```

- **Valida antes de enviar**, com o mesmo `loadEnv` do boot. Uma URL malformada
  ou uma chave em branco falha no terminal, e não num laço de restart em
  produção.
- **Chave vazia é recusada.** `EMBED_THUMBNAIL_URL=` não é "sem thumbnail": é uma
  string vazia que o `z.url()` rejeita. Opcional significa **ausente** — apague
  ou comente a linha.
- **Um restart, não um por chave**: todos os pares vão numa única chamada do
  `fly secrets set`, como argumentos, sem shell no meio. Valor com espaço,
  acento, aspas ou quebra de linha passa intacto.
- **Nunca imprime valores**, só nomes de chave.
- **Adiciona e sobrescreve, nunca remove.** Chave que saiu do `.env` continua no
  Fly com o valor antigo — removê-la é `fly secrets unset CHAVE`.

`pnpm deploy-commands` continua sendo um passo separado: secrets são
configuração, slash command é registro na API do Discord.

---

## Observabilidade

- **Heartbeat**: ping em healthchecks.io a cada 60s, a partir do event loop do
  client. Ping ausente → alerta por e-mail. Pega processo morto e loop travado.
- **Webhook de alerta**: eventos `error` e `shardDisconnect` publicam num canal
  privado do Discord.
- Logs estruturados em stdout (o Fly agrega). Nunca logar o token nem conteúdo
  completo de interação.

---

## Workflow de agentes

Três arquivos cobrem o contrato entre humano e agente:

- **CLAUDE.md** — quickref + travas absolutas. O que nunca fazer, o que sempre
  fazer, ponteiros para este arquivo.
- **AGENTS.md** — esta doc. Consultar quando o CLAUDE.md não cobrir o caso.
- **LESSONS.md** — cronológico, mais recente no topo. Erros e regras aprendidos
  durante o desenvolvimento, com data e contexto.

Decisão de processo aprendida na prática entra em `LESSONS.md`. Quando vira regra
permanente, sobe para `CLAUDE.md` (trava) ou `AGENTS.md` (detalhe).
Decisão de arquitetura, com o porquê, vai para `docs/DECISIONS.md`.
