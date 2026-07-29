import type { Message } from "discord.js";
import { config } from "../config/index.js";
import { parseExpiry } from "../lib/expiry.js";

/**
 * Classificação e prazo dos avisos temporários (D-21).
 *
 * Funções puras, sem I/O: recebem mensagens já capturadas e um instante. É o que
 * permite testar a expiração com relógio fixo, sem tocar na rede (D-10).
 */

/**
 * A mensagem é um aviso do `/anuncio`?
 *
 * O discriminador é o `author.name` do embed. Não há colisão possível entre os
 * comandos: `/live` usa outro texto, `/off` não define author nenhum, e `/post`
 * publica em outro canal. Presumir "toda mensagem do bot no canal de lives é um
 * anúncio de live" era verdade até este comando existir — e é justamente o que
 * faria o `/off` encerrar uma live que nunca começou.
 */
export function isAviso(message: Message): boolean {
	return message.embeds[0]?.author?.name === config.embeds.aviso.title;
}

/**
 * Quando o aviso vence.
 *
 * O prazo vive no campo de expiração do próprio embed, porque não há
 * persistência (D-01). Campo ausente, renomeado ou corrompido cai em
 * `publicação + prazo padrão`: sem esse fallback, um parse quebrado deixaria o
 * aviso imortal no canal — o único desfecho inaceitável.
 */
export function expiryOf(message: Message): Date {
	const campo = message.embeds[0]?.fields?.find(
		(field) => field.name === config.embeds.aviso.expiresLabel,
	);

	const declarado = campo ? parseExpiry(campo.value) : null;

	return (
		declarado ?? new Date(message.createdTimestamp + config.avisos.defaultTtlMs)
	);
}

/** Os avisos já vencidos em `now`. Não-avisos nunca entram no resultado. */
export function expiredAvisos(
	messages: readonly Message[],
	now: Date,
): Message[] {
	return messages.filter(
		(message) =>
			isAviso(message) && expiryOf(message).getTime() <= now.getTime(),
	);
}
