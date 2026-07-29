import { anuncioSpec } from "./anuncio.js";
import { buildCommand } from "./build-command.js";
import { liveSpec } from "./live.js";
import { offSpec } from "./off.js";
import { postSpec } from "./post.js";
import type { Command } from "./types.js";

const specs = [liveSpec, offSpec, postSpec, anuncioSpec];

/**
 * Cada comando existe em duas versões geradas da mesma especificação: a real e
 * a de teste (`/test-…`), que publica no canal da staff sem notificar ninguém.
 */
export const commands: readonly Command[] = specs.flatMap((spec) => [
	buildCommand(spec, "producao"),
	buildCommand(spec, "teste"),
]);

export const commandsByName = new Map<string, Command>(
	commands.map((command) => [command.data.name, command]),
);
