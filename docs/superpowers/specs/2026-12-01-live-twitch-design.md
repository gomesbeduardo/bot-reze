# Twitch: anúncio automático de live (parte 1 de 2: regras)

Data: 2026-12-01 · Status: rascunho com as respostas P1 a P8 aplicadas
(aguarda aprovação do responsável)

**Substitui** `docs/superpowers/specs/2026-08-18-live-kick-design.md` (a spec do
Kick). O Kick foi descartado pelo responsável: "Kick foi descartado. Ela vai
fazer na twitch." Nada daquela spec vale, salvo o que esta repete. Não vêm
junto: rascunho com botão Publicar, webhook, servidor HTTP, mensagem de controle
no canal da staff, `/off-kick`, `/test-live-kick`, evento de metadata e as
regras RN-21 a RN-26 daquela spec.

Legenda: **[C]** confirmado (responsável, código ou decisão), **[I]** inferido
(suposição conservadora, o responsável pode derrubar), **[P]** pendente
(pergunta aberta Pn; o critério ligado a ela não pode ser implementado antes da
resposta).

## Pedido literal

> Vamos atualizar o bot, a streamer começou a fazer lives na twitch, preciso que
> ele avise automaticamente quando ela está em live, mais tarde vou criar um
> canal específico pras lives da twitch, hoje ele vai junto no mesmo canal das
> lives +18...

## Problema e resultado

A live da Twitch começa quando a streamer aperta o botão, e hoje só há anúncio
se alguém da staff rodar `/live`. O bot passa a detectar a live sozinho,
anunciar com o título que a Twitch informa e encerrar o anúncio quando a live
acaba. Hoje o anúncio sai no canal de lives atual; mudar para um canal dedicado
depois é só trocar um secret do Fly.

## Decisões já tomadas [C]

1. Publicação automática, sem preview e sem clique da staff. É exceção explícita
   à D-13 (nada é publicado sem confirmação) e à RN-11 do PRD, válida só para o
   anúncio automático da Twitch. Proposta de decisão nova: **"D-nova: o anúncio
   automático da Twitch publica sem confirmação"**, com o próximo número livre
   do `docs/DECISIONS.md`. O arquivo é editado depois da aprovação, fora desta
   spec.
2. Carência de 5 minutos contada do `started_at` da Twitch, nunca de timer
   local (timer morre no deploy).
3. Detecção por polling da API Helix a cada 60 s. Sem webhook, sem servidor
   HTTP, sem `[http_service]` no `fly.toml`: a D-04 (instância única no Fly)
   fica intacta.
4. Sem estado: a cada poll a decisão é recalculada de (resposta da Twitch,
   mensagens do canal). Nada em disco nem em memória decide publicação (D-01,
   canal como fonte de verdade).
5. Configuração em bloco tudo-ou-nada, como era o bloco do Kick em
   `src/config/env.ts`.
6. Se há anúncio manual de `/live` ativo no canal-alvo, a automação não publica.
7. Live acabou: o bot publica o encerramento sozinho, como o `/off`.
8. Live que acaba antes dos 5 minutos não é anunciada. Se voltar, a conta
   recomeça do novo `started_at`.
9. Título mudou depois da publicação: o bot edita o anúncio, sem ping.
10. `/off` manual encerra o anúncio da Twitch, e o bot não republica a mesma
    live. A live é identificada pelo `id` do stream, guardado na própria
    mensagem do Discord.
11. Menção ao cargo `ROLE_LIVE_TWITCH_ID` no `content`, com `allowedMentions`
    listando só ele.
12. (P1) O embed usa a capa da live da Twitch como imagem, no lugar da
    miniatura fixa.
13. (P2) `/live` com anúncio Twitch ativo no canal de lives é recusado.
14. (P3) `/off` do anúncio manual com a Twitch ainda no ar não é caso real
    ("Ninguém vai dar off com a live ainda rolando"). Não há regra nem código
    para ele: se acontecer, a automação anuncia no poll seguinte (linha 10).
15. (P4) Gêmeo de teste `/test-live-twitch`.
16. (P5) Alerta na 3ª falha seguida, na recuperação e no máximo 1 lembrete por
    hora.
