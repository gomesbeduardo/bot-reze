# PRD — Discord Announcement Bot

| Campo | Valor |
| --- | --- |
| **Produto** | Bot privado de anúncios para Discord |
| **Versão do documento** | 1.1 |
| **Status** | Aprovado para implementação |
| **Escopo desta versão** | MVP — quatro comandos de anúncio, operados por um painel de staff |
| **Fora de escopo** | Dashboard web, banco de dados, integrações com plataformas de streaming |

### Changelog

| Versão | Descrição |
| --- | --- |
| 1.0 | Versão inicial. Três comandos, persistência em arquivo JSON, publicação direta. Arquivada em `PRD-1.0.md` |
| 1.1 | **Persistência removida** — o canal passa a ser a fonte de verdade (D-01). **Painel de staff** — comandos restritos a um canal próprio (D-11), com log de auditoria (D-12) e **confirmação obrigatória antes de publicar** (D-13). `/off` sem live ativa passa a ser recusado (D-02). Ordem de publicação invertida para publicar-antes-de-deletar (D-14). Hospedagem definida (D-04) e observabilidade adicionada (D-05) |

> As decisões técnicas que motivaram cada mudança, com seus porquês e alternativas
> descartadas, estão em `DECISIONS.md`. As convenções de implementação estão em
> `../AGENTS.md`.

---

## 1. Visão geral

Bot privado que padroniza os anúncios de uma streamer em um único servidor
Discord. Automatiza a publicação de:

- Início de live (`/live`)
- Encerramento de live (`/off`)
- Novo post (`/post`)

A operação acontece por um **painel de staff**: um canal privado de onde os
comandos são disparados, onde cada anúncio é pré-visualizado e confirmado antes
de ir ao ar, e onde fica o histórico de tudo que foi publicado.

Sem dashboard, sem banco de dados, sem integrações externas.

---

## 2. Objetivos

- Padronizar a aparência e o conteúdo dos anúncios.
- Reduzir trabalho manual e repetição.
- Garantir que os membros inscritos sejam notificados.
- Manter o canal de lives sempre com exatamente um anúncio ativo.
- Manter histórico permanente de posts.
- **Impedir anúncio errado**: nenhuma notificação sai sem revisão (§6.1).
- **Dar visibilidade à staff**: histórico compartilhado de quem anunciou o quê.

---

## 3. Atores

| Ator | Descrição |
| --- | --- |
| **Staff autorizada** | Membros com cargo autorizado. Únicos que podem executar comandos |
| **Membro inscrito** | Optou por receber notificações assumindo `@Live` e/ou `@Posts` |
| **Membro comum** | Vê os anúncios nos canais públicos, sem ser notificado |

---

## 4. Canais

| Canal | Função | Visibilidade |
| --- | --- | --- |
| **Staff** | Painel de operação: origem dos comandos, preview e log de auditoria | Privado |
| **Lives** | Anúncio de live ativa. Exatamente um por vez | Público |
| **Posts** | Histórico permanente de posts | Público |

---

## 5. Escopo do MVP

Quatro slash commands, registrados por guild: `/live`, `/off`, `/post`,
`/anuncio` — cada um com o gêmeo `/test-…` (D-19), totalizando 8 comandos
registrados.

---

## 6. Fluxos

### 6.1 Fluxo comum a todos os comandos

Todo comando percorre a mesma sequência. Nenhuma etapa é opcional.

```
Staff executa o comando no canal da staff
        ↓
Validação: canal → cargo → parâmetros
        ↓
Bot monta o anúncio e exibe PREVIEW (visível só para quem executou)
   ├── mostra o embed exatamente como será publicado
   └── informa qual cargo será notificado
        ↓
Staff decide
   ├── Cancelar  → nada acontece, nada é registrado
   ├── 2 minutos sem ação → expira, nada acontece
   └── Publicar  ↓
        ↓
Publicação no canal de destino, com menção ao cargo
        ↓
Remoção conforme o escopo do comando (D-22)
        ↓
Registro no log de auditoria do canal da staff
```

**Por que a confirmação existe**: uma notificação não pode ser desfeita. Corrigir
um anúncio errado significa notificar todo mundo de novo. O preview elimina essa
classe de erro ao custo de um clique.

### 6.2 `/live`

**Parâmetros**: Título (obrigatório) · Mensagem (opcional) · Link (opcional)

Após a confirmação:
1. Captura os anúncios existentes no canal de lives.
2. Publica a nova Embed, mencionando `@Live`.
3. Remove os anúncios capturados.
4. Registra no log.

Resultado: o canal de lives contém exatamente um anúncio (RN-06).

### 6.3 `/off`

**Parâmetros**: nenhum.

**Pré-condição**: existe anúncio ativo no canal de lives. Se não existir, o
comando é **recusado** com aviso visível só para quem executou — não publica e
não notifica ninguém (RN-14).

Após a confirmação:
1. Captura os anúncios existentes no canal de lives.
2. Publica a Embed de encerramento, mencionando `@Live`.
3. Remove os anúncios capturados.
4. Registra no log.

O aviso de encerramento **permanece** no canal até a próxima live. Canal vazio
não distingue "a live acabou" de "nunca houve live".

