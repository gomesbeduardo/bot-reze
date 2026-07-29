import "dotenv/config";
import { z } from "zod";

/**
 * Snowflake do Discord: inteiro de 17 a 20 dígitos.
 *
 * O `.trim()` é deliberado. `docker run --env-file` não apara espaços em volta
 * do valor, ao contrário do dotenv — sem isso, um `.env` escrito como
 * `CHAVE= 123` funciona em desenvolvimento e quebra apenas em produção.
 */
const snowflake = z
	.string()
	.trim()
	.regex(/^\d{17,20}$/, "precisa ser um ID do Discord (17 a 20 dígitos)");

const url = z.string().trim().pipe(z.url("precisa ser uma URL válida"));

const envSchema = z.object({
	DISCORD_TOKEN: z.string().trim().min(1, "obrigatório"),
	DISCORD_APPLICATION_ID: snowflake,
	DISCORD_GUILD_ID: snowflake,

	CHANNEL_STAFF_ID: snowflake,
	CHANNEL_LIVES_ID: snowflake,
	CHANNEL_POSTS_ID: snowflake,

	ROLE_STAFF_ID: snowflake,
	ROLE_LIVE_ID: snowflake,
	ROLE_POSTS_ID: snowflake,

	/**
	 * Thumbnail fixa do embed de `/live`. Opcional: sem ela, o embed sai só com
	 * texto. Vive no ambiente, e não no código, porque é conteúdo de quem usa o
	 * bot — trocar de dono não deve exigir commit.
	 */
	EMBED_THUMBNAIL_URL: url.optional(),

	/**
	 * Texto de despedida do `/off` quando ninguém escreve um agradecimento.
	 *
	 * Vive no ambiente para não ficar versionado: é a voz de quem usa o bot, não
	 * do bot. Opcional — sem ela, o embed cai num texto neutro, e o encerramento
	 * nunca sai sem despedida (RN-18).
	 */
	OFF_DEFAULT_MESSAGE: z.string().trim().min(1).optional(),

	HEALTHCHECK_URL: url.optional(),
	ALERT_WEBHOOK_URL: url.optional(),

	STREAMER_NAME: z.string().trim().min(1, "obrigatório"),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Valida o ambiente. Falhar aqui derruba o processo com mensagem explícita —
 * preferível a subir e quebrar no primeiro comando.
 *
 * O schema NÃO é `.strict()`: `process.env` carrega dezenas de chaves do
 * sistema. A trava de `.strict()` do AGENTS.md vale para input de comando, onde
 * um campo extra é sinal de erro; aqui seria só ruído.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
	const result = envSchema.safeParse(source);

	if (!result.success) {
		const problemas = result.error.issues
			.map((issue) => `  • ${issue.path.join(".")}: ${issue.message}`)
			.join("\n");

		// Nunca imprimir o valor recebido: a mensagem vai para o log e o valor pode ser segredo.
		throw new Error(
			`Configuração de ambiente inválida:\n${problemas}\n\nVer .env.example.`,
		);
	}

	return result.data;
}