17. (P6) Anúncio ativo com outro `id`: edita no lugar, sem novo ping.
18. (P7) O encerramento só sai no **5º poll `offline` seguido** (cerca de
    5 minutos): "pode acontecer da live cair/ser reiniciada. Isso acontece
    direto com a streamer". Uma live que volta dentro dessa janela, com `id`
    novo, segue a decisão 17 e não gera novo ping.
19. (P8) O código não commitado do `/off-kick` foi descartado em 01/12 (patch
    guardado fora do repo).

## Termos

- **Canal-alvo:** o canal de `CHANNEL_LIVES_TWITCH_ID`. Hoje é o mesmo ID do
  canal de lives; no futuro, um canal dedicado.
- **Snapshot:** a leitura da Twitch num poll. `offline`, ou `live` com `id`,
  `started_at`, `title` e `game_name`.
- **Anúncio Twitch:** mensagem do bot no canal-alvo cujo `embeds[0].author.name`
  é o rótulo da Twitch (P1). É a classe nova de mensagem, ao lado de anúncio
  manual, encerramento e aviso (D-22, classes de mensagem no canal).
- **Anúncio manual ativo:** o mesmo critério que o `/off` já usa para "live
  ativa" (anúncio do `/live`, excluídos avisos e encerramentos).
- **Marcador:** o `id` do stream gravado no rodapé do embed, no formato
  `<STREAMER_NAME> · Twitch #<id>`, lido pela expressão `Twitch #(\d+)$`. Vai no
  anúncio Twitch e no encerramento dele. Formato [I], visual sujeito à P1.
- **Encerrado com marcador:** embed de encerramento (sem `author`) do bot no
  canal-alvo, dentro do `sweepLimit`, cujo rodapé tem marcador.

## Contrato externo: Twitch Helix [I]

Escrito de memória, sem consulta à doc nesta sessão. O `researcher` confere na
doc oficial antes do primeiro código.

- Token de app: `POST https://id.twitch.tv/oauth2/token` com `client_id`,
  `client_secret` e `grant_type=client_credentials`. Devolve `access_token` e
  `expires_in`. Cacheado em memória até expirar. Token em memória não é estado
  de decisão: perdê-lo no deploy só custa uma chamada.
- Consulta: `GET https://api.twitch.tv/helix/streams?user_login=<login>` com os
  cabeçalhos `Authorization: Bearer <token>` e `Client-Id: <client_id>`.
- Offline: `{ "data": [] }`. No ar: `data[0]` com `id` (string numérica),
  `type` (`"live"`), `title`, `game_name` (pode vir `""`), `started_at`
  (RFC 3339 em UTC) e `thumbnail_url`.
- A resposta passa por Zod antes de virar snapshot. `data` vazio ou `type`
  diferente de `"live"` vira `offline`. `data[0]` sem `id` ou sem `started_at`
  válido é falha (RN-34), nunca `offline`.
- A Helix tem cache próprio: início e fim de live podem aparecer com atraso de
  alguns minutos. O atraso soma à carência e ao encerramento, e é aceito.

## Regras de negócio novas

Numeração a partir de RN-27, para não colidir com o PRD (que vai até RN-21) nem
com a spec do Kick (RN-21 a RN-26).

### RN-27: tabela de decisão do poll

A cada poll, com um snapshot válido, avalia-se nesta ordem e para na primeira
linha que casar. A tabela é função pura de (snapshot, estado do canal-alvo,
agora), no molde do `decide()` de `src/services/kick/state.ts`, que é adaptado.

