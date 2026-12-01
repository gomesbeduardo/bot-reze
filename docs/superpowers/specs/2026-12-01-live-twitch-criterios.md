# Twitch: anúncio automático de live (parte 2 de 2: critérios e testes)

Data: 2026-12-01 · Status: rascunho (aguarda aprovação do responsável)

Ordem de leitura: parte 1, `2026-12-01-live-twitch-design.md` (decisões,
termos, regras RN-27 a RN-35, configuração), depois esta. Legenda [C], [I] e
[P] e os nomes de regra são os da parte 1.

## Critérios de aceite

Fixtures usadas nos critérios e nos testes:

- Canal-alvo `C`, cargo `R`, `OFF_DEFAULT_MESSAGE = "Obrigada por assistir!"`.
- **L1:** `{ id: "41375541868", type: "live", title: "Jogando com o chat",
  game_name: "Just Chatting", started_at: "2026-12-01T20:00:00Z" }`.
- **L2:** igual, com `id: "41375549999"` e `started_at: "2026-12-01T22:00:00Z"`.
- **A1:** anúncio Twitch de L1 já publicado em `C` (marcador `Twitch
  #41375541868`, título "Jogando com o chat").

| ID | Regra | Given / When / Then |
| --- | --- | --- |
| C1 | RN-28 | Dado L1 e `C` sem mensagens do bot, quando o poll roda às 20:04:59Z, então nenhuma escrita no Discord. |
| C2 | RN-28, 29, 30 | Dado o mesmo, quando o poll roda às 20:05:00Z, então sai 1 mensagem em `C` com `content` `<@&R>`, `allowedMentions { roles: [R] }`, título "Jogando com o chat", marcador de L1, e 1 log na staff. |
| C3 | RN-27 | Dado A1 e L1 sem mudança, quando o poll roda, então nenhuma escrita. |
| C4 | decisão 8 | Dado L1 visto às 20:03:00Z e `offline` às 20:04:00Z, então nenhuma escrita e nenhum log nos dois polls. |
| C5 | decisão 8 | Dado L2 e `C` vazio, quando o poll roda às 22:04:59Z, nada; às 22:05:00Z, publica. |
| C6 | RN-27 linha 2 | Dado anúncio manual ativo em `C` e L1 às 20:30:00Z, então nenhuma escrita. |
| C7 | RN-32 | Dado A1 e snapshot de L1 com `title: "Agora: Zelda"`, então 1 `message.edit` com o título novo, `content` e marcador iguais, `allowedMentions { parse: [] }`, nenhuma mensagem nova e nenhum log. |
| C8 | RN-31 | Dado A1 e `offline` no 5º poll seguido, então sai 1 encerramento em `C`: descrição "Obrigada por assistir!", marcador de L1, sem `content`, `allowedMentions { parse: [] }`; depois A1 é deletado; 1 log. A publicação vem antes da deleção. |
| C9 | RN-33 | Dado em `C` um encerrado com marcador `Twitch #41375541868` e L1 às 21:00:00Z, então nenhuma escrita. |
| C10 | RN-33, 35 | Dado A1 no canal de lives, quando a staff confirma `/off` com mensagem "Valeu, até amanhã", então o preview e a publicação mostram o mesmo embed com essa mensagem e o marcador de L1, sem ping; A1 é deletado; o log sai com o autor da staff. |
| C11 | RN-33 | Dado um encerrado com marcador de L1 e snapshot L2 às 22:05:00Z, então publica L2 e o encerramento antigo é deletado. |
| C12 | decisão 4 | Dado L1 e processo recém-iniciado sem memória: poll às 20:03:30Z não escreve; poll às 20:05:30Z publica 1 vez. Dado A1 e outro reinício, poll às 20:07:00Z não escreve. |
| C13 | RN-34 | Dado A1 e a consulta devolvendo 503, então nenhuma escrita no Discord (A1 continua, sem encerramento). |
| C14 | RN-34 | Dado 401 na consulta, então o token é renovado 1 vez e a consulta repetida; com sucesso, a decisão segue a tabela e não há alerta. |
| C15 | RN-34 | Dado `data[0]` com `type: "live"` e sem `started_at`, então é falha: nenhuma escrita. |
| C16 | Configuração | Sem as cinco chaves: boot conclui, 1 aviso no log, nenhum poll. Com três das cinco: boot falha citando as duas que faltam. Com as cinco: o poll roda. |
| C17 | RN-27 linha 1 | Dado anúncio manual ativo e A1 juntos em `C`, então A1 é deletado, nada é publicado e não há log. |
| C18 | RN-35 | Dado canal-alvo `C` diferente do canal de lives, anúncio manual ativo no canal de lives e L1 às 20:05:00Z, então publica em `C`. E `/off` no canal de lives não deleta nada em `C`. |
| C19 | RN-28 | Dado L1 com `started_at` 60 s no futuro em relação ao poll, então nenhuma escrita. |
| C20 | RN-29 | Dado L1 com `title: ""` às 20:05:00Z, então publica com o título "Ao vivo na Twitch". |
| C21 | D-14 | Dado L1 às 20:05:00Z e o envio ao Discord falhando, então nada é deletado; no poll das 20:06:00Z, com o envio funcionando, publica 1 vez. |
| C22 | RN-35 | Dado A1 no canal de lives, quando a staff envia o modal do `/live`, então resposta efêmera de recusa, 0 envios e 0 deleções no canal, e o `showModal` continua sendo a primeira resposta da interação. |
| C23 | decisão 14 | Dado `C` sem anúncio (o `/off` tirou o manual, sem marcador) e L1 às 23:01:00Z, então publica (linha 10). Risco aceito. |
| C24 | RN-35 | Dado L1 no ar, quando a staff roda `/test-live-twitch` às 20:01:00Z, então 1 envio no canal da staff com o embed do C28, `allowedMentions { parse: [] }`, 0 deleções, 0 logs. Com `{data: []}`, resposta efêmera "Twitch respondeu: offline" e 0 envios. |
| C25 | RN-34 | Dado A1 e 503 em 3 polls seguidos, então 1 alerta no 3º e nenhum no 1º e no 2º; no 4º poll com 200, 1 aviso de recuperação. Dado 503, 200, 503, 200, então 0 alertas. |
| C26 | RN-27 linha 5 | Dado A1 e snapshot L2, então 1 `message.edit` em A1 com marcador `Twitch #41375549999` e o título de L2, `allowedMentions { parse: [] }`, 0 envios, 0 logs. |
| C27 | RN-31 | Dado A1 e `{data: []}` em 4 polls seguidos e L1 no 5º, então 0 escritas nos cinco. Dado A1 e `{data: []}` em 5 polls seguidos, então 1 encerramento, no 5º. Dado offline, offline, falha 503, offline, offline, offline, então o encerramento sai no 6º poll (a falha não conta nem zera). |
| C28 | embed | Dado L1 com `thumbnail_url` `https://static-cdn.jtvnw.net/previews-ttv/live_user_x-{width}x{height}.jpg` às 20:05:00Z, então o embed tem author "🟣 AO VIVO NA TWITCH", cor `0x9146FF`, título "Jogando com o chat" com URL `https://www.twitch.tv/<login>`, campo Categoria "Just Chatting", imagem `…live_user_x-1280x720.jpg?t=1796155500` e rodapé `<STREAMER_NAME> · Twitch #41375541868`. Com `game_name: ""`, sem campo Categoria. |

