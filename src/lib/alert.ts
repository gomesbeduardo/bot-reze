import { config } from "../config/index.js";

/**
 * Alerta em canal privado do Discord (D-05).
 *
 * Nunca lança: uma falha ao alertar não pode derrubar o bot nem mascarar o erro
 * original que motivou o alerta.
 */
export async function sendAlert(
	titulo: string,
	detalhe: string,
): Promise<void> {
	const url = config.observability.alertWebhookUrl;

	if (!url) return;

	try {
		await fetch(url, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				content: `⚠️ **${titulo}**\n\`\`\`\n${detalhe.slice(0, 1800)}\n\`\`\``,
				allowed_mentions: { parse: [] },
			}),
		});
	} catch (error) {
		console.error("[alert] falha ao enviar webhook:", error);
	}
}
