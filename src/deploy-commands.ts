/**
 * Registro dos slash commands na guild.
 *
 * Roda por script manual (`pnpm run deploy-commands`), NUNCA no boot: registrar
 * a cada start desperdiça rate limit e faz o startup depender de uma escrita.
 *
 * Guild-scoped propaga na hora; global leva ~1h de cache.
 */
import { REST, Routes } from "discord.js";
import { commands } from "./commands/index.js";
import { config } from "./config/index.js";

async function main(): Promise<void> {
	const rest = new REST().setToken(config.discord.token);
	const body = commands.map((command) => command.data.toJSON());

	console.log(
		`Registrando ${body.length} comandos na guild ${config.discord.guildId}…`,
	);

	await rest.put(
		Routes.applicationGuildCommands(
			config.discord.applicationId,
			config.discord.guildId,
		),
		{ body },
	);

	for (const command of commands) {
		console.log(`  ✅ /${command.data.name}`);
	}

	console.log("\nPronto. Os comandos já aparecem no servidor.");
}

main().catch((error) => {
	console.error("Falha ao registrar comandos:", error);
	process.exitCode = 1;
});
