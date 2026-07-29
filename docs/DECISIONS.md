# Decisões técnicas — Discord Announcement Bot

Registro das decisões tomadas antes da primeira linha de código. Cada uma tem o
*porquê*, porque daqui a três meses o porquê é a única coisa que importa.

---

## D-01 — Sem persistência: canal como fonte de verdade

**Decisão**: descartar o arquivo JSON previsto na §8 do PRD. Antes de publicar,
o bot varre as últimas mensagens do canal de lives, filtra as de própria autoria
e deleta.

**Porquê**: um message ID salvo em arquivo dessincroniza — alguém deleta a
mensagem na mão, o processo reinicia sem o volume, o arquivo corrompe. Aí o bot
fica com um ID fantasma e o canal quebra a RN-06. A varredura é auto-corretiva:
qualquer que seja o estado do canal, o resultado é sempre "exatamente um anúncio
ativo".

**Custo**: uma chamada de API a mais por comando. Irrelevante na escala de uso.

**Consequência no PRD**: a §8 (Persistência) deixa de existir.

---

## D-02 — `/off` sem live ativa é recusado

**Decisão**: se não houver anúncio do bot no canal de lives, `/off` responde de
forma efêmera ("não há live ativa") e não publica nada.

**Porquê**: anunciar o encerramento de uma live que nunca houve é
desinformação — o canal passa a afirmar que existiu uma transmissão. Some-se a
isso que o embed cinza ocuparia o canal de lives até o próximo `/live` (D-03),
comunicando algo falso o tempo todo.

*(Atualizado pela D-15: o motivo original era o ping desperdiçado do `@Live`.
Como o `/off` deixou de notificar, o que sustenta a regra é o conteúdo falso,
não a notificação.)*

---

## D-03 — O embed de encerramento persiste até a próxima live

**Decisão**: o embed de `/off` não se auto-deleta. Sai do canal apenas quando um
novo `/live` executa a varredura da D-01.

**Porquê**: quem abre o Discord depois do fim da live precisa ver *que houve* uma
live e ela acabou. Canal vazio é ambíguo — não distingue "acabou" de "nunca
teve". O estado "um embed cinza" comunica; o estado "nada" não.

---

## D-04 — Hospedagem no Fly.io, instância única

**Decisão**: Fly.io, ~US$ 2/mês, uma única máquina `shared-cpu-1x` 256MB.

**Porquê**: um bot de gateway precisa de processo 24/7 com websocket aberto —
serverless está fora por definição, e free tiers que hibernam (Render) derrubam
o bot. Levantamento de julho/2026:

| Opção | Situação real |
|---|---|
| Fly.io | **Sem free tier para contas novas.** ~US$ 2,02/mês, sem taxa mínima de plano |
| Render free | Hiberna após 15min de inatividade — inviável para gateway |
| Railway | US$ 5/mês após o crédito inicial |
| Oracle Always Free | Único grátis real. Reduzido em jun/2026 para 2 OCPU/12GB; sujeito a reclamação por ociosidade (<10% CPU e rede em 7 dias) e à loteria de capacidade ARM |
| Hetzner | ~€3,79/mês, sem pegadinhas, mas exige administrar VPS |

O Oracle é gratuito em dinheiro e caro em curva: VPS cru, administrado à mão,
por quem nunca administrou servidor. Os US$ 2 do Fly compram exatamente essa
curva de volta, e casam com o deploy em Docker já escolhido.

**Restrição derivada — nunca mais de uma instância.** Duas réplicas recebem a
mesma interação e publicam o embed duas vezes. Portanto:

- `count = 1`, sem autoscaling.
- Deploy **recreate**, nunca rolling — rolling mantém o container antigo vivo
  enquanto o novo sobe, criando janela de duplicação.
- **Sem `[http_service]` no `fly.toml`**: o bot não serve HTTP. Além de correto,
  isso impede o auto-stop do Fly (que só se aplica a serviços com tráfego).