| # | Twitch | Canal-alvo | Ação |
| --- | --- | --- | --- |
| 1 | qualquer | anúncio manual ativo e anúncio Twitch juntos | apaga o anúncio Twitch; não publica, não loga [I] |
| 2 | qualquer | anúncio manual ativo, sem anúncio Twitch | nada |
| 3 | offline, 5º poll offline seguido | anúncio Twitch | encerra (RN-31) |
| 3a | offline, do 1º ao 4º poll seguido | anúncio Twitch | nada |
| 4 | offline | sem anúncio Twitch | nada |
| 5 | live | anúncio Twitch com marcador de outro `id` | edita no lugar: troca marcador, título, categoria e imagem, sem ping, sem log |
| 6 | live | anúncio Twitch do mesmo `id`, título ou categoria diferente | edita (RN-32) |
| 7 | live | anúncio Twitch do mesmo `id`, tudo igual | nada |
| 8 | live | encerrado com marcador igual ao `id` | nada (RN-33) |
| 9 | live | `agora - started_at < 300 s` | nada (RN-28) |
| 10 | live | nenhum dos casos acima | publica (RN-29, RN-30) |

A linha 1 só existe por estado degradado (publicação que passou e deleção que
falhou, ou corrida entre o poll e um `/live`). O manual vence, pela decisão 6.

O contador de polls `offline` seguidos vive em memória e zera em qualquer poll
`live`. Um poll com falha (RN-34) não conta e não zera. Reinício do processo
zera o contador: o encerramento atrasa até mais 5 polls, sem risco de duplicar
nem de encerrar uma live que segue no ar. O contador só atrasa uma escrita e
nunca decide publicação, então não fere a D-01.

### RN-28: carência de 5 minutos

O anúncio só sai quando `agora - started_at >= 300 s`. `agora` é o relógio do
poll, injetável no teste. `started_at` no futuro dá idade negativa e cai em
"nada". Não há teto de idade: live descoberta com horas de atraso (bot fora do
ar, anúncio manual removido) é anunciada no primeiro poll que chegar à linha 10
[I].

### RN-29: publicação automática

- Sem preview e sem confirmação (decisão 1).
- Embed construído uma vez pelo builder e publicado no canal-alvo, com o título
  do snapshot daquele poll e o marcador.
- `replace: "tudo"`, como o `/live`: remove encerramento anterior e avisos do
  canal-alvo, publicando antes de deletar (D-14).
- No máximo um anúncio ativo no canal-alvo (RN-06), contando manual e Twitch.
- Gera log de auditoria no canal da staff (D-12), com autor "Twitch
  (automático)", comando `twitch-live`, título, destino e horário. O log passa a
  aceitar autor que não é pessoa [I].
- Título vazio na Twitch: usa o fallback "Ao vivo na Twitch", em `config.ts`,
  pois o Discord recusa embed sem título.

**Embed do anúncio [C pela P1]:** `author.name` "🟣 AO VIVO NA TWITCH" (também o
discriminador da classe), cor `0x9146FF`, título da live clicável para
`https://www.twitch.tv/<login>`, campo "Categoria" com `game_name` quando não
vier vazio, rodapé `<STREAMER_NAME> · Twitch #<id>` e, como **imagem** do
embed, a capa da live: o `thumbnail_url` da Helix com `{width}x{height}`
trocado por `1280x720` e `?t=<epoch do poll>` no fim [I], para o Discord não
servir a capa velha do cache. Nos primeiros minutos a Twitch pode servir uma
capa genérica; isso é aceito. As edições das linhas 5 e 6 renovam o `?t=`.

### RN-30: menção

`content` com `<@&ROLE_LIVE_TWITCH_ID>`; `allowedMentions: { roles:
[ROLE_LIVE_TWITCH_ID] }`. Nunca dentro do embed, nunca `parse: ['everyone']`
(RN-09 e travas do `CLAUDE.md`).

### RN-31: encerramento automático

Na linha 3 o bot publica o encerramento no canal-alvo:

- `buildOffEmbed` com a despedida de `OFF_DEFAULT_MESSAGE` (D-20, RN-18).
- Rodapé com o marcador do anúncio que está sendo encerrado.
- Sem `content`, `allowedMentions: { parse: [] }` (D-15, `/off` não pinga).
- `replace: "tudo"`, publicando antes de deletar (D-14).
- Log de auditoria com autor "Twitch (automático)" e comando `twitch-off`.
- Dispara no 5º poll `offline` seguido (decisão 18).

### RN-32: título segue a Twitch

