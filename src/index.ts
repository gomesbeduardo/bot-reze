import { Client, Events, GatewayIntentBits } from "discord.js";
import { config } from "./config/index.js";
import { handleInteraction } from "./events/interaction-create.js";
import { sendAlert } from "./lib/alert.js";
import { startHeartbeat } from "./lib/heartbeat.js";
import { startAvisoJanitor } from "./services/expire-avisos.js";

/**
 * Apenas a intent `Guilds`. O bot não lê conteúdo de mensagem, então nenhuma
 * intent privilegiada é necessária — e nenhuma aprovação da Discord também.
 */
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

/**
 * Só é conhecida depois do `ClientReady`, que é onde o id do bot existe — e a
 * varredura precisa dele para reconhecer as próprias mensagens.
 */
let stopAvisoJanitor: () => void = () => {};

client.once(Events.ClientReady, (ready) => {
	console.log(`[bot] conectado como ${ready.user.tag}`);
	stopAvisoJanitor = startAvisoJanitor(ready, ready.user.id);
});

client.on(
	Events.InteractionCreate,
	(interaction) => void handleInteraction(interaction),
);

client.on(Events.Error, (error) => {
	console.error("[bot] erro do client:", error);
	void sendAlert("Erro do client", error.stack ?? error.message);
});

client.on(Events.ShardDisconnect, (event, shardId) => {
	console.error(`[bot] shard ${shardId} desconectou (código ${event.code})`);
	void sendAlert("Shard desconectou", `shard ${shardId}, código ${event.code}`);
});

const stopHeartbeat = startHeartbeat();

async function shutdown(signal: string): Promise<void> {
	console.log(`[bot] recebido ${signal}, encerrando`);
	stopHeartbeat();
	stopAvisoJanitor();
	await client.destroy();
	process.exitCode = 0;
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

/**
 * Erro não capturado derruba o processo — e isso é correto: o Fly reinicia, e o
 * heartbeat perdido gera alerta. Melhor crashar que operar inconsistente.
 */
process.on("unhandledRejection", (reason) => {
	console.error("[bot] rejeição não tratada:", reason);
	void sendAlert("Rejeição não tratada", String(reason));
});

await client.login(config.discord.token);
