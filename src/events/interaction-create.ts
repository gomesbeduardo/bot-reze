import type { Interaction } from "discord.js";
import { commandsByName } from "../commands/index.js";
import { sendAlert } from "../lib/alert.js";

/**
 * Ponto único de entrada das interações.
 *
 * Nenhum erro cru chega ao usuário: o reply é a fronteira, e stack trace ali
 * vazaria estrutura interna dentro do Discord.
 */
export async function handleInteraction(
	interaction: Interaction,
): Promise<void> {
	if (!interaction.isChatInputCommand()) return;

	const command = commandsByName.get(interaction.commandName);

	if (!command) {
		console.error(
			`[interaction] comando desconhecido: ${interaction.commandName}`,
		);
		return;
	}

	try {
		await command.execute(interaction);
	} catch (error) {
		console.error(`[interaction] falha em /${interaction.commandName}:`, error);

		void sendAlert(
			`Falha em /${interaction.commandName}`,
			error instanceof Error ? (error.stack ?? error.message) : String(error),
		);

		const aviso = "Algo deu errado. Nada foi publicado — tente de novo.";

		try {
			if (interaction.deferred || interaction.replied) {
				await interaction.editReply({
					content: aviso,
					embeds: [],
					components: [],
				});
			}
		} catch (replyError) {
			console.error("[interaction] falha ao avisar o usuário:", replyError);
		}
	}
}
