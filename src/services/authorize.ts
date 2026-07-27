import {
	type ChatInputCommandInteraction,
	type GuildMember,
	TextChannel,
} from "discord.js";
import { config } from "../config/index.js";

export type Denial = { allowed: false; reason: string };
export type Grant = { allowed: true; staffChannel: TextChannel };

/**
 * Mensagem única de recusa.
 *
 * Genérica de propósito: não revela qual canal é o correto, qual cargo faltou,
 * nem se o recurso existe. Quem tem acesso já sabe; quem não tem não aprende
 * nada com o erro.
 */
const RECUSA = "Você não pode usar este comando aqui.";

/**
 * Autorização em duas camadas (D-06).
 *
 * `default_member_permissions`, aplicado no registro do comando, é UX — esconde
 * o comando de quem não pode usá-lo, mas o admin do servidor pode sobrescrevê-lo
 * pela UI de Integrações. Esta checagem é a que faz cumprir a RN-01.
 *
 * Valida também o canal de origem (RN-10): comandos só operam no canal da staff.
 */
export function authorize(
	interaction: ChatInputCommandInteraction,
): Grant | Denial {
	if (interaction.channelId !== config.channels.staff) {
		return { allowed: false, reason: RECUSA };
	}

	const member = interaction.member as GuildMember | null;

	if (!member?.roles?.cache?.has(config.roles.staff)) {
		return { allowed: false, reason: RECUSA };
	}

	// O canal da staff também é onde o preview e o log vivem.
	const staffChannel = interaction.channel;

	if (!(staffChannel instanceof TextChannel)) {
		return { allowed: false, reason: RECUSA };
	}

	return { allowed: true, staffChannel };
}
