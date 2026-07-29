import type {
	ChatInputCommandInteraction,
	ModalSubmitInteraction,
	RESTPostAPIChatInputApplicationCommandsJSONBody,
	SlashCommandBuilder,
	SlashCommandOptionsOnlyBuilder,
	TextChannel,
} from "discord.js";

export type CommandInteraction = ChatInputCommandInteraction;

/**
 * `teste` publica no canal da staff, sem notificar e sem apagar nada — serve
 * para conferir a saída antes de gastar um ping de verdade.
 */
export type Mode = "producao" | "teste";

/** O que um `PlanBuilder` recebe depois que o modal é enviado. */
export type CommandContext = {
	submitted: ModalSubmitInteraction;
	/** Já resolvido conforme o modo: canal real em produção, staff em teste. */
	targetChannel: TextChannel;
	mode: Mode;
};

export type Command = {
	data:
		| SlashCommandBuilder
		| SlashCommandOptionsOnlyBuilder
		| Omit<SlashCommandBuilder, "addSubcommand" | "addSubcommandGroup">;
	execute: (interaction: CommandInteraction) => Promise<void>;
};

export type CommandJSON = RESTPostAPIChatInputApplicationCommandsJSONBody;
