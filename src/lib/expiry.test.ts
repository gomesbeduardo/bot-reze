import { describe, expect, it } from "vitest";
import { formatExpiry, parseExpiry } from "./expiry.js";

describe("formatExpiry", () => {
	it("escreve o timestamp relativo do Discord em segundos", () => {
		expect(formatExpiry(new Date("2026-07-29T20:00:00.000Z"))).toBe(
			"<t:1785355200:R>",
		);
	});

	it("trunca os milissegundos — o formato do Discord é em segundos", () => {
		expect(formatExpiry(new Date(1_785_355_200_999))).toBe("<t:1785355200:R>");
	});
});

describe("parseExpiry", () => {
	it("é o inverso de formatExpiry, ao segundo", () => {
		const instante = new Date("2026-07-29T20:00:00.000Z");

		expect(parseExpiry(formatExpiry(instante))).toEqual(instante);
	});

	it("tolera espaços em volta", () => {
		expect(parseExpiry("  <t:1785355200:R>  ")?.getTime()).toBe(
			1_785_355_200_000,
		);
	});

	// Cada caso destes cai no prazo padrão em `expiryOf` — nunca em aviso imortal.
	it.each([
		["texto livre", "em 6 horas"],
		["outro sufixo de formato", "<t:1785355200:F>"],
		["sem os delimitadores", "t:1785355200:R"],
		["epoch não numérico", "<t:abc:R>"],
		["vazio", ""],
	])("devolve null para %s", (_caso, valor) => {
		expect(parseExpiry(valor)).toBeNull();
	});
});
