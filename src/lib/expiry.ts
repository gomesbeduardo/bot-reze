/**
 * O instante de expiração de um aviso, escrito e lido no formato de timestamp
 * dinâmico do Discord (D-21).
 *
 * As duas funções são inversas e vivem juntas de propósito: o formato é a fonte
 * de verdade do prazo, e ele é gravado num arquivo (o embed) e lido em outro (a
 * vassoura). Separá-las deixaria dois lugares para o formato divergir.
 *
 * `<t:unix:R>` renderiza como "em 6 horas" no cliente de cada pessoa, no fuso
 * dela, contando sozinho. É por isso que o prazo cabe no embed sem parecer
 * metadado técnico: o dado que a vassoura obedece é o mesmo que o membro lê.
 */

const TAG = /^<t:(\d+):R>$/;

export function formatExpiry(date: Date): string {
	return `<t:${Math.floor(date.getTime() / 1000)}:R>`;
}

/** `null` quando o valor não é um tag de timestamp — quem chama decide o fallback. */
export function parseExpiry(value: string): Date | null {
	const match = TAG.exec(value.trim());

	if (!match?.[1]) return null;

	const seconds = Number(match[1]);

	if (!Number.isSafeInteger(seconds)) return null;

	return new Date(seconds * 1000);
}
