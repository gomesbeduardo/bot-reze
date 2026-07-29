# `/anuncio` — aviso temporário no canal de lives

Data: 2026-07-29 · Status: aprovado

## Problema

Imprevisto durante ou antes da live — atraso, queda de energia, live cancelada —
hoje é digitado à mão no canal de lives. Digitado à mão significa: sem embed, sem
padrão visual, sem menção ao cargo, e sem ninguém para apagar depois. O aviso
fica no canal indefinidamente, e semanas depois alguém lê "a live vai atrasar
20 minutos" como se fosse de hoje.

## Solução

Dois comandos novos, `/anuncio` e `/test-anuncio`, gerados do mesmo `CommandSpec`
como os três existentes. O aviso publica um embed no canal de lives, pinga
`@Live`, e se autodestrói ao fim de um prazo escrito no modal — 6h por padrão.

### Contrato

Modal "Publicar aviso":

| campo | tipo | obrigatório | observação |
| --- | --- | --- | --- |
| `titulo` | Short | sim | reusa `tituloField` |
| `mensagem` | Paragraph | **sim** | o texto é o ponto do aviso; título sozinho não avisa nada |
| `duracao` | Short | não | `30m`, `2h`, `1d`; número puro é lido como horas; em branco cai em 6h |

- Publica em `config.channels.lives` com `allowedMentions: { roles: [live] }`
  (RN-09). Imprevisto é informação urgente para quem optou pelo cargo.
