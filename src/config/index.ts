import { loadEnv } from "./env.js";

const env = loadEnv();

/**
 * Configuração única do bot. Todo valor de apresentação vive aqui — nenhum
 * literal de cor, emoji ou texto padrão deve aparecer no resto do código.
 */
export const config = {
	discord: {
		token: env.DISCORD_TOKEN,
		applicationId: env.DISCORD_APPLICATION_ID,
		guildId: env.DISCORD_GUILD_ID,
	},

	channels: {
		/** Painel de operação: origem dos comandos, preview e log (RN-10, RN-12). */
		staff: env.CHANNEL_STAFF_ID,
		/** Exatamente um anúncio ativo (RN-06). */
		lives: env.CHANNEL_LIVES_ID,
		/** Histórico permanente (RN-07). */
		posts: env.CHANNEL_POSTS_ID,
	},

	roles: {
		/** Autorizado a executar comandos (RN-01). */
		staff: env.ROLE_STAFF_ID,
		/** Notificado por /live e /off (RN-09). */
		live: env.ROLE_LIVE_ID,
		/** Notificado por /post (RN-09). */
		posts: env.ROLE_POSTS_ID,
	},

	observability: {
		healthcheckUrl: env.HEALTHCHECK_URL,
		alertWebhookUrl: env.ALERT_WEBHOOK_URL,
		/** Intervalo do heartbeat. Deve ser menor que o período configurado no healthchecks.io. */
		heartbeatIntervalMs: 60_000,
	},

	streamer: {
		name: env.STREAMER_NAME,
	},

	/** Cores dos embeds, conforme §9 do PRD. */
	colors: {
		live: 0xe53935,
		off: 0x9e9e9e,
		post: 0x1e88e5,
		preview: 0xffb300,
		/** Amarelo do aviso temporário — distinto das três cores de anúncio. */
		aviso: 0xfdd835,
	},

	embeds: {
		live: {
			title: "🔴 AO VIVO",
			/** Só o `/live` a exibe; `undefined` significa "embed sem imagem". */
			thumbnailUrl: env.EMBED_THUMBNAIL_URL,
		},
		off: {
			title: "⚫ Live Encerrada",
			/**
			 * Fallback quando o `/off` não recebe mensagem de agradecimento.
			 *
			 * O texto real vem de `OFF_DEFAULT_MESSAGE` e não é versionado. O
			 * literal abaixo é só a rede de segurança para a variável ausente —
			 * neutro de propósito, porque este arquivo é público.
			 */
			description:
				env.OFF_DEFAULT_MESSAGE ?? "A live foi encerrada. Até a próxima!",
		},
		post: { title: "📢 Novo Post" },
		aviso: {
			/**
			 * Também é o **discriminador** do aviso: é o `author.name` do embed, e
			 * o que `isAviso` compara para saber que aquela mensagem é um aviso e
			 * não um anúncio de live. Mudar este texto muda a classificação de
			 * todos os avisos já publicados — os antigos deixam de ser
			 * reconhecidos e só saem no próximo /live ou /off.
			 */
			title: "⚠️ AVISO",
			/** Rótulo do campo que guarda o instante de expiração. */
			expiresLabel: "Expira",
		},
		/** Rótulo do segundo bloco de texto, comum a /live e /post. */
		detailsLabel: "Detalhes",
	},

	/** Janela de decisão do preview antes de expirar (D-13). */
	confirmationTimeoutMs: 120_000,

	/**
	 * Janela para preencher e enviar o modal. Generosa de propósito — escrever o
	 * anúncio leva tempo — mas abaixo dos 15 minutos de validade do token da
	 * interação, que é o teto real.
	 */
	modalTimeoutMs: 600_000,

	/**
	 * Quantas mensagens varrer no canal de lives ao procurar anúncios anteriores.
	 * O canal mantém uma mensagem ativa, então 50 é folga larga (D-01).
	 */
	sweepLimit: 50,

	/** Aviso temporário do `/anuncio` (D-21). */
	avisos: {
		/** Prazo quando ninguém escreve duração — e fallback de parse (D-21). */
		defaultTtlMs: 6 * 60 * 60 * 1000,
		/**
		 * Intervalo da vassoura. Define a precisão da expiração: um aviso vence
		 * no seu instante, mas só é removido na passagem seguinte. 60s é barato
		 * (uma leitura de canal por minuto) e mantém o atraso imperceptível.
		 */
		janitorIntervalMs: 60_000,
		/** Abaixo disso o aviso sumiria antes de ser lido. */
		minMs: 5 * 60 * 1000,
		/** Acima disso não é mais aviso temporário — é anúncio, e tem comando próprio. */
		maxMs: 7 * 24 * 60 * 60 * 1000,
	},
} as const;

export type Config = typeof config;
