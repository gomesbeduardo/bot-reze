import { z } from "zod";

/** Limites da API do Discord para embeds. Exceder faz a publicação inteira falhar. */
export const LIMITS = {
	title: 256,
	description: 4096,
	/** Valor de campo do embed — bem menor que a descrição, e fácil de esbarrar. */
	fieldValue: 1024,
	/**
	 * Teto de um input de modal. Menor que `description`: pedir mais faz o
	 * Discord recusar o modal inteiro, não truncar o campo.
	 */
	modalText: 4000,
} as const;

/**
 * Input dos comandos de anúncio (RN-02, RN-03, RN-04).
 *
 * `.strict()` aqui é a trava do AGENTS.md: campo extra em input de comando é
 * sinal de erro de programação, não algo a ignorar silenciosamente.
 */
export const announcementInputSchema = z
	.object({
		titulo: z
			.string()
			.trim()
			.min(1, "o título não pode ficar vazio")
			.max(LIMITS.title, `o título passa de ${LIMITS.title} caracteres`),

		mensagem: z
			.string()
			.trim()
			.max(
				LIMITS.description,
				`a mensagem passa de ${LIMITS.description} caracteres`,
			)
			.optional(),

		/**
		 * Segundo bloco de texto, exibido como campo separado abaixo da descrição.
		 *
		 * Existe para o anúncio ter dois níveis de leitura — chamada curta e
		 * detalhe — sem obrigar a escrever os dois. Cabe em `fieldValue`, não em
		 * `description`: é campo de embed, com limite quatro vezes menor.
		 */
		detalhes: z
			.string()
			.trim()
			.max(
				LIMITS.fieldValue,
				`os detalhes passam de ${LIMITS.fieldValue} caracteres`,
			)
			.optional(),

		/**
		 * O Discord rejeita o embed INTEIRO se `url` não for uma URL válida — um
		 * link digitado errado derruba a publicação toda, não só o campo. Por isso
		 * a validação acontece antes de qualquer chamada de API.
		 */
		link: z
			.string()
			.trim()
			.pipe(z.url("o link precisa ser uma URL válida"))
			.refine(
				(value) => /^https?:\/\//i.test(value),
				"o link precisa começar com http:// ou https://",
			)
			.optional(),
	})
	.strict();

export type AnnouncementInput = z.infer<typeof announcementInputSchema>;

/**
 * Input do `/off` (RN-18).
 *
 * Sem título e sem link: o encerramento tem título fixo e o único campo livre é
 * o agradecimento, que cai no padrão do config quando não vem.
 */
export const offInputSchema = z
	.object({
		mensagem: z
			.string()
			.trim()
			.min(1, "a mensagem não pode ficar vazia")
			.max(
				LIMITS.description,
				`a mensagem passa de ${LIMITS.description} caracteres`,
			)
			.optional(),
	})
	.strict();

export type OffInput = z.infer<typeof offInputSchema>;

/** Traduz falha de validação para linguagem de usuário, sem vazar o ZodError. */
export function formatIssues(error: z.ZodError): string {
	return error.issues.map((issue) => `• ${issue.message}`).join("\n");
}
