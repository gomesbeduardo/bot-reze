import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { config } from "../config/index.js";
import { buildLiveEmbed } from "../embeds/announcement.js";
import { announcementInputSchema, formatIssues } from "../lib/input.js";
import { readAnnouncementOptions } from "./options.js";
import { runAnnouncementCommand } from "./run-announcement.js";
import type { Command } from "./types.js";

export const live: Command = {
	data: new SlashCommandBuilder()
		.setName("live")
		.setDescription("Anuncia o início da live")
		.addStringOption((o) =>
			o.setName("titulo").setDescription("Nome da live").setRequired(true),
		)
		.addStringOption((o) =>
			o.setName("mensagem").setDescription("Descrição (opcional)"),
		)
		.addStringOption((o) =>
			o.setName("link").setDescription("Link da live (opcional)"),
		)
		// Camada de UX da autorização; a trava real está em authorize() (D-06).
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
		.setDMPermission(false),

	async execute(interaction) {
		await runAnnouncementCommand(
			interaction,
			config.channels.lives,
			async () => {
				const parsed = announcementInputSchema.safeParse(
					readAnnouncementOptions(interaction),
				);

				if (!parsed.success) {
					await interaction.editReply(formatIssues(parsed.error));
					return null;
				}

				return {
					command: "live",
					titulo: parsed.data.titulo,
					embed: buildLiveEmbed(parsed.data),
					targetChannelId: config.channels.lives,
					roleId: config.roles.live,
					// RN-06: o canal de lives mantém exatamente um anúncio ativo.
					replacePrevious: true,
				};
			},
		);
	},
};