Alguns segundos de downtime por deploy são aceitáveis e preferíveis a um embed
duplicado pingando um cargo.

---

## D-05 — Alertas por healthchecks.io + webhook no Discord

**Decisão**: duas camadas, ambas gratuitas.

1. **Heartbeat** — o bot pinga healthchecks.io a cada 60s a partir do mesmo
   event loop que sustenta o websocket. Pings param → e-mail. Detecta processo
   morto *e* event loop travado, que um healthcheck HTTP não pegaria.
2. **Webhook do Discord** — nos eventos `error` e `shardDisconnect`, posta num
   canal privado. Contexto imediato, sem sair da ferramenta.

**Porquê**: pedido explícito de "restart + alerta". O restart o Fly já faz
nativamente; o alerta é o que falta. Nenhuma das duas camadas exige expor porta
nem manter infra adicional.

---

## D-06 — Autorização em duas camadas

**Decisão**: `default_member_permissions` no registro do comando **e** checagem
explícita de role ID dentro do handler.

**Porquê**: `default_member_permissions` é UX — esconde o comando de quem não
pode usar. **Não é segurança**: o admin do servidor pode sobrescrevê-la pela UI
de Integrações. A checagem que faz cumprir a RN-01 é a do código.

---

## D-07 — Permissões mínimas: sem `Manage Messages`

**Decisão**: o bot pede apenas `View Channel`, `Send Messages`, `Embed Links`,
`Read Message History`.

**Porquê**: o bot só deleta **as próprias** mensagens, e isso não exige
`Manage Messages` — essa permissão só é necessária para deletar mensagens de
terceiros. Pedi-la daria ao bot poder de apagar qualquer mensagem do servidor,
violando a diretriz de menor privilégio da §13.

---

## D-08 — Cargos não-mencionáveis + `Mention @everyone` por canal

**Decisão**: `@Live` e `@Posts` ficam **não-mencionáveis**. O bot recebe
`Mention @everyone, @here and All Roles` como *override de canal*, apenas nos
dois canais de anúncio.

**Porquê**: a alternativa óbvia — marcar os cargos como mencionáveis — deixaria
**qualquer membro** pingar `@Live`. Cargo de notificação opt-in vira vetor de
spam. Restringir o poder de menção ao bot, e só nos canais onde ele publica,
cumpre a RN-09 sem abrir esse flanco.

---

## D-09 — Cerimônia completa de processo

**Decisão**: `feature → staging → main`, worktrees, CI, auto-merge, quality gate.

**Porquê**: escolha explícita do responsável. Registro a ressalva de que é
desproporcional a um bot de três comandos — a infra de processo passa a ser
maior que o software que ela governa — mas a decisão foi reafirmada e vale.

---

## D-10 — Testes: funções puras + handlers com discord.js mockado

**Decisão**: Vitest. Builders de embed, validação de link e checagem de
permissão testados diretamente; handlers de comando testados com discord.js
mockado.

**Porquê**: os builders são puros e baratos de cobrir. Os handlers concentram os
bugs que realmente derrubam o bot — esquecer o `deferReply`, colocar a menção
dentro do embed, não tratar mensagem já deletada. Mockar discord.js dá trabalho,
mas é onde mora o risco.

---

## D-11 — Comandos restritos ao canal da staff

**Decisão**: os três comandos só executam no canal da staff. Em qualquer outro,
recusa efêmera. Duas camadas, como na D-06: checagem de `interaction.channelId`
no código (autoritativa) e sobrescrita por canal em Integrações (UX).

**Porquê**: o ganho **não** é privacidade — slash command já é invisível para os
demais membros, e o reply é efêmero. O valor é dar um lugar único e previsível
para a operação de anúncio, que é o que torna a D-12 e a D-13 coerentes: o canal
deixa de ser onde se digita e passa a ser o painel de controle.

**Custo aceito**: atrito no celular — é preciso navegar até o canal da staff
antes de anunciar.

---

## D-12 — Log de auditoria no canal da staff