- **Não exige live ativa.** Ao contrário do `/off` (D-02), o imprevisto acontece
  com ou sem live no ar — inclusive é o caso mais comum ("a live de hoje não vai
  acontecer").
- Produção gera log de auditoria (RN-12); teste não (RN-19). Os dois vêm de graça
  do orquestrador.

## Hierarquia no canal de lives

O canal passa a ter duas classes de mensagem do bot, com precedência explícita:
**o anúncio de live/off é soberano**. Um aviso nunca o remove; ele remove o
aviso.

| comando | apaga |
| --- | --- |
| `/live` | tudo do bot no canal — o anúncio anterior **e** os avisos |
| `/off` | idem |
| `/anuncio` | só avisos (mantém no máximo um ativo) |
| `/post` | nada (RN-07) |
| qualquer `/test-…` | nada (RN-19) |

Disso sai, sem código nenhum, o requisito de que o live/off apareça **acima** do
aviso: publicar live ou off limpa os avisos, então essa mensagem fica sendo a
mais recente do canal e todo aviso posterior nasce abaixo dela.

Três comportamentos de deleção não cabem num booleano, então
`PublishOptions.replacePrevious: boolean` vira:

```ts
replace: "tudo" | "avisos" | "nada"
```

`applyMode` continua forçando `"nada"` em modo teste — a garantia da RN-19 segue
morando num só lugar, no orquestrador.

### Classificação

O discriminador é o `author.name` do primeiro embed, comparado com
`config.embeds.aviso.title` (`⚠️ AVISO`). Não há colisão possível: `/live` usa
`🔴 AO VIVO`, `/off` não define author nenhum, e `/post` publica em outro canal.

`captureOwnMessages` ganha um predicado opcional de filtro. Nada mais muda nela:
o canal continua sendo a fonte de verdade (D-01).

### Correção obrigatória no `/off`

A checagem D-02 ("existe live ativa?") passa a filtrar `!isAviso`. Sem isso, um
aviso sozinho no canal fingiria ser uma live no ar e o `/off` publicaria um
encerramento de live que nunca começou — exatamente a afirmação falsa que a D-02
existe para evitar.

## Expiração sem estado

Não há volume no Fly e não haverá (D-01). O prazo, portanto, viaja **dentro da
mensagem**: um campo `Expira` no embed com o timestamp dinâmico do Discord,
`<t:unix:R>`.

Isso resolve duas coisas com um mecanismo só. O membro lê "expira em 6 horas",
contado pelo cliente dele, no fuso dele. E a vassoura faz o parse do mesmo
campo de volta para epoch. O que a pessoa vê é literalmente o que o bot obedece —
não existe estado paralelo para dessincronizar.

`startAvisoJanitor(client)`:

- roda a cada `config.avisos.janitorIntervalMs` (60s → precisão de ±1min);
- varre **só** o canal de lives, com o `sweepLimit` já existente;
- apaga o que for do bot **e** aviso **e** vencido, via `deleteMessages`, que já
  tolera `10008 Unknown Message`;
- erro vai para `sendAlert` e **nunca** derruba o intervalo — uma falha de rede
  não pode desligar a expiração até o próximo deploy;
- roda uma vez no `ClientReady`, para limpar o que venceu com o bot fora do ar;
- devolve `stop()`, chamado no shutdown, no mesmo formato do `startHeartbeat`.

Campo `Expira` ausente ou corrompido cai em `criação + 6h`. É a trava de
segurança: nenhum aviso pode ficar imortal por causa de um parse.

O canal da staff **nunca** é varrido. O aviso de `/test-anuncio` fica lá para
sempre, coerente com "teste não apaga nada" (D-19) — e o canal da staff é o log
de auditoria, não um canal de anúncios.

## Arquivos

**Novos**

- `src/commands/anuncio.ts` — o `CommandSpec`.
- `src/services/aviso.ts` — `isAviso`, `expiryOf`, `expiredAvisos`. Puros, sem
  I/O, testáveis com clock fixo (D-10).
- `src/services/expire-avisos.ts` — `startAvisoJanitor`, a única parte com I/O.

**Tocados**

- `src/lib/input.ts` — `parseDuracao` (5min ≤ d ≤ 7d) e `avisoInputSchema.strict()`.
- `src/embeds/announcement.ts` — `buildAvisoEmbed(input, expiraEm)`. O instante
  vem por parâmetro, não de `Date.now()` dentro do builder, para o builder seguir
  puro.
- `src/commands/fields.ts` — campos de mensagem obrigatória e de duração.
- `src/commands/index.ts` — `anuncioSpec` na lista; os dois comandos saem de graça.
- `src/services/announce.ts` — `replace` e o predicado de `captureOwnMessages`.
- `src/commands/run-announcement.ts` — `replace` no plano e no `applyMode`.
- `src/commands/off.ts` — filtro `!isAviso` na checagem D-02.
- `src/config/index.ts` — `colors.aviso`, `embeds.aviso`, `avisos.*`.
- `src/index.ts` — liga e desliga a vassoura.

Nenhuma variável de ambiente nova. O prazo padrão e os limites são
comportamento, não voz de quem usa o bot, então ficam em `config.ts` e não no
ambiente (D-20 não se aplica).

## Testes

- `parseDuracao`: `30m`, `2h`, `1d`, `3`, número fracionário, unidade
  desconhecida, abaixo do mínimo, acima do máximo, texto lixo.
- `buildAvisoEmbed`: author de aviso, campo `Expira` com o epoch correto para um
  clock fixo, ausência de thumbnail.
- `isAviso`: verdadeiro para embed de aviso; falso para live, off e mensagem sem
  embed.
- `expiredAvisos`: na fronteira exata do prazo; ignora não-avisos; usa o fallback
  de 6h quando o campo falta.
- `announce`: cada um dos três escopos de `replace`.
- `run-announcement`: modo teste força `"nada"`.
- `off`: recusado quando o canal só tem aviso.

## Depois do merge

`pnpm deploy-commands`. Comando novo não se registra sozinho — o deploy do Fly
sobe o código e nada mais.

## Consequência aceita

Com `@Live` ligado e no máximo um aviso ativo, três imprevistos seguidos são três
notificações. Foi decidido conscientemente: o custo de silenciar o cargo é menor
que o de ninguém saber que a live caiu. Se incomodar na prática, o ajuste é
trocar `roleId` por `null` em `anuncio.ts` — uma linha.
