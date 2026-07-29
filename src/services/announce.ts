import {
	type EmbedBuilder,
	type Message,
	RESTJSONErrorCodes,
	type TextChannel,
} from "discord.js";
import { config } from "../config/index.js";
import { isAviso } from "./aviso.js";

/**
 * Mensagens do próprio bot no canal, da mais recente para a mais antiga.
 *
 * O canal é a fonte de verdade (D-01): nada de ID salvo em arquivo, que
 * dessincroniza quando alguém apaga a mensagem na mão ou o processo reinicia.
 *
 * O `filter` opcional existe porque o canal de lives passou a ter duas classes
 * de mensagem do bot — anúncio e aviso (D-21) — e quem varre nem sempre quer as
 * duas.
 */
export async function captureOwnMessages(
	channel: TextChannel,
	botId: string,
	filter?: (message: Message) => boolean,
): Promise<Message[]> {
	const recentes = await channel.messages.fetch({ limit: config.sweepLimit });
	return [...recentes.values()].filter(
		(message) => message.author.id === botId && (filter?.(message) ?? true),
	);
}

/**
 * Deleta mensagens já capturadas, tolerando as que já não existem.
 *
 * `10008 Unknown Message` não é falha: se a mensagem já sumiu, o objetivo
 * (ausência dela) está cumprido.
 */
export async function deleteMessages(
	messages: readonly Message[],
): Promise<void> {
	for (const message of messages) {
		try {
			await message.delete();
		} catch (error) {
			const code = (error as { code?: number }).code;

			if (code !== RESTJSONErrorCodes.UnknownMessage) {
				throw error;
			}
		}
	}
}

/**
 * O que a publicação remove do canal antes de si.
 *
 * Três comportamentos reais, que um booleano não expressa (D-22):
 *
 * - `tudo` — `/live` e `/off`. O anúncio de live/off é soberano no canal: ele
 *   substitui o anterior (RN-06) **e** limpa os avisos, que são temporários por
 *   definição. É também o que garante, de graça, que o anúncio fique acima de
 *   qualquer aviso: publicar limpa os avisos, então ele passa a ser a mensagem
 *   mais recente e todo aviso posterior nasce abaixo.
 * - `avisos` — `/anuncio`. Mantém no máximo um aviso ativo e **nunca** toca no
 *   anúncio de live/off.
 * - `nada` — `/post`, que é histórico permanente (RN-07), e todo `/test-…`, onde
 *   apagar mensagens do bot apagaria o log de auditoria (RN-19).
 */
export type ReplaceScope = "tudo" | "avisos" | "nada";

export type PublishOptions = {
	channel: TextChannel;
	embed: EmbedBuilder;
	/**
	 * Cargo a notificar. A menção vai no `content` — embed não notifica ninguém
	 * (RN-09). `null` publica sem notificar ninguém, como no `/off`: o
	 * encerramento é informação de quem já estava assistindo, não convite.
	 */
	roleId: string | null;
	replace: ReplaceScope;
	botId: string;
};

function captureFor(
	scope: ReplaceScope,
	channel: TextChannel,
	botId: string,
): Promise<Message[]> {
	switch (scope) {
		case "nada":
			return Promise.resolve([]);
		case "avisos":
			return captureOwnMessages(channel, botId, isAviso);
		case "tudo":
			return captureOwnMessages(channel, botId);
	}
}

/**
 * Publica o anúncio e, quando aplicável, remove os anteriores.
 *
 * A ordem é deliberada (D-14): captura → publica → deleta o capturado.
 *
 * Deletar antes de publicar arrisca deixar o canal VAZIO se a publicação falhar
 * — com a live no ar e ninguém avisado. Publicando primeiro, a pior falha
 * possível são dois embeds coexistindo, que a varredura do próximo comando
 * conserta sozinha. Estado degradado é melhor que estado ausente.
 *
 * Capturar antes de publicar dispensa excluir a mensagem nova da lista.
 */
export async function publishAnnouncement(
	options: PublishOptions,
): Promise<Message> {
	const { channel, embed, roleId, replace, botId } = options;

	const anteriores = await captureFor(replace, channel, botId);

	const publicada = await channel.send({
		// A menção precisa estar aqui, no content. Dentro do embed ela renderiza
		// o nome do cargo e NÃO dispara notificação alguma (RN-09).
		...(roleId ? { content: `<@&${roleId}>` } : {}),
		embeds: [embed],
		// Trava explícita, nos dois casos: ou só este cargo pode ser notificado,
		// ou ninguém pode. Nunca omitir o campo.
		allowedMentions: roleId ? { roles: [roleId] } : { parse: [] },
	});

	await deleteMessages(anteriores);

	return publicada;
}
