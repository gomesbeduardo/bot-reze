import { describe, expect, it } from "vitest";
import {
	announcementInputSchema,
	avisoInputSchema,
	LIMITS,
	offInputSchema,
	parseDuracao,
} from "./input.js";

describe("announcementInputSchema", () => {
	it("aceita apenas título — mensagem e link são opcionais (RN-03, RN-04)", () => {
		const result = announcementInputSchema.safeParse({
			titulo: "Jogando Silent Hill 2",
		});

		expect(result.success).toBe(true);
	});

	it("rejeita título ausente (RN-02)", () => {
		expect(announcementInputSchema.safeParse({}).success).toBe(false);
	});

	it("rejeita título só com espaços", () => {
		expect(announcementInputSchema.safeParse({ titulo: "   " }).success).toBe(
			false,
		);
	});

	it("apara espaços em volta do título", () => {
		const result = announcementInputSchema.parse({
			titulo: "  Live de hoje  ",
		});

		expect(result.titulo).toBe("Live de hoje");
	});

	it("rejeita título acima do limite do Discord", () => {
		const result = announcementInputSchema.safeParse({
			titulo: "a".repeat(LIMITS.title + 1),
		});

		expect(result.success).toBe(false);
	});

	it("rejeita mensagem acima do limite de description", () => {
		const result = announcementInputSchema.safeParse({
			titulo: "ok",
			mensagem: "a".repeat(LIMITS.description + 1),
		});

		expect(result.success).toBe(false);
	});

	it("rejeita campo extra — .strict() (trava do AGENTS.md)", () => {
		const result = announcementInputSchema.safeParse({
			titulo: "ok",
			inesperado: "x",
		});

		expect(result.success).toBe(false);
	});

	describe("link", () => {
		it.each(["https://twitch.tv/reze", "http://exemplo.com/post?a=1"])(
			"aceita %s",
			(link) => {
				expect(
					announcementInputSchema.safeParse({ titulo: "ok", link }).success,
				).toBe(true);
			},
		);

		// O Discord rejeita o embed INTEIRO se url for inválida — validar antes
		// evita perder a publicação toda por causa de um typo.
		it.each([
			"meu canal",
			"twitch.tv/reze",
			"ftp://exemplo.com",
			"javascript:alert(1)",
		])("rejeita %s", (link) => {
			expect(
				announcementInputSchema.safeParse({ titulo: "ok", link }).success,
			).toBe(false);
		});

		it("explica o problema em linguagem de usuário, sem vazar o ZodError", () => {
			const result = announcementInputSchema.safeParse({
				titulo: "ok",
				link: "meu canal",
			});

			expect(result.success).toBe(false);
			if (result.success) return;

			const mensagens = result.error.issues.map((i) => i.message).join(" ");
			expect(mensagens).toMatch(/URL|http/i);
		});
	});
});

describe("offInputSchema", () => {
	it("aceita ausência de mensagem — o agradecimento é opcional (RN-18)", () => {
		expect(offInputSchema.safeParse({}).success).toBe(true);
	});

	it("aceita o agradecimento informado", () => {
		const result = offInputSchema.safeParse({ mensagem: "valeu, pessoal" });

		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.mensagem).toBe("valeu, pessoal");
	});

	it("rejeita mensagem só de espaços — vira string vazia após o trim", () => {
		expect(offInputSchema.safeParse({ mensagem: "   " }).success).toBe(false);
	});

	it("rejeita mensagem acima do limite do embed", () => {
		const result = offInputSchema.safeParse({
			mensagem: "a".repeat(LIMITS.description + 1),
		});

		expect(result.success).toBe(false);
	});

	// .strict(): campo extra em input de comando é erro de programação.
	it("rejeita campos que o /off não tem", () => {
		expect(
			offInputSchema.safeParse({ mensagem: "ok", titulo: "x" }).success,
		).toBe(false);
	});
});

