/**
 * Envia o `.env` local para os secrets do Fly, de uma vez.
 *
 * Uso: `pnpm secrets:push [arquivo] [--dry-run] [--stage] [--yes]`
 *
 * Existe porque nenhum valor de configuração vive no repositório (D-20): mudar a
 * despedida do `/off`, trocar um canal ou girar o token são todos "editar o
 * `.env` e mandar para o Fly", e mandar à mão uma chave por vez é um restart por
 * chave e um erro de digitação por chave.
 *
 * **Valida antes de enviar.** É o ponto do script: `loadEnv` é o mesmo schema que
 * roda no boot do bot, então uma chave vazia ou uma URL inválida falha aqui, no
 * seu terminal, em vez de derrubar o processo em produção num laço de restart.
 * Uma variável opcional significa **ausente** — `EMBED_THUMBNAIL_URL=` não é
 * "sem thumbnail", é uma string vazia que o `z.url()` recusa.
 *
 * **Nunca imprime valores**, só nomes de chave: a saída vai para o terminal, o
 * histórico do shell e eventualmente para um print em algum chat.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import dotenv from "dotenv";
import { loadEnv } from "./config/env.js";

const FLY_CONFIG = "fly.toml";

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("-")));
const dryRun = flags.has("--dry-run");
const stage = flags.has("--stage");
const assumeYes = flags.has("--yes") || flags.has("-y");

/** Um caminho alternativo serve para conferir um `.env` antes de promovê-lo. */
const ENV_PATH = args.find((arg) => !arg.startsWith("-")) ?? ".env";

function fail(mensagem: string): never {
	console.error(`\n✖ ${mensagem}\n`);
	process.exit(1);
}

function read(caminho: string): string {
	try {
		return readFileSync(caminho, "utf8");
	} catch {
		return fail(`não consegui ler ${caminho} — rodou na raiz do projeto?`);
	}
}

/** Nome do app vem do `fly.toml`, para não haver uma segunda fonte de verdade. */
function appName(): string {
	const match = /^app\s*=\s*['"]([^'"]+)['"]/m.exec(read(FLY_CONFIG));

	return match?.[1] ?? fail(`não achei o nome do app em ${FLY_CONFIG}`);
}

/**
 * O parse é do `dotenv`, o mesmo que o bot usa para ler o `.env` em
 * desenvolvimento. Escrever um parser aqui garantiria divergência: valor entre
 * aspas, com `#` no meio ou com quebra de linha seria interpretado de um jeito
 * localmente e de outro no envio.
 */
function parseEnvFile(): Record<string, string> {
	const parsed = dotenv.parse(read(ENV_PATH));
	const vazias = Object.keys(parsed).filter((chave) => parsed[chave] === "");

	if (vazias.length > 0) {
		fail(
			`estas chaves estão sem valor no ${ENV_PATH}: ${vazias.join(", ")}\n` +
				"  Chave vazia não é o mesmo que ausente: ela derrubaria o bot no boot.\n" +
				"  Apague a linha (ou comente-a) em vez de deixar o valor em branco.",
		);
	}

	return parsed;
}

async function confirmar(app: string, chaves: string[]): Promise<void> {
	if (assumeYes) return;

	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const efeito = stage
		? "sem reiniciar agora (--stage)"
		: "reiniciando a máquina";
	const resposta = await rl.question(
		`\nEnviar ${chaves.length} chave(s) para ${app}, ${efeito}? [s/N] `,
	);
	rl.close();

	if (!/^s(im)?$/i.test(resposta.trim())) {
		console.log("\nCancelado. Nada foi enviado.\n");
		process.exit(0);
	}
}

async function main(): Promise<void> {
	const app = appName();
	const valores = parseEnvFile();
	const chaves = Object.keys(valores).sort();

	if (chaves.length === 0) fail(`${ENV_PATH} não tem nenhuma chave`);

	// O mesmo schema do boot. Falhar aqui é o objetivo do script — e a mensagem
	// do `loadEnv` já nomeia cada chave problemática, sem imprimir valor nenhum.
	// Um stack trace no lugar dela só esconderia a informação útil.
	try {
		loadEnv(valores);
	} catch (error) {
		fail(error instanceof Error ? error.message : String(error));
	}

	console.log(`\nApp: ${app}`);
	console.log(`Chaves lidas de ${ENV_PATH} (valores nunca são exibidos):\n`);
	for (const chave of chaves) console.log(`  • ${chave}`);
	console.log(`\n✓ ${chaves.length} chave(s) válidas para o schema do bot.`);

	if (dryRun) {
		console.log("\n--dry-run: nada foi enviado ao Fly.\n");
		return;
	}

	await confirmar(app, chaves);

	// `set` com todos os pares numa chamada: um restart só, em vez de um por
	// chave. E os pares vão como argumentos, sem shell no meio — valor com
	// espaço, acento, aspas ou quebra de linha passa intacto.
	const flyArgs = [
		"secrets",
		"set",
		...chaves.map((chave) => `${chave}=${valores[chave]}`),
		"-a",
		app,
		...(stage ? ["--stage"] : []),
	];

	const result = spawnSync("fly", flyArgs, { stdio: "inherit" });

	if (result.error) {
		const motivo =
			(result.error as NodeJS.ErrnoException).code === "ENOENT"
				? "o comando `fly` não está no PATH — instale o flyctl"
				: result.error.message;

		fail(`falha ao executar o flyctl: ${motivo}`);
	}

	if (result.status !== 0) {
		fail(`o flyctl saiu com código ${result.status}. Nada garantido.`);
	}

	console.log(
		stage
			? "\n✓ Secrets gravados. Ficam pendentes até o próximo deploy (--stage).\n"
			: "\n✓ Secrets atualizados. A máquina reiniciou com os novos valores.\n",
	);

	// `set` adiciona e sobrescreve, mas nunca remove: chave que saiu do .env
	// continua no Fly, e o bot continua enxergando o valor antigo.
	console.log(
		"Lembrete: remover uma chave exige `fly secrets unset CHAVE -a " +
			`${app}\`.\n`,
	);
}

await main();
