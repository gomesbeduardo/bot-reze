import { type Client, TextChannel } from "discord.js";
import { config } from "../config/index.js";
import { sendAlert } from "../lib/alert.js";
import { captureOwnMessages, deleteMessages } from "./announce.js";
import { expiredAvisos, isAviso } from "./aviso.js";

/**
 * Vassoura dos avisos temporários (D-21).
 *
 * Não há timer por mensagem, e isso é deliberado: um `setTimeout` de 6h morre no
 * primeiro deploy — e este bot faz deploy recreate a cada merge — deixando o
 * aviso no canal para sempre. A varredura periódica é auto-corretiva, como a do
 * D-01: qualquer que seja o estado do canal e quantas vezes o processo tenha
 * reiniciado, o resultado converge para "nenhum aviso vencido no ar".
 *
 * Varre **apenas** o canal de lives. O canal da staff nunca é tocado: é onde
 * mora o log de auditoria (RN-12) e o aviso de `/test-anuncio`, que por ser
 * teste não apaga nem é apagado (RN-19).
 */
export async function sweepExpiredAvisos(
	client: Client,
	botId: string,
): Promise<void> {
	const channel = await client.channels
		.fetch(config.channels.lives)
		.catch(() => null);

	if (!(channel instanceof TextChannel)) {
		throw new Error("canal de lives indisponível para a varredura de avisos");
	}

	const avisos = await captureOwnMessages(channel, botId, isAviso);
	const vencidos = expiredAvisos(avisos, new Date());

	if (vencidos.length === 0) return;

	// `deleteMessages` tolera 10008: um aviso apagado à mão nesse meio-tempo já
	// cumpriu o objetivo da varredura.
	await deleteMessages(vencidos);

	console.log(`[avisos] ${vencidos.length} aviso(s) vencido(s) removido(s)`);
}

/**
 * A varredura que nunca lança.
 *
 * Erro não pode interromper o intervalo: uma falha de rede desligaria a
 * expiração até o próximo deploy, e os avisos vencidos ficariam no canal. O
 * alerta avisa quem cuida do bot, e a passagem seguinte tenta de novo.
 */
export async function sweepSafely(
	client: Client,
	botId: string,
): Promise<void> {
	try {
		await sweepExpiredAvisos(client, botId);
	} catch (error) {
		console.error("[avisos] falha na varredura:", error);
		await sendAlert(
			"Falha ao expirar avisos",
			error instanceof Error ? (error.stack ?? error.message) : String(error),
		);
	}
}

/**
 * Liga a varredura. Devolve a função que a desliga, como o `startHeartbeat`.
 *
 * A primeira passagem é imediata, e é ela que cobre o tempo em que o bot esteve
 * fora do ar: um aviso que venceu durante um deploy sai no boot seguinte, não no
 * fim do intervalo.
 *
 * `unref()` no timer para não segurar o processo vivo durante o shutdown.
 */
export function startAvisoJanitor(client: Client, botId: string): () => void {
	const run = (): Promise<void> => sweepSafely(client, botId);

	void run();

	const timer = setInterval(() => void run(), config.avisos.janitorIntervalMs);
	timer.unref();

	return () => clearInterval(timer);
}
