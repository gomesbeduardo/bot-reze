import { describe, expect, it } from "vitest";
import { config } from "../config/index.js";
import {
	buildLiveEmbed,
	buildOffEmbed,
	buildPostEmbed,
} from "./announcement.js";

describe("buildLiveEmbed", () => {
	it("usa a cor e o rótulo de live (§9 do PRD)", () => {
		const { data } = buildLiveEmbed({ titulo: "Silent Hill 2" });

		expect(data.color).toBe(config.colors.live);
		expect(data.author?.name).toBe(config.embeds.live.title);
		expect(data.title).toBe("Silent Hill 2");
		expect(data.timestamp).toBeDefined();
	});

	it("omite descrição quando não há mensagem", () => {
		const { data } = buildLiveEmbed({ titulo: "ok" });

		expect(data.description).toBeUndefined();
	});

	it("exibe a thumbnail configurada — só o /live a tem", () => {
		const { data } = buildLiveEmbed({ titulo: "ok" });

		expect(data.thumbnail?.url).toBe(config.embeds.live.thumbnailUrl);
	});

	it("omite o campo de link quando não há link", () => {
		const { data } = buildLiveEmbed({ titulo: "ok" });

		expect(data.url).toBeUndefined();
		expect(data.fields ?? []).toHaveLength(0);
	});

	it("inclui mensagem e link quando informados", () => {
		const { data } = buildLiveEmbed({
			titulo: "ok",
			mensagem: "venham",
			link: "https://twitch.tv/reze",
		});

		expect(data.description).toBe("venham");
		expect(data.url).toBe("https://twitch.tv/reze");
		expect(data.fields?.[0]?.value).toBe("https://twitch.tv/reze");
	});

	// D-13: o preview mostra este mesmo objeto. Se o builder não for determinístico
	// para o mesmo input, preview e publicação podem divergir.
	it("é determinístico para o mesmo input, exceto o timestamp", () => {
		const input = { titulo: "ok", mensagem: "oi", link: "https://x.com" };
		const a = buildLiveEmbed(input).data;
		const b = buildLiveEmbed(input).data;

		expect({ ...a, timestamp: null }).toEqual({ ...b, timestamp: null });
	});
});

describe("buildOffEmbed", () => {
	it("usa cor cinza e cai na mensagem padrão sem input", () => {
		const { data } = buildOffEmbed();

		expect(data.color).toBe(config.colors.off);
		expect(data.title).toBe(config.embeds.off.title);
		expect(data.description).toBe(config.embeds.off.description);
	});

	it("cai na mensagem padrão quando o agradecimento não é informado", () => {
		const { data } = buildOffEmbed({});

		expect(data.description).toBe(config.embeds.off.description);
	});

	it("usa o agradecimento informado no lugar do padrão", () => {
		const { data } = buildOffEmbed({ mensagem: "valeu demais, galera" });

		expect(data.description).toBe("valeu demais, galera");
		expect(data.title).toBe(config.embeds.off.title);
	});
});

describe("buildPostEmbed", () => {
	it("usa a cor e o rótulo de post", () => {
		const { data } = buildPostEmbed({ titulo: "Novo vídeo" });

		expect(data.color).toBe(config.colors.post);
		expect(data.author?.name).toBe(config.embeds.post.title);
		expect(data.title).toBe("Novo vídeo");
	});

	it("não leva a thumbnail do /live", () => {
		const { data } = buildPostEmbed({ titulo: "ok" });

		expect(data.thumbnail).toBeUndefined();
	});
});

// Segundo bloco de texto: campo próprio, para o embed ter dois níveis de
// leitura sem que os dois textos virem um parágrafo só.
describe("detalhes", () => {
	it.each([
		["live", buildLiveEmbed],
		["post", buildPostEmbed],
	])("vira campo rotulado no embed de %s", (_nome, builder) => {
		const { data } = builder({ titulo: "ok", detalhes: "começa às 20h" });

		const campo = data.fields?.find(
			(f) => f.name === config.embeds.detailsLabel,
		);
		expect(campo?.value).toBe("começa às 20h");
	});

	it("fica separado da descrição, e não emendado nela", () => {
		const { data } = buildLiveEmbed({
			titulo: "ok",
			mensagem: "chamada",
			detalhes: "detalhe",
		});

		expect(data.description).toBe("chamada");
		expect(data.description).not.toContain("detalhe");
	});

	it("não cria campo quando não é informado", () => {
		const { data } = buildLiveEmbed({ titulo: "ok", mensagem: "só isso" });

		expect(
			data.fields?.some((f) => f.name === config.embeds.detailsLabel),
		).toBeFalsy();
	});
});
