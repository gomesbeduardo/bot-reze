import {
	type EmbedBuilder,
	type Message,
	RESTJSONErrorCodes,
	type TextChannel,
} from "discord.js";
import { config } from "../config/index.js";

/**
 * Mensagens do próprio bot no canal, da mais recente para a mais antiga.
 *
 * O canal é a fonte de verdade (D-01): nada de ID salvo em arquivo, que
 * dessincroniza quando alguém apaga a mensagem na mão ou o processo reinicia.
 */
export async function captureOwnMessages(
	channel: TextChannel,
	botId: string,
): Promise<Message[]> {
	const recentes = await channel.messages.fetch({ limit: config.sweepLimit });
	return [...recentes.values()].filter(
		(message) => message.author.id === botId,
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

export type PublishOptions = {
	channel: TextChannel;
	embed: EmbedBuilder;
	/**
	 * Cargo a notificar. A menção vai no `content` — embed não notifica ninguém
	 * (RN-09). `null` publica sem notificar ninguém, como no `/off`: o
	 * encerramento é informação de quem já estava assistindo, não convite.
	 */
	roleId: string | null;
	/** Remover anúncios anteriores do bot. `false` no /post, que é histórico (RN-07). */
	replacePrevious: boolean;
	botId: string;
};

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
	const { channel, embed, roleId, replacePrevious, botId } = options;

	const anteriores = replacePrevious
		? await captureOwnMessages(channel, botId)
		: [];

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
