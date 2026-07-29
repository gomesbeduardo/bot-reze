import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { config } from "../config/index.js";
import { buildOffEmbed } from "../embeds/announcement.js";
import { formatIssues, offInputSchema } from "../lib/input.js";
import { captureOwnMessages } from "../services/announce.js";
import { readOffOptions } from "./options.js";
import { runAnnouncementCommand } from "./run-announcement.js";
import type { Command } from "./types.js";

export const off: Command = {
	data: new SlashCommandBuilder()
		.setName("off")
		.setDescription("Anuncia o encerramento da live")
		.addStringOption((o) =>
			o
				.setName("mensagem")
				.setDescription("Agradecimento (opcional — há um texto padrão)"),
		)
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
		.setDMPermission(false),

	async execute(interaction) {
		await runAnnouncementCommand(
			interaction,
			config.channels.lives,
			async (_interaction, targetChannel) => {
				const botId = interaction.client.user?.id;

				if (!botId) {
					await interaction.editReply(
						"Bot não está pronto. Tente de novo em instantes.",
					);
					return null;
				}

				// RN-14: sem live ativa, o comando é recusado. Publicar um
				// "live encerrada" sem live havida pingaria @Live à toa — e
				// notificação sem informação treina o membro a ignorar o cargo.
				const ativos = await captureOwnMessages(targetChannel, botId);

				if (ativos.length === 0) {
					await interaction.editReply(
						"Não há live ativa para encerrar. Nada foi publicado.",
					);
					return null;
				}

				const parsed = offInputSchema.safeParse(readOffOptions(interaction));

				if (!parsed.success) {
					await interaction.editReply(formatIssues(parsed.error));
					return null;
				}

				return {
					command: "off",
					titulo: config.embeds.off.title,
					embed: buildOffEmbed(parsed.data),
					targetChannelId: config.channels.lives,
					// Encerramento não pinga @Live: quem precisava saber já foi
					// notificado no /live. Ping de despedida só treina o membro a
					// silenciar o cargo, custando a notificação que importa.
					roleId: null,
					replacePrevious: true,
				};
			},
		);
	},
};
