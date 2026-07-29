import { TextInputStyle } from "discord.js";
import { config } from "../config/index.js";
import { buildOffEmbed } from "../embeds/announcement.js";
import { formatIssues, LIMITS, offInputSchema } from "../lib/input.js";
import { captureOwnMessages } from "../services/announce.js";
import { isAviso } from "../services/aviso.js";
import { readModalFields } from "../services/modal.js";
import type { CommandSpec } from "./run-announcement.js";

const modal = {
	title: "Encerrar live",
	fields: [
		{
			id: "mensagem",
			label: "Agradecimento (opcional)",
			style: TextInputStyle.Paragraph,
			required: false,
			maxLength: LIMITS.modalText,
			placeholder: "Em branco usa o texto padrão de despedida.",
		},
	],
};

export const offSpec: CommandSpec = {
	name: "off",
	description: "Anuncia o encerramento da live",
	modal,
	targetChannelId: config.channels.lives,

	async buildPlan({ submitted, targetChannel, mode }) {
		const parsed = offInputSchema.safeParse(readModalFields(submitted, modal));

		if (!parsed.success) {
			await submitted.editReply(formatIssues(parsed.error));
			return null;
		}

		// D-02: sem live ativa, o comando é recusado — anunciar o fim de uma live
		// que nunca houve é afirmar algo falso, e o embed cinza ficaria no canal
		// até o próximo /live (D-03).
		//
		// A checagem não se aplica ao teste: ali o destino é o canal da staff, e
		// exigir uma live real no ar para conferir a aparência do embed
		// inverteria o propósito do modo.
		if (mode === "producao") {
			const botId = submitted.client.user?.id;

			if (!botId) {
				await submitted.editReply(
					"Bot não está pronto. Tente de novo em instantes.",
				);
				return null;
			}

			// Avisos não contam como live ativa. Um aviso sozinho no canal — "a
			// live de hoje foi cancelada", por exemplo — faria esta checagem
			// passar e o bot anunciaria o fim de uma live que nunca começou,
			// justamente o que a D-02 existe para impedir (D-22).
			const ativos = await captureOwnMessages(
				targetChannel,
				botId,
				(message) => !isAviso(message),
			);

			if (ativos.length === 0) {
				await submitted.editReply(
					"Não há live ativa para encerrar. Nada foi publicado.",
				);
				return null;
			}
		}

		return {
			command: "off",
			titulo: config.embeds.off.title,
			embed: buildOffEmbed(parsed.data),
			targetChannelId: config.channels.lives,
			// Encerramento não pinga @Live: quem precisava saber já foi
			// notificado no /live. Ping de despedida só treina o membro a
			// silenciar o cargo, custando a notificação que importa (D-15).
			roleId: null,
			// Substitui o anúncio da live e limpa os avisos junto: encerrada a
			// live, nada do que se avisou sobre ela ainda vale (D-22).
			replace: "tudo",
		};
	},
};
