import { config } from "../config/index.js";
import { buildAvisoEmbed } from "../embeds/announcement.js";
import { avisoInputSchema, formatIssues } from "../lib/input.js";
import { readModalFields } from "../services/modal.js";
import { avisoMensagemField, duracaoField, tituloField } from "./fields.js";
import type { CommandSpec } from "./run-announcement.js";

const modal = {
	title: "Publicar aviso",
	fields: [tituloField, avisoMensagemField, duracaoField],
};

export const anuncioSpec: CommandSpec = {
	name: "anuncio",
	description: "Publica um aviso temporário no canal de lives",
	modal,
	targetChannelId: config.channels.lives,

	async buildPlan({ submitted }) {
		const parsed = avisoInputSchema.safeParse(
			readModalFields(submitted, modal),
		);

		if (!parsed.success) {
			await submitted.editReply(formatIssues(parsed.error));
			return null;
		}

		// O prazo é resolvido aqui, e não no builder: o embed precisa ser puro
		// para o preview e a publicação usarem o MESMO objeto (D-13). Se o
		// instante fosse calculado lá dentro, cada construção daria um valor
		// diferente.
		const expiraEm = new Date(
			Date.now() + (parsed.data.duracao ?? config.avisos.defaultTtlMs),
		);

		// Ao contrário do /off (D-02), não há checagem de live ativa: o
		// imprevisto mais comum é justamente o que acontece sem live no ar
		// ("a live de hoje não vai acontecer").
		return {
			command: "anuncio",
			titulo: parsed.data.titulo,
			embed: buildAvisoEmbed(parsed.data, expiraEm),
			targetChannelId: config.channels.lives,
			// Imprevisto é informação urgente para quem optou pelo cargo (RN-09).
			roleId: config.roles.live,
			// Só avisos. O anúncio de live/off é soberano no canal (D-22).
			replace: "avisos",
		};
	},
};
