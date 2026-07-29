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
