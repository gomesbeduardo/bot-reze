/**
 * Verificação de ambiente — somente leitura.
 *
 * Confirma que o token é válido, que o bot está no servidor, que cada canal e
 * cargo configurado existe de fato, e que o bot tem as permissões necessárias em
 * cada canal. Não publica, não deleta e não registra comandos.
 *
 * Uso: pnpm run verify
 */
import {
	ChannelType,
	Client,
	Events,
	GatewayIntentBits,
	PermissionFlagsBits,
	type PermissionsBitField,
} from "discord.js";
import { config } from "./config/index.js";

type Check = { ok: boolean; label: string; detail: string };

const checks: Check[] = [];

function record(ok: boolean, label: string, detail: string): boolean {
	checks.push({ ok, label, detail });
	return ok;
}

/** Permissões exigidas por canal, conforme D-07 e D-08. */
const REQUIRED = {
	announce: [
		{ flag: PermissionFlagsBits.ViewChannel, name: "Ver Canal" },
		{ flag: PermissionFlagsBits.SendMessages, name: "Enviar Mensagens" },
		{ flag: PermissionFlagsBits.EmbedLinks, name: "Incorporar Links" },
		{ flag: PermissionFlagsBits.ReadMessageHistory, name: "Ver Histórico" },
		{
			flag: PermissionFlagsBits.MentionEveryone,
			name: "Mencionar Todos os Cargos",
		},
	],
	staff: [
		{ flag: PermissionFlagsBits.ViewChannel, name: "Ver Canal" },
		{ flag: PermissionFlagsBits.SendMessages, name: "Enviar Mensagens" },
		{ flag: PermissionFlagsBits.EmbedLinks, name: "Incorporar Links" },
		{ flag: PermissionFlagsBits.ReadMessageHistory, name: "Ver Histórico" },
	],
} as const;

function checkPermissions(
	perms: PermissionsBitField | null,
	required: ReadonlyArray<{ flag: bigint; name: string }>,
	label: string,
): void {
	if (!perms) {
		record(
			false,
			label,
			"não foi possível resolver as permissões do bot neste canal",
		);
		return;
	}

	const faltando = required
		.filter((p) => !perms.has(p.flag))
		.map((p) => p.name);

	record(
		faltando.length === 0,
		label,
		faltando.length === 0
			? "todas as permissões presentes"
			: `faltando: ${faltando.join(", ")}`,
	);
}

async function main(): Promise<void> {
	const client = new Client({ intents: [GatewayIntentBits.Guilds] });

	// Aguardar o ready, não só o login: antes disso o cache vem parcial e
	// propriedades como guild.name chegam undefined.
	const ready = new Promise<void>((resolve) =>
		client.once(Events.ClientReady, () => resolve()),
	);

	try {
		await client.login(config.discord.token);
		await ready;
	} catch {
		console.error("\n❌ Token inválido — o login foi recusado pelo Discord.");
		console.error("   Gere outro em Developer Portal → Bot → Reset Token.\n");
		process.exitCode = 1;
		return;
	}

	const me = client.user;
	record(
		Boolean(me),
		"Token",
		me ? `autenticado como ${me.tag}` : "falha ao identificar o bot",
	);

	if (me && config.discord.applicationId !== me.id) {
		record(
			false,
			"Application ID",
			`não corresponde ao bot autenticado (esperado ${me.id}) — confira DISCORD_APPLICATION_ID`,
		);
	} else {
		record(true, "Application ID", "corresponde ao bot autenticado");
	}

	const guild = await client.guilds
		.fetch(config.discord.guildId)
		.catch(() => null);

	if (!guild) {
		record(
			false,
			"Servidor",
			"não encontrado — o bot foi convidado para este servidor?",
		);
		report();
		await client.destroy();
		process.exitCode = 1;
		return;
	}

	record(true, "Servidor", guild.name);

	const canais = [
		{ id: config.channels.staff, nome: "Canal staff", tipo: "staff" as const },
		{
			id: config.channels.lives,
			nome: "Canal lives",
			tipo: "announce" as const,
		},
		{
			id: config.channels.posts,
			nome: "Canal posts",
			tipo: "announce" as const,
		},
	];

	for (const { id, nome, tipo } of canais) {
		const channel = await guild.channels.fetch(id).catch(() => null);

		if (!channel) {
			record(false, nome, "não encontrado neste servidor");
			continue;
		}

		if (channel.type !== ChannelType.GuildText) {
			record(false, nome, `${channel.name} não é um canal de texto`);
			continue;
		}

		record(true, nome, `#${channel.name}`);

		const perms = guild.members.me
			? channel.permissionsFor(guild.members.me)
			: null;
		checkPermissions(
			perms,
			REQUIRED[tipo],
			`  └ permissões em #${channel.name}`,
		);
	}

	const cargos = [
		{ id: config.roles.staff, nome: "Cargo staff", mencionavel: null },
		{ id: config.roles.live, nome: "Cargo @Live", mencionavel: false },
		{ id: config.roles.posts, nome: "Cargo @Posts", mencionavel: false },
	];

	for (const { id, nome, mencionavel } of cargos) {
		const role = await guild.roles.fetch(id).catch(() => null);

		if (!role) {
			record(false, nome, "não encontrado neste servidor");
			continue;
		}

		record(true, nome, `@${role.name} (${role.members.size} membros)`);

		// RN-15: cargo de notificação aberto vira vetor de spam.
		if (mencionavel === false && role.mentionable) {
			record(
				false,
				`  └ @${role.name} mencionável`,
				"qualquer membro pode pingar este cargo — desligue em Cargos → Permitir menção (RN-15)",
			);
		}
	}

	report();
	await client.destroy();
	// process.exitCode, não process.exit(): sob pipe (pnpm, CI) o exit imediato
	// trunca escritas pendentes em stdout e o relatório se perde.
	process.exitCode = checks.every((c) => c.ok) ? 0 : 1;
}

function report(): void {
	console.log("");
	for (const { ok, label, detail } of checks) {
		console.log(`${ok ? "✅" : "❌"} ${label.padEnd(34)} ${detail}`);
	}

	const falhas = checks.filter((c) => !c.ok).length;
	console.log("");
	console.log(
		falhas === 0
			? "✅ Ambiente pronto."
			: `❌ ${falhas} verificação(ões) falharam — corrija antes de subir o bot.`,
	);
	console.log("");
}

main().catch((error) => {
	console.error("Falha inesperada na verificação:", error);
	process.exitCode = 1;
});
