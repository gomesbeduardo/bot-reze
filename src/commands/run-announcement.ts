import {
	type ChatInputCommandInteraction,
	type EmbedBuilder,
	MessageFlags,
	TextChannel,
} from "discord.js";
import { publishAnnouncement } from "../services/announce.js";
import { logAnnouncementSafely } from "../services/audit.js";
import { authorize } from "../services/authorize.js";
import { closePreview, requestConfirmation } from "../services/confirm.js";

export type AnnouncementPlan = {
	/** Nome do comando, para o log de auditoria. */
	command: string;
	/** Título do anúncio, para o log. */
	titulo: string;
	/** O embed já montado — publicado sem reconstrução (D-13). */
	embed: EmbedBuilder;
	targetChannelId: string;
	/** `null` publica sem menção alguma — é o caso do `/off`. */
	roleId: string | null;
	/** `false` no /post: o canal de posts é histórico permanente (RN-07). */
	replacePrevious: boolean;
};

/** Retornar `null` aborta antes do preview, com a mensagem já enviada ao usuário. */
export type PlanBuilder = (
	interaction: ChatInputCommandInteraction,
	targetChannel: TextChannel,
) => Promise<AnnouncementPlan | null>;

/**
 * Fluxo único dos três comandos (§6.1 do PRD).
 *
 * defer → autoriza → monta → preview → confirma → publica → deleta → loga.
 * Nenhuma etapa é opcional; a única variação entre comandos está no `PlanBuilder`.
 */
export async function runAnnouncementCommand(
	interaction: ChatInputCommandInteraction,
	targetChannelId: string,
	buildPlan: PlanBuilder,
): Promise<void> {
	// Primeira linha, sempre: a interação expira em 3 segundos e o que vem
	// depois faz I/O de rede.
	await interaction.deferReply({ flags: MessageFlags.Ephemeral });

	const auth = authorize(interaction);

	if (!auth.allowed) {
		await interaction.editReply(auth.reason);
		return;
	}

	const targetChannel = await interaction.client.channels
		.fetch(targetChannelId)
		.catch(() => null);

	if (!(targetChannel instanceof TextChannel)) {
		await interaction.editReply(
			"Canal de destino indisponível. Avise quem administra o bot.",
		);
		return;
	}

	const plan = await buildPlan(interaction, targetChannel);

	if (!plan) {
		return;
	}

	const decisao = await requestConfirmation({
		interaction,
		embed: plan.embed,
		roleId: plan.roleId,
		targetChannelId: plan.targetChannelId,
	});

	if (decisao === "cancelado") {
		await closePreview(interaction, "Cancelado. Nada foi publicado.");
		return;
	}

	if (decisao === "expirado") {
		await closePreview(
			interaction,
			"Preview expirou. Nada foi publicado — rode o comando de novo.",
		);
		return;
	}

	const botId = interaction.client.user?.id;

	if (!botId) {
		await closePreview(
			interaction,
			"Bot não está pronto. Tente de novo em instantes.",
		);
		return;
	}

	const published = await publishAnnouncement({
		channel: targetChannel,
		embed: plan.embed,
		roleId: plan.roleId,
		replacePrevious: plan.replacePrevious,
		botId,
	});

	await logAnnouncementSafely({
		staffChannel: auth.staffChannel,
		author: interaction.user,
		command: plan.command,
		titulo: plan.titulo,
		targetChannelId: plan.targetChannelId,
		published,
	});

	await closePreview(interaction, `Publicado em <#${plan.targetChannelId}>.`);
}
