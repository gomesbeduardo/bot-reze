import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { config } from "../config/index.js";
import { buildPostEmbed } from "../embeds/announcement.js";
import { announcementInputSchema, formatIssues } from "../lib/input.js";
import { readAnnouncementOptions } from "./options.js";
import { runAnnouncementCommand } from "./run-announcement.js";
import type { Command } from "./types.js";

export const post: Command = {
	data: new SlashCommandBuilder()
		.setName("post")
		.setDescription("Anuncia um novo post")
		.addStringOption((o) =>
			o.setName("titulo").setDescription("Título do post").setRequired(true),
		)
		.addStringOption((o) =>
			o.setName("mensagem").setDescription("Descrição (opcional)"),
		)
		.addStringOption((o) =>
			o.setName("link").setDescription("Link do post (opcional)"),
		)
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
		.setDMPermission(false),

	async execute(interaction) {
		await runAnnouncementCommand(
			interaction,
			config.channels.posts,
			async () => {
				const parsed = announcementInputSchema.safeParse(
					readAnnouncementOptions(interaction),
				);

				if (!parsed.success) {
					await interaction.editReply(formatIssues(parsed.error));
					return null;
				}

				return {
					command: "post",
					titulo: parsed.data.titulo,
					embed: buildPostEmbed(parsed.data),
					targetChannelId: config.channels.posts,
					roleId: config.roles.posts,
					// RN-07: o canal de posts é histórico permanente — nunca remove nada.
					replacePrevious: false,
				};
			},
		);
	},
};
