import {
	ActionRowBuilder,
	ButtonBuilder,
	ButtonStyle,
	type EmbedBuilder,
	type ModalSubmitInteraction,
} from "discord.js";
import type { Mode } from "../commands/types.js";
import { config } from "../config/index.js";

export type ConfirmationResult = "publicar" | "cancelado" | "expirado";

type ConfirmOptions = {
	interaction: ModalSubmitInteraction;
	/** O embed que será publicado — exibido aqui sem reconstrução (D-13). */
	embed: EmbedBuilder;
	/** Cargo que será notificado, ou `null` quando a publicação não pinga ninguém. */
	roleId: string | null;
	/** Canal de destino, mostrado no aviso. */
	targetChannelId: string;
	mode: Mode;
};

/**
 * Preview + confirmação antes de publicar (D-13).
 *
 * Existe porque uma notificação NÃO pode ser desfeita: a RN-09 torna toda
 * publicação um ping, e corrigir um anúncio errado significa notificar todo
 * mundo de novo. Um clique elimina essa classe inteira de erro.
 */
export async function requestConfirmation(
	options: ConfirmOptions,
): Promise<ConfirmationResult> {
	const { interaction, embed, roleId, targetChannelId, mode } = options;

	// O custom_id carrega o id da interação: duas execuções simultâneas não podem
	// colidir nos botões uma da outra.
	const publishId = `publish:${interaction.id}`;
	const cancelId = `cancel:${interaction.id}`;

	const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
		new ButtonBuilder()
			.setCustomId(publishId)
			.setLabel("Publicar")
			.setStyle(ButtonStyle.Success),
		new ButtonBuilder()
			.setCustomId(cancelId)
			.setLabel("Cancelar")
			.setStyle(ButtonStyle.Secondary),
	);

	const reply = await interaction.editReply({
		content: [
			mode === "teste"
				? "**Teste.** Não vai para o canal de anúncios e não notifica ninguém."
				: "**Confira antes de publicar.**",
			`Destino: <#${targetChannelId}> · ${
				roleId ? `Vai notificar <@&${roleId}>` : "Não notifica ninguém"
			}`,
		].join("\n"),
		embeds: [embed],
		components: [row],
		// O preview não pode notificar ninguém — só publica quem clicar.
		allowedMentions: { parse: [] },
	});

	try {
		const click = await reply.awaitMessageComponent({
			filter: (i) => i.user.id === interaction.user.id,
			time: config.confirmationTimeoutMs,
		});

		// Interação de botão também expira em 3s — deferUpdate antes de qualquer I/O.
		await click.deferUpdate();

		return click.customId === publishId ? "publicar" : "cancelado";
	} catch {
		// awaitMessageComponent rejeita por timeout.
		return "expirado";
	}
}

/**
 * Encerra o preview removendo os componentes.
 *
 * Sempre chamado, em qualquer desfecho: botão órfão que não responde a clique é
 * pior que botão ausente. Remover também impede duplo-clique publicar duas vezes.
 */
export async function closePreview(
	interaction: ModalSubmitInteraction,
	content: string,
): Promise<void> {
	await interaction.editReply({
		content,
		embeds: [],
		components: [],
		allowedMentions: { parse: [] },
	});
}
