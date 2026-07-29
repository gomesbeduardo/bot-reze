import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

/** Ambiente mínimo válido. Cada teste altera só o que está sob exame. */
function baseEnv(): NodeJS.ProcessEnv {
	return {
		DISCORD_TOKEN: "token",
		DISCORD_APPLICATION_ID: "100000000000000001",
		DISCORD_GUILD_ID: "100000000000000002",
		CHANNEL_STAFF_ID: "200000000000000001",
		CHANNEL_LIVES_ID: "200000000000000002",
		CHANNEL_POSTS_ID: "200000000000000003",
		ROLE_STAFF_ID: "300000000000000001",
		ROLE_LIVE_ID: "300000000000000002",
		ROLE_POSTS_ID: "300000000000000003",
		STREAMER_NAME: "Nome",
	};
}

describe("OFF_DEFAULT_MESSAGE", () => {
	it("é opcional — sem ela o config cai no texto neutro", () => {
		expect(loadEnv(baseEnv()).OFF_DEFAULT_MESSAGE).toBeUndefined();
	});

	it("é lida quando informada", () => {
		const env = loadEnv({
			...baseEnv(),
			OFF_DEFAULT_MESSAGE: "até a próxima",
		});

		expect(env.OFF_DEFAULT_MESSAGE).toBe("até a próxima");
	});

	// `docker run --env-file` não apara espaços, ao contrário do dotenv: sem o
	// trim, um valor só de espaços viraria descrição em branco no embed.
	it("recusa valor só de espaços em vez de virar descrição vazia", () => {
		expect(() =>
			loadEnv({ ...baseEnv(), OFF_DEFAULT_MESSAGE: "   " }),
		).toThrowError();
	});
});

describe("EMBED_THUMBNAIL_URL", () => {
	it("é opcional", () => {
		expect(loadEnv(baseEnv()).EMBED_THUMBNAIL_URL).toBeUndefined();
	});

	// URL inválida faz o Discord recusar o embed inteiro — falhar no boot é
	// preferível a descobrir isso no primeiro /live.
	it("recusa valor que não é URL", () => {
		expect(() =>
			loadEnv({ ...baseEnv(), EMBED_THUMBNAIL_URL: "foto.png" }),
		).toThrowError();
	});
});

describe("loadEnv", () => {
	it("nunca inclui o valor recebido na mensagem de erro", () => {
		const segredo = "token-secreto-que-nao-pode-vazar";

		expect(() =>
			loadEnv({ ...baseEnv(), DISCORD_GUILD_ID: segredo }),
		).toThrowError(expect.not.stringContaining(segredo));
	});
});
