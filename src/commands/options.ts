import type { ChatInputCommandInteraction } from "discord.js";

/**
 * Lê as opções de anúncio da interação.
 *
 * `getString` devolve `null` para opção ausente, mas o schema espera a chave
 * ausente — com `exactOptionalPropertyTypes`, `{ link: undefined }` não é o
 * mesmo que `{}`. Por isso a montagem condicional em vez de atribuir undefined.
 */
export function readAnnouncementOptions(
	interaction: ChatInputCommandInteraction,
): Record<string, unknown> {
	const titulo = interaction.options.getString("titulo", true);
	const mensagem = interaction.options.getString("mensagem");
	const link = interaction.options.getString("link");

	return {
		titulo,
		...(mensagem !== null ? { mensagem } : {}),
		...(link !== null ? { link } : {}),
	};
}

/** Idem para o `/off`, cujo único campo livre é o agradecimento. */
export function readOffOptions(
	interaction: ChatInputCommandInteraction,
): Record<string, unknown> {
	const mensagem = interaction.options.getString("mensagem");

	return mensagem !== null ? { mensagem } : {};
}
