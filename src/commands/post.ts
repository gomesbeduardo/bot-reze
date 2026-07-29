import { config } from "../config/index.js";
import { buildPostEmbed } from "../embeds/announcement.js";
import { announcementInputSchema, formatIssues } from "../lib/input.js";
import { readModalFields } from "../services/modal.js";
import {
	detalhesField,
	linkField,
	mensagemField,
	tituloField,
} from "./fields.js";
import type { CommandSpec } from "./run-announcement.js";

const modal = {
	title: "Anunciar post",
	fields: [tituloField, mensagemField, detalhesField, linkField],
};

export const postSpec: CommandSpec = {
	name: "post",
	description: "Anuncia um novo post",
	modal,
	targetChannelId: config.channels.posts,

	async buildPlan({ submitted }) {
		const parsed = announcementInputSchema.safeParse(
			readModalFields(submitted, modal),
		);

		if (!parsed.success) {
			await submitted.editReply(formatIssues(parsed.error));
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
};
