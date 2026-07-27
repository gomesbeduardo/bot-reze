import type { Message, TextChannel, User } from "discord.js";

type AuditEntry = {
	staffChannel: TextChannel;
	author: User;
	command: string;
	titulo: string;
	targetChannelId: string;
	published: Message;
};

/**
 * Registro de auditoria no canal da staff (RN-12).
 *
 * Dá à staff um histórico compartilhado de quem anunciou o quê, sem banco de
 * dados: o próprio Discord é o armazenamento. O reply efêmero não serve para
 * isso — some, e só o autor o vê.
 *
 * Cancelamentos, expirações e recusas NÃO são registrados (RN-16): audita-se o
 * que foi ao ar.
 */
export async function logAnnouncement(entry: AuditEntry): Promise<void> {
	const { staffChannel, author, command, titulo, targetChannelId, published } =
		entry;

	await staffChannel.send({
		content: [
			`📋 ${author} publicou \`/${command}\``,
			`**${titulo}**`,
			`→ <#${targetChannelId}> · [ver mensagem](${published.url})`,
		].join("\n"),
		// RN-17: o log nunca notifica ninguém, nem o autor mencionado acima.
		allowedMentions: { parse: [] },
	});
}

/**
 * Falha ao registrar NÃO desfaz a publicação: o anúncio já foi ao ar, e log
 * ausente é menos grave que estado inconsistente. Registra no console e segue.
 */
export async function logAnnouncementSafely(entry: AuditEntry): Promise<void> {
	try {
		await logAnnouncement(entry);
	} catch (error) {
		console.error("[audit] falha ao registrar no canal da staff:", error);
	}
}