**Decisão**: após cada publicação bem-sucedida, o bot posta no canal da staff um
registro com autor, comando, título, canal de destino e horário. Cancelamentos e
recusas **não** são logados.

**Porquê**: o reply efêmero some e só o autor o vê — não existe memória
compartilhada de quem anunciou o quê. O log dá esse histórico sem banco de
dados, sem dashboard e sem estado: o próprio Discord é o armazenamento. Entrega
no MVP os itens "Logs" e "Histórico de comandos" do roadmap V2 do PRD.

Não logar cancelamento é deliberado — ruído sem sinal. O que importa auditar é o
que foi ao ar.

---

## D-13 — Preview com confirmação antes de publicar

**Decisão**: todo comando monta o embed, exibe-o de forma efêmera com botões
**Publicar** / **Cancelar**, e só publica após o clique. Timeout de 2 minutos
desabilita os botões.

**Porquê**: **uma notificação não pode ser desfeita.** A RN-09 torna toda
publicação um ping; se o título sai com typo ou o link quebrado, os membros já
foram notificados — e deletar e republicar **notifica todo mundo de novo**. Não
existe correção silenciosa. Um clique elimina a classe inteira desse erro.

**Invariantes**:

- O embed do preview é **o mesmo objeto** que será publicado — construído uma
  vez pelo builder e reaproveitado. Preview que diverge da publicação é pior que
  nenhum preview.
- O preview declara qual cargo será pingado, para a decisão ser informada.
- `custom_id` dos botões carrega o `interaction.id`, evitando colisão entre
  execuções simultâneas.
- **Interação de botão também expira em 3s** — `deferUpdate()` é a primeira
  linha do handler do botão.
- Após o clique, os componentes são removidos — impede duplo-clique publicar
  duas vezes.

---

## D-14 — Publicar antes de deletar

**Decisão**: `/live` e `/off` capturam a lista de mensagens antigas do canal,
**publicam a nova**, e só então deletam as capturadas.

**Porquê**: a ordem inversa tem um modo de falha inaceitável — se a deleção
sucede e a publicação falha, o canal fica **vazio** com a live no ar e ninguém
avisado. Publicando primeiro, a pior falha é dois embeds coexistindo por
instantes: viola a RN-06 momentaneamente, e o comando seguinte conserta sozinho
pela varredura auto-corretiva da D-01. Estado degradado é preferível a estado
ausente.

Capturar a lista **antes** de publicar evita ter que excluir a mensagem
recém-criada da varredura — a lista simplesmente não a contém.

---

## D-15 — `/off` não notifica, e agradece com mensagem opcional

**Decisão**: o anúncio de encerramento é publicado **sem menção alguma** —
`content` sem `<@&…>` e `allowedMentions: { parse: [] }`. O `/off` ganha uma
opção `mensagem` (agradecimento), que cai num texto padrão quando ausente.

**Porquê**: notificar o fim de uma live convoca gente para algo que já acabou.
Quem precisava saber foi notificado pelo `/live`; quem chega depois lê o embed
cinza sem ser interrompido. Cada ping sem ação possível do outro lado gasta o
crédito do cargo `@Live`, e um cargo silenciado não entrega a notificação que
importa — a do próximo `/live`.

O agradecimento existe porque uma despedida genérica repetida toda semana vira
ruído visual. Sendo opcional com fallback, o encerramento nunca sai sem
despedida e nunca obriga a staff a escrever uma.

**Consequências**:

- `AnnouncementPlan.roleId`, `PublishOptions.roleId` e o preview aceitam `null`.
  `null` significa "publica sem notificar", nunca "esqueci de configurar".
- **`allowedMentions` continua explícito no caso `null`** — `{ parse: [] }`, não
  omissão. Omitir deixa o default do Discord decidir, que é o que a trava do
  `AGENTS.md` proíbe.
- O preview informa "Não notifica ninguém" em vez do cargo, para a confirmação
  continuar sendo uma decisão informada (D-13).