describe("detalhes", () => {
	it("é opcional", () => {
		expect(announcementInputSchema.safeParse({ titulo: "ok" }).success).toBe(
			true,
		);
	});

	it("aceita texto dentro do limite de campo do embed", () => {
		const result = announcementInputSchema.safeParse({
			titulo: "ok",
			detalhes: "a".repeat(LIMITS.fieldValue),
		});

		expect(result.success).toBe(true);
	});

	// Campo de embed tem limite bem menor que a descrição — passar disso faz o
	// Discord recusar o embed inteiro.
	it("rejeita texto acima do limite de campo, mesmo cabendo na descrição", () => {
		const result = announcementInputSchema.safeParse({
			titulo: "ok",
			detalhes: "a".repeat(LIMITS.fieldValue + 1),
		});

		expect(result.success).toBe(false);
		expect(LIMITS.fieldValue).toBeLessThan(LIMITS.description);
	});
});

const HORA = 60 * 60 * 1000;

describe("parseDuracao", () => {
	it.each([
		["30m", 30 * 60 * 1000],
		["2h", 2 * HORA],
		["1d", 24 * HORA],
		["12H", 12 * HORA],
		["  45m  ", 45 * 60 * 1000],
		["1,5h", 90 * 60 * 1000],
		["1.5h", 90 * 60 * 1000],
	])("converte %s em milissegundos", (texto, esperado) => {
		expect(parseDuracao(texto)).toBe(esperado);
	});

	// Hora é a unidade implícita: é a escala do caso comum ("a live atrasou").
	it("lê número sem unidade como horas", () => {
		expect(parseDuracao("3")).toBe(3 * HORA);
	});

	it.each([
		["unidade desconhecida", "2s"],
		["unidade sem número", "h"],
		["texto livre", "seis horas"],
		["zero", "0h"],
		["negativo", "-2h"],
		["vazio", ""],
	])("devolve null para %s", (_caso, texto) => {
		expect(parseDuracao(texto)).toBeNull();
	});
});

describe("avisoInputSchema", () => {
	const base = { titulo: "Live atrasada", mensagem: "Começa às 21h" };

	it("aceita título e mensagem, com duração opcional", () => {
		expect(avisoInputSchema.safeParse(base).success).toBe(true);
	});

	// A diferença deliberada em relação a /live e /post: um título sozinho não
	// avisa nada.
	it("rejeita aviso sem mensagem", () => {
		expect(avisoInputSchema.safeParse({ titulo: "Aviso" }).success).toBe(false);
	});

	it("rejeita aviso sem título", () => {
		expect(avisoInputSchema.safeParse({ mensagem: "algo" }).success).toBe(
			false,
		);
	});

	it("converte a duração em milissegundos", () => {
		const result = avisoInputSchema.parse({ ...base, duracao: "90m" });

		expect(result.duracao).toBe(90 * 60 * 1000);
	});

	it("omite a duração quando não vem — quem chama aplica o padrão", () => {
		expect(avisoInputSchema.parse(base).duracao).toBeUndefined();
	});

	it("rejeita duração abaixo do mínimo", () => {
		const result = avisoInputSchema.safeParse({ ...base, duracao: "1m" });

		expect(result.success).toBe(false);
	});

	it("rejeita duração acima do máximo", () => {
		const result = avisoInputSchema.safeParse({ ...base, duracao: "30d" });

		expect(result.success).toBe(false);
	});

	it("rejeita duração em formato irreconhecível", () => {
		const result = avisoInputSchema.safeParse({
			...base,
			duracao: "até amanhã",
		});

		expect(result.success).toBe(false);
	});

	// .strict(): campo extra em input de comando é erro de programação.
	it("rejeita campo desconhecido", () => {
		const result = avisoInputSchema.safeParse({
			...base,
			link: "https://x.io",
		});

		expect(result.success).toBe(false);
	});
});
