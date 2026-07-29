import { describe, expect, it } from "vitest";
import { config } from "../config/index.js";
import {
	buildAvisoEmbed,
	buildLiveEmbed,
	buildOffEmbed,
} from "../embeds/announcement.js";
import { expiredAvisos, expiryOf, isAviso } from "./aviso.js";

const AGORA = new Date("2026-07-29T20:00:00.000Z");

/**
 * Mensagem falsa a partir de um embed **de verdade**, construído pelos builders.
 *
 * É o ponto do teste: se o builder e o classificador discordarem sobre o que
 * marca um aviso, isto quebra. Um embed escrito à mão no teste não pegaria isso.
 */
function fakeMessage(
	embed: { toJSON: () => unknown } | null,
	criadaEm: Date = AGORA,
) {
	return {
		createdTimestamp: criadaEm.getTime(),
		embeds: embed ? [embed.toJSON()] : [],
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de Message
	} as any;
}

function aviso(expiraEm: Date, criadaEm?: Date) {
	return fakeMessage(
		buildAvisoEmbed({ titulo: "t", mensagem: "m" }, expiraEm),
		criadaEm,
	);
}

describe("isAviso", () => {
	it("reconhece o embed produzido pelo builder de aviso", () => {
		expect(isAviso(aviso(AGORA))).toBe(true);
	});

	it("não confunde o anúncio de live com um aviso (D-22)", () => {
		expect(isAviso(fakeMessage(buildLiveEmbed({ titulo: "t" })))).toBe(false);
	});

	it("não confunde o encerramento com um aviso (D-22)", () => {
		expect(isAviso(fakeMessage(buildOffEmbed()))).toBe(false);
	});

	it("é falso para mensagem sem embed nenhum", () => {
		expect(isAviso(fakeMessage(null))).toBe(false);
	});
});

describe("expiryOf", () => {
	it("lê o prazo declarado no campo do embed", () => {
		const prazo = new Date("2026-07-30T02:00:00.000Z");

		expect(expiryOf(aviso(prazo))).toEqual(prazo);
	});

	// A trava contra aviso imortal: sem campo legível, vale publicação + padrão.
	it("cai em publicação + prazo padrão quando o campo não existe", () => {
		const semCampo = fakeMessage(buildLiveEmbed({ titulo: "t" }), AGORA);

		expect(expiryOf(semCampo).getTime()).toBe(
			AGORA.getTime() + config.avisos.defaultTtlMs,
		);
	});

	it("cai no prazo padrão quando o campo está corrompido", () => {
		const message = fakeMessage(null, AGORA);
		message.embeds = [
			{
				author: { name: config.embeds.aviso.title },
				fields: [
					{ name: config.embeds.aviso.expiresLabel, value: "daqui a pouco" },
				],
			},
		];

		expect(expiryOf(message).getTime()).toBe(
			AGORA.getTime() + config.avisos.defaultTtlMs,
		);
	});
});

describe("expiredAvisos", () => {
	it("inclui o aviso cujo prazo já passou", () => {
		const vencido = aviso(new Date(AGORA.getTime() - 1));

		expect(expiredAvisos([vencido], AGORA)).toEqual([vencido]);
	});

	it("inclui o aviso no instante exato do prazo", () => {
		const naFronteira = aviso(AGORA);

		expect(expiredAvisos([naFronteira], AGORA)).toHaveLength(1);
	});

	it("preserva o aviso que ainda vale", () => {
		const valido = aviso(new Date(AGORA.getTime() + 60_000));

		expect(expiredAvisos([valido], AGORA)).toEqual([]);
	});

	// O anúncio de live nunca é expirável: ele sai por /live ou /off, não por prazo.
	it("nunca inclui o que não é aviso, por antigo que seja", () => {
		const liveAntiga = fakeMessage(
			buildLiveEmbed({ titulo: "t" }),
			new Date(AGORA.getTime() - 30 * 24 * 60 * 60 * 1000),
		);

		expect(expiredAvisos([liveAntiga], AGORA)).toEqual([]);
	});
});
