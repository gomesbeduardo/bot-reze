import { live } from "./live.js";
import { off } from "./off.js";
import { post } from "./post.js";
import type { Command } from "./types.js";

export const commands: readonly Command[] = [live, off, post];

export const commandsByName = new Map<string, Command>(
	commands.map((command) => [command.data.name, command]),
);
