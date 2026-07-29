import { config } from "../config/index.js";
import { buildLiveEmbed } from "../embeds/announcement.js";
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
	title: "Anunciar live",
	fields: [tituloField, mensagemField, detalhesField, linkField],
};

export const liveSpec: CommandSpec = {
	name: "live",
	description: "Anuncia o início da live",
	modal,
	targetChannelId: config.channels.lives,

	async buildPlan({ submitted }) {
		const parsed = announcementInputSchema.safeParse(
			readModalFields(submitted, modal),
		);

		if (!parsed.success) {
			await submitted.editReply(formatIssues(parsed.error));
			return null;
		}

		return {
			command: "live",
			titulo: parsed.data.titulo,
			embed: buildLiveEmbed(parsed.data),
			targetChannelId: config.channels.lives,
			roleId: config.roles.live,
			// RN-06: o canal de lives mantém exatamente um anúncio ativo. E leva
			// os avisos junto: aviso é temporário, e o que ele avisava perdeu o
			// sentido no momento em que a live entrou no ar (D-22).
			replace: "tudo",
		};
	},
};
