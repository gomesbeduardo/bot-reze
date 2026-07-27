# PRD — Discord Announcement Bot (MVP)

## 1. Visão Geral
### Objetivo
Desenvolver um bot privado para Discord responsável por padronizar anúncios de uma streamer em um único servidor.

O bot automatiza a publicação de avisos de:
- Início de live (`/live`)
- Encerramento de live (`/off`)
- Novo post (`/post`)

Não haverá dashboard, banco de dados ou integrações externas no MVP.

---

## 2. Objetivos

- Padronizar anúncios.
- Reduzir trabalho manual.
- Garantir que todos os membros inscritos recebam notificações.
- Manter o canal de lives sempre limpo.
- Manter histórico permanente de posts.

---

## 3. Escopo do MVP

### Slash Commands

- `/live`
- `/off`
- `/post`

---

## 4. Fluxos

### /live

Parâmetros:
- Título (obrigatório)
- Mensagem (opcional)
- Link (opcional)

Fluxo:
1. Localiza a última mensagem de live.
2. Remove a mensagem anterior (caso exista).
3. Publica uma nova Embed.
4. Menciona `@Live`.
5. Salva o ID da nova mensagem.

---

### /off

Sem parâmetros.

Fluxo:
1. Remove a última mensagem de live.
2. Publica uma nova Embed informando que a live encerrou.
3. Menciona `@Live`.
4. Atualiza o ID salvo.

---

### /post

Parâmetros:
- Título (obrigatório)
- Mensagem (opcional)
- Link (opcional)

Fluxo:
1. Publica uma nova Embed.
2. Menciona `@Posts`.
3. Nunca remove mensagens anteriores.

---

## 5. Regras de Negócio

### RN-01
Somente cargos autorizados podem utilizar comandos.

### RN-02
Título é obrigatório.

### RN-03
Mensagem é opcional.

### RN-04
Link é opcional.

### RN-05
As mensagens devem utilizar Embeds.

### RN-06
O canal de lives deve conter apenas um anúncio ativo.

### RN-07
O canal de posts funciona como histórico permanente.

### RN-08
Toda publicação deve gerar nova mensagem.

### RN-09
As menções são obrigatórias.

| Evento | Cargo |
|--------|-------|
| Live | @Live |
| Off | @Live |
| Post | @Posts |

---

## 6. Filosofia de Notificações

O servidor utiliza um modelo **Opt-in**.

Os membros escolhem voluntariamente receber notificações por meio de cargos.

O bot **sempre deve mencionar** o cargo correspondente.

Não existe mecanismo para suprimir notificações no MVP.

---

## 7. Embeds

### Live
- Vermelho
- Título: 🔴 AO VIVO
- Nome da live
- Descrição
- Link (quando informado)
- Timestamp

### Off
- Cinza
- Título: ⚫ Live Encerrada
- Mensagem padrão
- Timestamp

### Post
- Azul
- Título: 📢 Novo Post
- Descrição
- Link
- Timestamp

---

## 8. Persistência

Não haverá banco de dados.

Será utilizado um pequeno arquivo JSON para armazenar:

- ID da última mensagem de live

---

## 9. Estrutura Inicial

```
src/
 ├── commands/
 │    ├── live.ts
 │    ├── off.ts
 │    └── post.ts
 ├── services/
 ├── events/
 ├── config/
 ├── utils/
 └── index.ts
```

---

## 10. Configuração

Centralizada em `config.ts`.

Itens configuráveis:
- IDs dos canais
- IDs dos cargos
- Nome da streamer
- Cores
- Emojis
- Mensagens padrão

---

## 11. Arquitetura

Administrador
↓
Slash Command
↓
Validação
↓
Criação da Embed
↓
Remoção da mensagem anterior (apenas Live)
↓
Nova publicação
↓
Persistência do Message ID

---

## 12. Tecnologias

- Node.js LTS
- TypeScript
- discord.js v14
- pnpm
- PM2 (produção)

---

## 13. Diretrizes

- Bot privado.
- Um único servidor.
- Registrar comandos por Guild.
- Menor conjunto possível de permissões.
- Token em variável de ambiente.
- Código modular.

---

## 14. Roadmap V2

- Dashboard Web
- Integração Twitch
- Integração YouTube
- Agendamento
- Templates
- Logs
- Histórico de comandos
- Múltiplos streamers
