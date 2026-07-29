import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import {
	type CommandSpec,
	runAnnouncementCommand,
} from "./run-announcement.js";
import type { Command, Mode } from "./types.js";

/**
 * Monta o slash command a partir da especificação, em produção ou em teste.
 *
 * Os dois modos compartilham *tudo*: mesmo modal, mesmo builder de embed, mesmo
 * preview. É o que faz o teste valer alguma coisa — um `/test-live` que
 * percorresse outro caminho não provaria nada sobre o `/live`.
 *
 * Nenhuma opção de slash é declarada: os campos vivem no modal, aberto quando o
 * comando roda.
 */
export function buildCommand(spec: CommandSpec, mode: Mode): Command {
	const name = mode === "teste" ? `test-${spec.name}` : spec.name;

	const description =
		mode === "teste"
			? `[Teste] ${spec.description} — publica aqui, sem notificar`
			: spec.description;

	return {
		data: new SlashCommandBuilder()
			.setName(name)
			.setDescription(description)
			// Camada de UX da autorização; a trava real está em authorize() (D-06).
			.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
			.setDMPermission(false),

		execute: (interaction) => runAnnouncementCommand(interaction, spec, mode),
	};
}