### 6.4 `/post`

**Parâmetros**: Título (obrigatório) · Mensagem (opcional) · Link (opcional)

Após a confirmação:
1. Publica a nova Embed no canal de posts, mencionando `@Posts`.
2. **Não remove nada** — o canal é histórico permanente (RN-07).
3. Registra no log.

### 6.5 `/anuncio`

**Parâmetros**: Título (obrigatório) · Aviso (obrigatório) · Duração (opcional)

Publica no canal de lives um aviso de imprevisto — live atrasada, queda de
energia, live cancelada — que se autodestrói ao fim do prazo. A duração aceita
`30m`, `2h`, `1d`; número puro é lido como horas; em branco, 6h (RN-20).

Após a confirmação:
1. Captura os avisos existentes no canal de lives.
2. Publica a nova Embed, mencionando `@Live`.
3. Remove os avisos capturados — o anúncio de live/off **não** é tocado (D-22).
4. Registra no log.

**Não exige live ativa**: ao contrário do `/off` (RN-14), o imprevisto mais comum
é justamente o que acontece sem live no ar.

O prazo é gravado no próprio embed como timestamp dinâmico do Discord, e uma
varredura periódica do canal remove o que venceu (D-21). Não há estado em disco:
o canal continua sendo a fonte de verdade.

---

## 7. Regras de negócio

### Autorização e entrada

| # | Regra |
| --- | --- |
| **RN-01** | Somente cargos autorizados podem executar comandos |
| **RN-02** | Título é obrigatório |
| **RN-03** | Mensagem é opcional |
| **RN-04** | Link é opcional; quando informado, precisa ser uma URL `http`/`https` válida |
| **RN-10** | Comandos só funcionam no canal da staff. Em qualquer outro, são recusados |

### Publicação

| # | Regra |
| --- | --- |
| **RN-05** | Toda mensagem publicada usa Embed |
| **RN-06** | O canal de lives contém, ao final de cada operação, exatamente um anúncio ativo |
| **RN-07** | O canal de posts é histórico permanente — nada é removido dele |
| **RN-08** | Toda publicação gera uma mensagem nova; mensagens existentes nunca são editadas |
| **RN-11** | Nenhuma publicação ocorre sem confirmação explícita da staff |
| **RN-13** | A publicação da nova mensagem precede a remoção das anteriores |
| **RN-14** | `/off` sem live ativa é recusado, sem publicar e sem notificar |
| **RN-18** | `/off` aceita uma mensagem de agradecimento opcional; sem ela, o embed usa a despedida padrão de `OFF_DEFAULT_MESSAGE` (D-20) |
| **RN-19** | Os campos de todo comando são preenchidos em modal, não em opção de slash (D-16) |
| **RN-20** | `/live` e `/post` aceitam um segundo bloco de texto opcional (`detalhes`), exibido como campo separado (D-17) |
| **RN-21** | Cada comando tem um gêmeo `/test-…` que publica no canal da staff, sem notificar ninguém e sem remover nada (D-19) |

### Notificação

| # | Regra |
| --- | --- |
| **RN-09** | A menção ao cargo é obrigatória em toda publicação que notifica; `/off` é a única que não notifica (D-15) |

| Evento | Cargo notificado | Canal de destino |
| --- | --- | --- |
| `/live` | `@Live` | Lives |
| `/off` | *nenhum* | Lives |
| `/post` | `@Posts` | Posts |
| `/anuncio` | `@Live` | Lives |
| Todos os `/test-…` | *nenhum* | Staff |

| # | Regra |
| --- | --- |
| **RN-15** | Os cargos `@Live` e `@Posts` não são mencionáveis por membros comuns — apenas o bot pode notificá-los, e apenas nos canais de anúncio |

### Auditoria

| # | Regra |
| --- | --- |
| **RN-12** | Toda publicação bem-sucedida gera registro no canal da staff: autor, comando, título, canal de destino e horário |
| **RN-16** | Cancelamentos, expirações e recusas não são registrados — audita-se o que foi ao ar |
| **RN-17** | O log nunca notifica ninguém |

### Avisos temporários

| # | Regra |
| --- | --- |
| **RN-20** | Todo aviso do `/anuncio` expira sozinho: prazo informado ou 6h. Nenhum caminho de falha produz aviso permanente |
| **RN-21** | O anúncio de live/off tem precedência sobre o aviso: `/live` e `/off` removem avisos, e o `/anuncio` nunca remove o anúncio |

---

## 8. Filosofia de notificações

O servidor usa modelo **opt-in**: membros escolhem receber notificações assumindo
voluntariamente os cargos `@Live` e `@Posts`.

Consequências assumidas:

- O bot menciona o cargo correspondente em toda publicação que convoca alguém
  (RN-09). A exceção é o `/off`: o encerramento informa quem já está no canal,
  não convoca ninguém (D-15). Não há mecanismo de supressão configurável.
- Por isso mesmo, **toda notificação precisa valer a pena**. É o que justifica a
  RN-11 (confirmação), a RN-14 (`/off` sem live é recusado) e a RN-20 (o aviso
  expira sozinho): notificação sem
  informação treina o membro a ignorar o cargo, e um cargo ignorado não cumpre
  função nenhuma.
