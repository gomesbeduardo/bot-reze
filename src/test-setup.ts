/**
 * Ambiente sintético para os testes.
 *
 * `config` é avaliado no import, então estas variáveis precisam existir antes de
 * qualquer módulo sob teste ser carregado — daí `setupFiles` no vitest.config.
 * Valores fictícios de propósito: nenhum teste toca a rede.
 */
const FAKE = {
	DISCORD_TOKEN: "token-de-teste",
	DISCORD_APPLICATION_ID: "100000000000000001",
	DISCORD_GUILD_ID: "100000000000000002",
	CHANNEL_STAFF_ID: "200000000000000001",
	CHANNEL_LIVES_ID: "200000000000000002",
	CHANNEL_POSTS_ID: "200000000000000003",
	ROLE_STAFF_ID: "300000000000000001",
	ROLE_LIVE_ID: "300000000000000002",
	ROLE_POSTS_ID: "300000000000000003",
	STREAMER_NAME: "Reze",
	EMBED_THUMBNAIL_URL: "https://exemplo.invalid/thumb.png",
	OFF_DEFAULT_MESSAGE: "despedida sintética de teste",
};

for (const [chave, valor] of Object.entries(FAKE)) {
	process.env[chave] = valor;
}

// Garantir que observabilidade fique inerte nos testes.
process.env.HEALTHCHECK_URL = undefined as unknown as string;
process.env.ALERT_WEBHOOK_URL = undefined as unknown as string;
delete process.env.HEALTHCHECK_URL;
delete process.env.ALERT_WEBHOOK_URL;