- A RN-09 passa a valer para publicações que convocam; a D-02 (recusar `/off`
  sem live ativa) segue de pé por outro motivo: anunciar o fim de uma live que
  nunca houve é desinformação, pingue ou não.

---

## D-16 — Entrada por modal, não por opção de slash

**Decisão**: todo comando abre um modal (`showModal`) em vez de receber os
valores como opções do slash command. Os campos passam a ser `TextInput`, e a
descrição vira `TextInputStyle.Paragraph`.

**Porquê**: opção de slash é uma **caixa de uma linha**. Não aceita quebra de
linha, o texto rola para o lado enquanto se digita, e não há rótulo explicando o
que cada campo é. Na prática ninguém escreve mais que meia dúzia de palavras
nela — o campo `mensagem` existia desde o MVP e era inutilizável. O modal não
adiciona campo nenhum: torna usável o que já havia.

**Consequência arquitetural — a exceção à regra de deferir primeiro**:
`showModal` **precisa ser a primeira resposta da interação**. Não existe
`deferReply` antes: deferir já é responder, e o Discord recusa o modal depois.

Isso só é seguro porque `authorize()` é **síncrono** — checa cargo e canal
usando o que já veio na interação, sem nenhuma ida à rede. A ordem passa a ser
`autoriza → showModal → (envio) → deferReply`, e os 3 segundos continuam
respeitados nos dois pontos. **Qualquer I/O que se queira mover para antes do
modal quebra isso.**

**Consequências**:

- O fluxo tem duas interações: a do comando e a do envio do modal. Tudo depois
  do envio (preview, confirmação, publicação, log) roda na **segunda**.
- O preview continua existindo (D-13). O modal mostra o *formulário*; o preview
  mostra o *embed pronto* — são coisas diferentes, e só a segunda revela como o
  anúncio vai sair.
- Modal aceita no máximo **5 campos**, só texto. É o teto de qualquer campo novo.
- Modal fechado sem enviar não deixa nada na tela: `showModal` já consumiu a
  resposta, e não há mensagem a editar.
- Os comandos deixam de declarar opções. **Exige rodar `pnpm deploy-commands`**.

---

## D-17 — Segundo bloco de texto em campo próprio

**Decisão**: `/live` e `/post` aceitam `detalhes` além de `mensagem`. A
`mensagem` vira a descrição do embed; `detalhes` vira um **campo rotulado**
abaixo dela.

**Porquê**: um anúncio tem dois níveis de leitura — a chamada e o detalhe.
Concatenar os dois na descrição devolveria um parágrafo único, que é exatamente
o que se queria evitar; o rótulo em negrito do campo é o que os separa
visualmente.

Ambos são opcionais: o título sozinho continua sendo um anúncio válido.

**Consequência**: `detalhes` é validado contra `LIMITS.fieldValue` (1024), e não
contra `LIMITS.description` (4096) — campo de embed tem limite quatro vezes
menor, e estourá-lo faz o Discord recusar o embed inteiro.

---

## D-18 — Thumbnail do `/live` vem do ambiente

**Decisão**: o embed de `/live` exibe uma thumbnail fixa lida de
`EMBED_THUMBNAIL_URL`. Opcional: sem a variável, o embed sai só com texto.
Nenhum comando pede URL de imagem.

**Porquê**: a imagem é sempre a mesma, então pedi-la a cada anúncio seria atrito
puro. E ela é **conteúdo de quem usa o bot**, não do bot: trocar de dono não
deve exigir commit, e a URL não tem por que viver no repositório. Mesmo
tratamento do token e dos webhooks — `fly secrets set` em produção.

Só no `/live` por decisão de produto: o anúncio de live é o que precisa chamar
atenção; posts ficam em texto.

---

## D-19 — Modo teste: `/test-live`, `/test-off`, `/test-post`

**Decisão**: cada comando tem um gêmeo `/test-…` que publica **no canal de onde
o comando saiu** (o canal da staff), sem notificar ninguém e sem apagar nada.