- Os cargos não são mencionáveis por membros comuns (RN-15) — cargo de
  notificação aberto vira vetor de spam.

---

## 9. Embeds

| Tipo | Cor | Título | Conteúdo |
| --- | --- | --- | --- |
| **Live** | Vermelho | 🔴 AO VIVO | Nome da live · descrição · detalhes (se informados) · link (se informado) · thumbnail fixa · timestamp |
| **Off** | Cinza | ⚫ Live Encerrada | Agradecimento informado ou texto padrão · timestamp |
| **Post** | Azul | 📢 Novo Post | Descrição · detalhes (se informados) · link · timestamp |
| **Aviso** | Amarelo | ⚠️ AVISO | Título · texto · prazo de expiração · timestamp |

O embed exibido no preview é **idêntico** ao publicado — é o mesmo objeto. Um
preview que diverge da publicação é pior que preview nenhum.

---

## 10. Estado e persistência

**Não há persistência.** Nenhum banco de dados, nenhum arquivo de estado.

O **canal do Discord é a fonte de verdade**. Antes de publicar, o bot consulta o
canal de destino e identifica as próprias mensagens anteriores.

Isso substitui o arquivo JSON com o *message ID* previsto na versão 1.0. Um ID
salvo em arquivo dessincroniza — mensagem apagada manualmente, processo
reiniciado sem o volume, arquivo corrompido — e deixa o bot operando sobre uma
referência inválida. A consulta ao canal é auto-corretiva: seja qual for o estado
encontrado, o resultado converge para o previsto na RN-06.

---

## 11. Observabilidade

| Camada | Mecanismo | Detecta |
| --- | --- | --- |
| **Heartbeat** | Ping externo periódico a partir do processo do bot | Processo morto ou travado |
| **Alerta** | Webhook em canal privado do Discord, nos eventos de erro e desconexão | Falha em tempo real, com contexto |
| **Restart** | Automático, pela plataforma de hospedagem | Queda transitória |

---

## 12. Configuração

Centralizada, com validação na inicialização. Falta de configuração obrigatória
impede o bot de subir, com mensagem explícita.

**Segredos** (variáveis de ambiente, nunca versionadas): token do bot, URL do
heartbeat, URL do webhook de alerta.

**Identificadores**: Application ID · Guild ID · IDs dos canais (staff, lives,
posts) · IDs dos cargos (autorizado, `@Live`, `@Posts`).

**Apresentação**: nome da streamer · cores · emojis · mensagens padrão.

---

## 13. Arquitetura

```
Staff (canal privado)
      ↓  slash command
Validação  ·  canal → cargo → parâmetros
      ↓
Construção do anúncio
      ↓
Preview + confirmação  ──── Cancelar / expirar ──→ fim
      ↓ Publicar
Captura do estado atual do canal de destino
      ↓
Publicação com menção ao cargo
      ↓
Remoção das mensagens capturadas   (apenas /live e /off)
      ↓
Log de auditoria no canal da staff
```

---

## 14. Tecnologias e infraestrutura

| Item | Escolha |
| --- | --- |
| Runtime | Node.js LTS + pnpm |
| Linguagem | TypeScript |
| Biblioteca | discord.js v14 |
| Validação | Zod |
| Testes | Vitest |
| Empacotamento | Docker (multi-stage) |
| Hospedagem | Fly.io — instância única, ~US$ 2/mês |

**Restrição de infraestrutura**: o bot mantém conexão persistente com o Discord e
**nunca pode rodar em mais de uma instância** — duas instâncias respondem ao
mesmo comando e publicam o anúncio duas vezes, notificando os membros em
duplicidade. Isso exclui arquiteturas serverless e exige deploy que derrube a
instância antiga antes de subir a nova. Alguns segundos de indisponibilidade por
deploy são aceitáveis; um anúncio duplicado não é.

---

## 15. Diretrizes

- Bot privado, servidor único.
- Comandos registrados por guild.
- **Menor conjunto possível de permissões** — o bot remove apenas as próprias
  mensagens, o que dispensa poder de moderação sobre o servidor.
- Segredos exclusivamente em variáveis de ambiente.
- Código modular, com a lógica de apresentação separada da de integração.

---

## 16. Fora de escopo desta versão

- Dashboard ou interface web.
- Banco de dados e histórico consultável fora do Discord.
- Detecção automática de início/fim de live.
- Agendamento de anúncios.
- Edição ou retratação de anúncio já publicado.
- Supressão de notificação.
- Múltiplos servidores ou múltiplos streamers.

---

## 17. Roadmap V2

- Dashboard web.
- Integração com Twitch (detecção automática de live).
- Integração com YouTube.
- Agendamento de anúncios.
- Templates reutilizáveis de anúncio.
- Múltiplos streamers.

> Os itens **"Logs"** e **"Histórico de comandos"**, previstos para a V2 na
> versão 1.0, foram antecipados para o MVP pela RN-12 — o canal da staff cumpre
> essa função sem exigir banco de dados.