Na linha 6 o bot chama `message.edit` no anúncio Twitch: troca título (e
categoria, se a P1 a incluir), mantém `content`, marcador e demais campos, com
`allowedMentions: { parse: [] }`. Não publica mensagem nova, não pinga e não
gera log [I: a RN-12 audita publicação, e edição não é publicação].

É exceção à RN-08 do PRD (mensagens existentes nunca são editadas), junto com a
D-nova. Não existe caminho de edição manual do anúncio Twitch, então não há
regra de "a staff vence" [I]. `10008 Unknown Message` na edição não é erro: o
poll seguinte encontra o canal sem anúncio e recalcula.

### RN-33: live encerrada não volta

Stream cujo `id` aparece num encerrado com marcador não é republicado, por
nenhum caminho. O marcador entra no encerramento em dois casos:

- encerramento automático (RN-31);
- `/off` manual com anúncio Twitch ativo no canal de lives: o `/off` copia o
  marcador do anúncio para o embed de encerramento. O embed é construído uma vez
  e é o mesmo no preview e na publicação (D-13).

Um `id` novo (live nova) não é barrado por marcador antigo.

### RN-34: falha nunca é "offline"

Erro de rede, 5xx, 429, falha ao obter token e resposta que o Zod recusa são
**falha**. Num poll com falha o bot não escreve nada no Discord: não publica,
não edita e não encerra. O poll seguinte tenta de novo. 401 na consulta renova
o token uma vez e repete no mesmo poll; falhando de novo, é falha.

Alerta (D-05) pelo `createFailureAlerter`: na 3ª falha seguida, na recuperação
(primeiro poll com sucesso depois de um alerta) e no máximo 1 lembrete por hora
enquanto durar. Falha isolada ou dupla não alerta. Falha do Discord ao
publicar, editar ou encerrar entra na mesma contagem. Se o alerter atual não
aceita limiar, ganha esse parâmetro sem mudar o comportamento de quem já o usa
[I].

### RN-35: convivência com os comandos manuais

- `/off` passa a tratar anúncio Twitch no canal de lives como live ativa: não é
  recusado (D-02), encerra com `replace: "tudo"`, sem ping, com log no nome de
  quem rodou, e aplica a RN-33. Só vale enquanto o canal-alvo for o canal de
  lives.
- Com canal dedicado (`CHANNEL_LIVES_TWITCH_ID` diferente do canal de lives),
  `/live`, `/off` e `/anuncio` não tocam o canal-alvo, e o anúncio manual do
  canal de lives não conta para as linhas 1 e 2 [I].
- `/live` com anúncio Twitch ativo no canal de lives é **recusado** (P2), com
  resposta efêmera "Já há anúncio automático da Twitch no ar. Use /off antes do
  /live." Nada é publicado nem apagado. A checagem lê o canal, então é I/O e
  **não pode vir antes do `showModal`** (trava do modal, D-16): ela roda depois
  do envio do modal e do `deferReply`, antes do preview. Quem preencheu o modal
  perde o texto. Isso é aceito, porque o caso é raro. Com canal dedicado, o
  `/live` não olha o canal-alvo. `/test-live` não muda.
- `/off` com anúncio manual ativo e a Twitch ainda no ar: sem regra (decisão
  14).
- `/test-live-twitch` (P4, D-19): consulta a Twitch na hora e publica no canal
  da staff o mesmo embed que iria ao ar, sem menção (`allowedMentions: { parse:
  [] }`), sem apagar nada e sem log (RN-19). Ignora a carência de 5 minutos e o
  estado do canal-alvo. Com a streamer offline, responde de forma efêmera
  "Twitch respondeu: offline"; com falha da API, responde de forma efêmera com
  o erro. Sem modal: `deferReply` na primeira linha. Exige `pnpm
  deploy-commands`. Só é registrado com o bloco de configuração completo.
- Os outros `/test-…` não mudam.

## Poll

- Primeiro poll no `ClientReady`, depois a cada 60 s [I: intervalo em
  `config.ts`, como era `kick.pollIntervalMs`].
- Um poll por vez: se o anterior ainda roda quando o intervalo vence, o novo é
  pulado.
