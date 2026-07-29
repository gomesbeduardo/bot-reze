import {
	type EmbedBuilder,
	MessageFlags,
	type ModalSubmitInteraction,
	TextChannel,
} from "discord.js";
import { publishAnnouncement } from "../services/announce.js";
import { logAnnouncementSafely } from "../services/audit.js";
import { authorize } from "../services/authorize.js";
import { closePreview, requestConfirmation } from "../services/confirm.js";
import { type ModalSpec, showAndAwaitModal } from "../services/modal.js";
import type { CommandContext, CommandInteraction, Mode } from "./types.js";

export type AnnouncementPlan = {
	/** Nome do comando, para o log de auditoria. */
	command: string;
	/** Título do anúncio, para o log. */
	titulo: string;
	/** O embed já montado — publicado sem reconstrução (D-13). */
	embed: EmbedBuilder;
	targetChannelId: string;
	/** `null` publica sem menção alguma — é o caso do `/off` e de todo teste. */
	roleId: string | null;
	/** `false` no /post: o canal de posts é histórico permanente (RN-07). */
	replacePrevious: boolean;
};

/** Retornar `null` aborta antes do preview, com a mensagem já enviada ao usuário. */
export type PlanBuilder = (
	context: CommandContext,
) => Promise<AnnouncementPlan | null>;

export type CommandSpec = {
	name: string;
	description: string;
	modal: ModalSpec;
	/** Canal de destino em produção. Em teste é sempre o canal da staff. */
	targetChannelId: string;
	buildPlan: PlanBuilder;
};

/**
 * Em teste, o anúncio vai para o canal de onde o comando saiu, sem notificar e
 * sem apagar nada.
 *
 * As três garantias são aplicadas **aqui**, e não em cada comando: um comando
 * novo não tem como esquecer de desligar o ping ou de proteger o canal. Em
 * especial `replacePrevious: false` — no canal da staff, apagar "anúncios
 * anteriores do bot" apagaria o log de auditoria.
 */
function applyMode(
	plan: AnnouncementPlan,
	mode: Mode,
	staffChannelId: string,
): AnnouncementPlan {
	if (mode === "producao") return plan;

	return {
		...plan,
		targetChannelId: staffChannelId,
		roleId: null,
		replacePrevious: false,
	};
}

/**
 * Fluxo único dos comandos de anúncio (§6.1 do PRD).
 *
 * autoriza → modal → defer → monta → preview → confirma → publica → deleta → loga.
 *
 * A autorização vem **antes** do modal porque `showModal` precisa ser a primeira
 * resposta da interação: não dá para deferir, checar e só então abrir a janela.
 * Isso é seguro porque `authorize()` é síncrono — nenhuma ida à rede entre
 * receber o comando e abrir o modal, que é o que mantém tudo dentro dos 3s.
 */
export async function runAnnouncementCommand(
	interaction: CommandInteraction,
	spec: CommandSpec,
	mode: Mode,
): Promise<void> {
	const auth = authorize(interaction);

	if (!auth.allowed) {
		// Ainda não houve resposta nem I/O — aqui `reply` é o correto, não `editReply`.
		await interaction.reply({
			content: auth.reason,
			flags: MessageFlags.Ephemeral,
		});
		return;
	}

	const submitted = await showAndAwaitModal(interaction, spec.modal);

	// Modal fechado ou expirado: `showModal` já consumiu a resposta e não há
	// nada na tela para atualizar.
	if (!submitted) return;

	// Primeira linha depois do envio: a interação do modal também expira em 3s.
	await submitted.deferReply({ flags: MessageFlags.Ephemeral });

	try {
		await publishFromModal(submitted, spec, mode, auth.staffChannel);
	} catch (error) {
		// O handler global alerta e loga; aqui só garantimos que quem rodou o
		// comando não fique olhando para um preview pendurado.
		await closePreview(
			submitted,
			"Algo deu errado. Nada foi publicado — tente de novo.",
		).catch(() => {});

		throw error;
	}
}

async function publishFromModal(
	submitted: ModalSubmitInteraction,
	spec: CommandSpec,
	mode: Mode,
	staffChannel: TextChannel,
): Promise<void> {
	const targetChannelId =
		mode === "teste" ? staffChannel.id : spec.targetChannelId;

	const targetChannel = await submitted.client.channels
		.fetch(targetChannelId)
		.catch(() => null);

	if (!(targetChannel instanceof TextChannel)) {
		await submitted.editReply(
			"Canal de destino indisponível. Avise quem administra o bot.",
		);
		return;
	}

	const built = await spec.buildPlan({
		submitted,
		targetChannel,
		mode,
	});

	if (!built) return;

	const plan = applyMode(built, mode, staffChannel.id);

	const decisao = await requestConfirmation({
		interaction: submitted,
		embed: plan.embed,
		roleId: plan.roleId,
		targetChannelId: plan.targetChannelId,
		mode,
	});

	if (decisao === "cancelado") {
		await closePreview(submitted, "Cancelado. Nada foi publicado.");
		return;
	}

	if (decisao === "expirado") {
		await closePreview(
			submitted,
			"Preview expirou. Nada foi publicado — rode o comando de novo.",
		);
		return;
	}

	const botId = submitted.client.user?.id;

	if (!botId) {
		await closePreview(
			submitted,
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

	// Teste não vai ao ar, e a RN-12 audita o que foi ao ar. O registro também
	// seria redundante: a mensagem de teste está no próprio canal da staff.
	if (mode === "producao") {
		await logAnnouncementSafely({
			staffChannel,
			author: submitted.user,
			command: plan.command,
			titulo: plan.titulo,
			targetChannelId: plan.targetChannelId,
			published,
		});
	}

	await closePreview(
		submitted,
		mode === "teste"
			? `Teste publicado aqui mesmo, em <#${plan.targetChannelId}>. Ninguém foi notificado.`
			: `Publicado em <#${plan.targetChannelId}>.`,
	);
}
