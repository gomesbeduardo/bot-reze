import {
	ActionRowBuilder,
	type ChatInputCommandInteraction,
	ModalBuilder,
	type ModalSubmitInteraction,
	TextInputBuilder,
	type TextInputStyle,
} from "discord.js";
import { config } from "../config/index.js";

export type ModalField = {
	/** Vira o `custom_id` do input e a chave lida de volta na submissão. */
	id: string;
	label: string;
	style: TextInputStyle;
	required: boolean;
	maxLength: number;
	placeholder?: string;
};

export type ModalSpec = {
	/** Título da janela. O Discord corta em 45 caracteres. */
	title: string;
	/** Máximo de 5 — o Discord recusa o modal inteiro a partir do sexto. */
	fields: readonly ModalField[];
};

/**
 * Abre o modal e espera o envio.
 *
 * **`showModal` precisa ser a PRIMEIRA resposta da interação.** Não existe
 * `deferReply` antes: deferir já responde, e o Discord recusa o modal depois
 * disso. É a única exceção à regra de deferir primeiro, e ela só é segura
 * porque nada aqui faz I/O antes do `showModal` — a autorização que roda antes
 * é síncrona.
 *
 * O `custom_id` carrega o id da interação: dois comandos abertos ao mesmo tempo
 * não podem capturar o envio um do outro.
 *
 * Devolve `null` quando o modal expira sem envio. Não há o que responder nesse
 * caso — `showModal` já consumiu a resposta da interação, e a janela sumiu da
 * tela de quem abriu.
 */
export async function showAndAwaitModal(
	interaction: ChatInputCommandInteraction,
	spec: ModalSpec,
): Promise<ModalSubmitInteraction | null> {
	const customId = `modal:${interaction.id}`;

	const modal = new ModalBuilder().setCustomId(customId).setTitle(spec.title);

	modal.addComponents(
		spec.fields.map((field) => {
			const input = new TextInputBuilder()
				.setCustomId(field.id)
				.setLabel(field.label)
				.setStyle(field.style)
				.setRequired(field.required)
				.setMaxLength(field.maxLength);

			if (field.placeholder) {
				input.setPlaceholder(field.placeholder);
			}

			return new ActionRowBuilder<TextInputBuilder>().addComponents(input);
		}),
	);

	await interaction.showModal(modal);

	try {
		return await interaction.awaitModalSubmit({
			time: config.modalTimeoutMs,
			filter: (submitted) =>
				submitted.customId === customId &&
				submitted.user.id === interaction.user.id,
		});
	} catch {
		// awaitModalSubmit rejeita por timeout.
		return null;
	}
}

/**
 * Lê os campos preenchidos, omitindo os vazios.
 *
 * O modal devolve `""` para campo opcional deixado em branco, mas os schemas
 * esperam a chave **ausente** — com `exactOptionalPropertyTypes`, `{ link: "" }`
 * não é o mesmo que `{}`, e `""` passaria por `.optional()` e viraria descrição
 * vazia no embed.
 */
export function readModalFields(
	submitted: ModalSubmitInteraction,
	spec: ModalSpec,
): Record<string, unknown> {
	const entries = spec.fields.flatMap((field) => {
		const value = submitted.fields.getTextInputValue(field.id).trim();
		return value ? [[field.id, value] as const] : [];
	});

	return Object.fromEntries(entries);
}