- Só sobe com o bloco de configuração completo.
- Leituras do canal-alvo usam `captureOwnMessages` com filtro de classe (D-22),
  nunca "toda mensagem do bot é anúncio".
- A vassoura de avisos e o canal da staff não mudam.
- Risco aceito [I]: um `/live` confirmado entre a leitura do canal e a
  publicação do poll pode ser apagado pelo `replace: "tudo"` do anúncio Twitch.
  A janela é de milissegundos, e a linha 1 não cobre esse caso (o manual já
  terá sumido); a staff repete o `/live`.

## Configuração

| Chave | Bloco | Observação |
| --- | --- | --- |
| `CHANNEL_LIVES_TWITCH_ID` | sim | [C] hoje o mesmo ID do canal de lives |
| `ROLE_LIVE_TWITCH_ID` | sim | [C] hoje o mesmo ID do `@Live` |
| `TWITCH_CLIENT_ID` | sim | [I no nome] app em dev.twitch.tv |
| `TWITCH_CLIENT_SECRET` | sim | [I no nome] segredo, só em variável de ambiente |
| `TWITCH_BROADCASTER_LOGIN` | sim | [I no nome] login do canal, minúsculo |

- Nenhuma das cinco: o bot sobe sem Twitch e loga um aviso.
- De uma a quatro: o boot falha, e a mensagem lista as que faltam.
- As cinco: o poll sobe.
- As chaves `KICK_*`, `CHANNEL_LIVES_KICK_ID` e `ROLE_LIVE_KICK_ID` saem do
  schema. Se sobrarem no ambiente, são ignoradas (o schema não é estrito).
- Nenhum valor real entra no repositório; `.env.example` documenta as chaves
  sem valor.

## Do Kick: o que fica e o que sai

- **Adapta:** `decide()` e sua tabela de testes (RN-27), o classificador por
  `author.name`, o builder do embed, o cliente de API com token cacheado e
  `fetch` injetável, o bloco tudo-ou-nada do `env.ts`.
- **Fica como está:** `createFailureAlerter` de `src/lib/alert-throttle.ts`,
  `buildOffEmbed`, `publishAnnouncement`, o log de auditoria.
- **Sai:** tudo que é só do Kick e não tem par acima (comando `/off-kick`, cor e
  rótulo do Kick, despedida `KICK_OFF_MESSAGE`).

## Critérios e testes de aceite

Na parte 2: `2026-12-01-live-twitch-criterios.md` (C1 a C28, T1 a T32).

## Perguntas abertas

Nenhuma. P1 a P8 respondidas pelo responsável em 01/12 e aplicadas como as
decisões 12 a 19. A P7 mudou a contagem recomendada (de 2 para 5 polls
`offline`), e a decisão 17 passou a valer para qualquer volta dentro dessa
janela, não só para voltas em menos de 60 s.

## Fora do escopo

- **Live de teste pelo título.** Resposta do responsável: "Deixa isso de lado
  por hora". Quando voltar: live de teste não publica nada no canal de lives e
  só deixa uma nota no canal da staff.
- Webhook ou EventSub da Twitch, servidor HTTP e mudança no `fly.toml`.
- Criar o canal dedicado e o cargo próprio (o responsável cria depois e troca
  os secrets).
- Edição manual do anúncio Twitch, clipes, espectadores, chat.
- Qualquer coisa do Kick.
- Editar `docs/DECISIONS.md`, `docs/PRD.md`, `CLAUDE.md` e `AGENTS.md`. Depois
  da aprovação entram: a D-nova, as RN-27 a RN-35, a exceção à RN-08 e à RN-11,
  a classe "anúncio Twitch" na trava das classes de mensagem e a linha da
  Twitch na tabela de notificação do PRD.

## Fora do código, nesta ordem

1. Criar o app em dev.twitch.tv e anotar client id e secret.
2. `pnpm secrets:push` com as cinco chaves (canal e cargo iguais aos atuais).
3. Deploy (recreate, 1 instância).
4. `pnpm deploy-commands`, para registrar o `/test-live-twitch`.
5. `/test-live-twitch` com a streamer offline: a resposta "Twitch respondeu:
   offline" prova as credenciais.