**Porquê**: a única forma de ver como o anúncio realmente fica era publicá-lo de
verdade, pingando o cargo. O preview mostra o embed, mas não como ele se
comporta no canal — ao lado de outras mensagens, com a menção acima. Testar não
pode custar um ping.

**As três garantias são aplicadas no orquestrador**, não em cada comando:

| Garantia | Motivo |
| --- | --- |
| `roleId: null` | Teste que notifica não é teste. |
| `targetChannelId` = canal da staff | Nada de teste no canal de anúncios. |
| `replacePrevious: false` | **Crítico**: no canal da staff, "apagar anúncios anteriores do bot" apagaria o log de auditoria (RN-12). |

Centralizá-las é o ponto: um comando novo não tem como esquecer nenhuma delas.

**Consequências**:

- Teste **não** gera log de auditoria: a RN-12 audita o que foi ao ar, e a
  mensagem já está visível no próprio canal da staff.
- `/test-off` **não** exige live ativa (D-02). Exigir uma live real no ar para
  conferir a aparência do embed inverteria o propósito do modo.
- Os dois modos compartilham modal, builder e preview. Um teste que percorresse
  outro caminho não provaria nada sobre o comando real.
- Passam a existir 6 comandos registrados.

---

## D-20 — Textos de apresentação saem do código e vão para o ambiente

**Decisão**: a despedida padrão do `/off` vem de `OFF_DEFAULT_MESSAGE`, junto com
`EMBED_THUMBNAIL_URL` (D-18) e `STREAMER_NAME`. O literal que sobra em
`config.ts` é neutro e serve só de rede de segurança para a variável ausente.

**Porquê**: esses textos são a **voz de quem usa o bot**, não do bot. Versioná-los
mistura duas coisas com ciclos de vida diferentes: o código muda quando a
funcionalidade muda; a despedida muda quando a pessoa quiser, sem PR, sem CI,
sem deploy de imagem. E o repositório não é o lugar de nada disso — trocar de
dono não deve exigir commit, e o histórico do git não esquece.

**Consequências**:

- `config.ts` deixa de ser a fonte única de texto de apresentação. O que continua
  valendo é que **nenhum literal de apresentação aparece fora de `config.ts`** —
  ele passa a ler do ambiente em vez de declarar.
- A variável é **opcional**. Obrigatória, derrubaria o bot no boot por causa de
  um texto — desproporcional, quando existe um fallback aceitável. O encerramento
  nunca sai sem despedida (RN-18) em nenhum dos dois caminhos.
- `.env.example` documenta a chave e **nunca** o valor.
- Em produção é `fly secrets set`, como o token. Não por sigilo criptográfico,
  mas porque é o mecanismo que mantém o valor fora do repositório.

---

## D-21 — `/anuncio`: aviso temporário, com prazo dentro da própria mensagem

**Decisão**: `/anuncio` publica no canal de lives um aviso de imprevisto — título,
texto e prazo — que se autodestrói. O prazo é escrito no modal (`30m`, `2h`,
`1d`; número puro é lido como horas) e, em branco, cai em 6h. O instante de
expiração é gravado num campo do embed como timestamp dinâmico do Discord
(`<t:unix:R>`), e uma varredura periódica apaga o que venceu.

**Porquê**: o imprevisto — live atrasada, queda de energia, live cancelada — era
digitado à mão no canal. Sem embed, sem menção ao cargo e, principalmente, sem
ninguém para apagar depois: semanas mais tarde alguém lê "a live vai atrasar 20
minutos" como se fosse de hoje. Um aviso que não expira deixa de ser aviso e
passa a ser desinformação.

**Porquê do prazo no embed, e não em disco ou num timer**:

| Alternativa | Falha |
| --- | --- |
| `setTimeout` de 6h | Morre no primeiro deploy — e o deploy é recreate a cada merge (D-04). O aviso ficaria no canal para sempre. |
| Arquivo/volume com o prazo | Reintroduz exatamente o estado que a D-01 descartou, com os mesmos modos de falha. |
| Idade da mensagem + prazo fixo | Funciona, mas impede prazo por aviso — e "a live volta em 20 minutos" não dura 6h. |