## Testes de aceite

Todos unitários, com `fetch` e relógio injetados e canal falso, ao lado do
código (padrão do repo, `*.test.ts`). Caminhos sugeridos em
`src/services/twitch/` [I]. Limite da prova: nenhum deles toca a Twitch nem o
Discord reais; o primeiro anúncio real em produção fica como não verificado até
ser observado.

| ID | Critério | Entrada | Resultado esperado | Arquivo |
| --- | --- | --- | --- | --- |
| T1 | C1 | L1, canal vazio, agora 20:04:59Z | decisão "nada"; 0 envios | `state.test.ts` |
| T2 | C2 | L1, canal vazio, agora 20:05:00Z | "publicar"; 1 envio com `content`, `allowedMentions`, título e rodapé do C2; 1 log | `state.test.ts`, `poll.test.ts` |
| T3 | C3 | L1, A1, agora 20:05:40Z | "nada"; 0 escritas | `state.test.ts` |
| T4 | C4 | L1 às 20:03:00Z, `{data: []}` às 20:04:00Z, canal vazio | "nada" nas duas; 0 logs | `poll.test.ts` |
| T5 | C5 | L2, canal vazio, 22:04:59Z e 22:05:00Z | "nada", depois "publicar" | `state.test.ts` |
| T6 | C6 | L1, anúncio manual ativo, 20:30:00Z | "nada" | `state.test.ts` |
| T7 | C7 | A1, L1 com título "Agora: Zelda" | 1 `edit`; 0 envios; 0 logs; rodapé `Twitch #41375541868` intacto | `poll.test.ts` |
| T8 | C8 | A1, `{data: []}` | ordem observada: envio do encerramento, depois `delete` de A1; embed e menções do C8; 1 log | `poll.test.ts` |
| T9 | C9 | L1, encerrado com `Twitch #41375541868`, 21:00:00Z | "nada" | `state.test.ts` |
| T10 | C10 | A1 no canal de lives, `/off` com "Valeu, até amanhã" | embed do preview igual ao publicado, com marcador; `allowedMentions { parse: [] }`; A1 deletado | `off.test.ts` |
| T11 | C10 | A1 no canal de lives, `/off` sem mensagem | não é recusado; descrição "Obrigada por assistir!" com marcador | `off.test.ts` |
| T12 | C11 | L2, encerrado com marcador de L1, 22:05:00Z | "publicar"; encerramento antigo deletado depois do envio | `poll.test.ts` |
| T13 | C12 | instância nova do poll; L1; 20:03:30Z, depois 20:05:30Z | 0 envios, depois 1 envio | `poll.test.ts` |
| T14 | C12 | instância nova do poll; L1; A1; 20:07:00Z | 0 escritas | `poll.test.ts` |
| T15 | C13 | A1, `fetch` devolve 503 | 0 escritas no Discord | `poll.test.ts` |
| T16 | C14 | `fetch`: 401, token novo, 200 com L1 | 2 consultas, 1 renovação, decisão normal | `api.test.ts` |
| T17 | C14 | `fetch`: 401, token novo, 401 | falha; 0 escritas | `api.test.ts` |
| T18 | C15 | `data[0]` sem `started_at`; depois `started_at: "ontem"` | falha nos dois; nunca `offline` | `api.test.ts` |
| T19 | C16 | ambiente com 0, 3 e 5 chaves do bloco | sobe com aviso; falha citando as 2 ausentes; sobe com poll | `env.test.ts` |
| T20 | C17 | anúncio manual ativo e A1, L1 e depois `{data: []}` | A1 deletado; 0 envios; 0 logs, nos dois snapshots | `poll.test.ts` |
| T21 | C18 | canal-alvo diferente do de lives; manual ativo no de lives; L1 20:05:00Z | 1 envio no canal-alvo | `poll.test.ts` |
| T22 | C18 | mesmo cenário, `/off` no canal de lives | 0 deleções no canal-alvo | `off.test.ts` |
| T23 | C19 | L1 com `started_at: "2026-12-01T20:00:00Z"`, agora 19:59:00Z | "nada" | `state.test.ts` |
| T24 | C20 | L1 com `title: ""`, 20:05:00Z | envio com o título de fallback | `poll.test.ts` |
| T25 | C21 | L1 20:05:00Z, envio rejeita; 20:06:00Z, envio aceita | 0 deleções no primeiro; 1 envio no segundo | `poll.test.ts` |
| T26 | C22 | A1 no canal de lives, envio do modal do `/live` | recusa efêmera; 0 envios; 0 deleções; `showModal` antes de qualquer I/O | `live.test.ts` |
| T27 | C23 | L1 23:01:00Z, canal sem anúncio e sem encerrado com marcador | "publicar" | `state.test.ts` |
| T28 | C24 | `/test-live-twitch` com L1; depois com `{data: []}` | 1 envio na staff sem menção, 0 deleções, 0 logs; depois efêmero "Twitch respondeu: offline" | `test-live-twitch.test.ts` |
| T29 | C25 | 503 ×3, 200; depois 503, 200, 503, 200 | alerta só no 3º, recuperação no 4º; 0 alertas no segundo cenário | `poll.test.ts` |
| T30 | C26 | A1, L2 | 1 `edit` com marcador e título de L2; 0 envios; 0 logs | `poll.test.ts` |
| T31 | C27 | A1, `{data: []}` ×4 e L1; A1, `{data: []}` ×5; A1, off, off, 503, off, off, off | 0 escritas; encerramento no 5º; encerramento no 6º | `poll.test.ts` |
| T32 | C28 | L1 com o `thumbnail_url` do C28, agora 20:05:00Z | embed com todos os campos do C28; sem Categoria com `game_name: ""` | `embed.test.ts` |

Conta da carência, para conferência: 20:05:00Z menos 20:00:00Z dá 300 s, e
300 >= 300 publica. 20:04:59Z dá 299 s, e 299 < 300 não publica. 22:05:00Z
menos 22:00:00Z dá 300 s e publica.

