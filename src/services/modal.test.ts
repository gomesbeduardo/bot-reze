import { TextInputStyle } from "discord.js";
import { describe, expect, it } from "vitest";
import { type ModalSpec, readModalFields } from "./modal.js";

const spec: ModalSpec = {
	title: "Anunciar",
	fields: [
		{
			id: "titulo",
			label: "Título",
			style: TextInputStyle.Short,
			required: true,
			maxLength: 256,
		},
		{
			id: "mensagem",
			label: "Descrição",
			style: TextInputStyle.Paragraph,
			required: false,
			maxLength: 4000,
		},
		{
			id: "detalhes",
			label: "Detalhes",
			style: TextInputStyle.Paragraph,
			required: false,
			maxLength: 1024,
		},
	],
};

function fakeSubmitted(valores: Record<string, string>) {
	return {
		fields: {
			getTextInputValue: (id: string) => valores[id] ?? "",
		},
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de ModalSubmitInteraction
	} as any;
}

describe("readModalFields", () => {
	it("lê os campos preenchidos", () => {
		const lido = readModalFields(
			fakeSubmitted({ titulo: "Título", mensagem: "corpo", detalhes: "extra" }),
			spec,
		);

		expect(lido).toEqual({
			titulo: "Título",
			mensagem: "corpo",
			detalhes: "extra",
		});
	});

	// A chave precisa ficar AUSENTE, não valer "": com exactOptionalPropertyTypes
	// não são a mesma coisa, e "" passaria por .optional() virando descrição vazia.
	it("omite a chave do campo opcional deixado em branco", () => {
		const lido = readModalFields(
			fakeSubmitted({ titulo: "Só o título" }),
			spec,
		);

		expect(lido).toEqual({ titulo: "Só o título" });
		expect("mensagem" in lido).toBe(false);
		expect("detalhes" in lido).toBe(false);
	});

	it("trata campo só de espaços como vazio", () => {
		const lido = readModalFields(
			fakeSubmitted({ titulo: "ok", mensagem: "   \n  " }),
			spec,
		);

		expect("mensagem" in lido).toBe(false);
	});

	it("apara espaços em volta do valor preenchido", () => {
		const lido = readModalFields(
			fakeSubmitted({ titulo: "  com espaço  " }),
			spec,
		);

		expect(lido.titulo).toBe("com espaço");
	});
});