Gravar no embed resolve as três de uma vez. O canal continua sendo a fonte de
verdade (D-01), o dado sobrevive a restart porque vive na mensagem, e `<t:unix:R>`
renderiza como "em 6 horas" no fuso de cada pessoa — **o que o membro lê é
literalmente o que a vassoura obedece**. Não existe estado paralelo para
dessincronizar.

**Consequências**:

- A varredura roda a cada 60s, então a expiração tem precisão de ±1min. Não
  importa: nenhum aviso depende do segundo exato.
- A primeira passagem é no `ClientReady`, o que cobre o que venceu com o bot fora
  do ar.
- Falha na varredura alerta e **não** interrompe o intervalo. Um erro de rede não
  pode desligar a expiração até o próximo deploy.
- Campo ausente ou corrompido cai em `publicação + 6h`. Um parse quebrado pode
  atrasar a remoção; nunca pode produzir aviso imortal.
- Trocar `config.embeds.aviso.title` reclassifica os avisos já publicados: os
  antigos deixam de ser reconhecidos e só saem no próximo `/live` ou `/off`.
- O canal da staff nunca é varrido. O aviso de `/test-anuncio` fica lá, coerente
  com "teste não apaga nada" (D-19) — e é o canal do log de auditoria.
- `/anuncio` pinga `@Live` (RN-09) e **não** exige live ativa: ao contrário do
  `/off` (D-02), o imprevisto mais comum acontece sem live no ar.
- `mensagem` é obrigatória, ao contrário de `/live` e `/post`. "AVISO" como
  título e nada embaixo não avisa nada.

---

## D-22 — O anúncio de live/off é soberano no canal de lives

**Decisão**: o canal de lives passa a ter duas classes de mensagem do bot, com
precedência explícita. `PublishOptions.replacePrevious: boolean` vira
`replace: "tudo" | "avisos" | "nada"`.

| Comando | Escopo | Efeito |
| --- | --- | --- |
| `/live`, `/off` | `tudo` | Substitui o anúncio anterior (RN-06) **e** limpa os avisos. |
| `/anuncio` | `avisos` | Mantém no máximo um aviso e nunca toca no anúncio. |
| `/post` | `nada` | Histórico permanente (RN-07). |
| `/test-…` | `nada` | Forçado pelo orquestrador (RN-19). |

**Porquê**: um booleano não expressa três comportamentos. Mais importante: até
existir o `/anuncio`, "mensagem do bot no canal de lives" e "anúncio de live"
eram sinônimos, e várias partes do código presumiam isso. A hierarquia resolve as
duas direções — o aviso é o que pode ser sacrificado, nunca o anúncio.

Disso também sai, sem código nenhum, o requisito de o anúncio aparecer **acima**
do aviso: publicar `/live` limpa os avisos, então o anúncio passa a ser a
mensagem mais recente do canal e todo aviso posterior nasce abaixo dele.

**Porquê `/live` e `/off` levam os avisos junto**: o aviso fala de algo pendente.
Entrando a live no ar, ou encerrando ela, o que se avisou perdeu o sentido —
manter "a live vai atrasar" ao lado do embed 🔴 AO VIVO é pior que não ter avisado.

**Consequência que era um defeito latente**: a checagem D-02 do `/off` ("existe
live ativa?") contava qualquer mensagem do bot. Um aviso sozinho no canal — "a
live de hoje foi cancelada" — a fazia passar, e o bot anunciava o encerramento de
uma live que nunca começou: exatamente a afirmação falsa que a D-02 existe para
impedir. A checagem passa a ignorar avisos.

**Classificação**: pelo `author.name` do embed (`⚠️ AVISO`). Sem colisão
possível — `/live` usa outro texto, `/off` não define author, `/post` publica em
outro canal.
