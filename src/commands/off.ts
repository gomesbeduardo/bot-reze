import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { config } from "../config/index.js";
import { buildOffEmbed } from "../embeds/announcement.js";
import { captureOwnMessages } from "../services/announce.js";
import { runAnnouncementCommand } from "./run-announcement.js";
import type { Command } from "./types.js";

export const off: Command = {
	data: new SlashCommandBuilder()
		.setName("off")
		.setDescription("Anuncia o encerramento da live")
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

				return {
					command: "off",
					titulo: config.embeds.off.title,
					embed: buildOffEmbed(),
					targetChannelId: config.channels.lives,
					roleId: config.roles.live,
					replacePrevious: true,
				};
			},
		);
	},
};
