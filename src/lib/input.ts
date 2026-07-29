import { z } from "zod";
import { config } from "../config/index.js";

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

const UNIDADES_MS = {
	m: 60 * 1000,
	h: 60 * 60 * 1000,
	d: 24 * 60 * 60 * 1000,
} as const;

/** `30m`, `2h`, `1,5d`, `3`. Sem unidade, o número é lido como horas. */
const DURACAO = /^(\d+(?:[.,]\d+)?)\s*([mhd])?$/i;

/**
 * Converte o prazo digitado em milissegundos. `null` significa formato
 * irreconhecível — quem chama decide a mensagem de erro.
 *
 * Hora é a unidade implícita porque é a escala do caso comum ("a live atrasou").
 * Aceitar vírgula decimal não é firula: quem escreve em português digita `1,5h`.
 */
export function parseDuracao(texto: string): number | null {
	const match = DURACAO.exec(texto.trim());

	if (!match?.[1]) return null;

	const quantidade = Number(match[1].replace(",", "."));

	if (!Number.isFinite(quantidade) || quantidade <= 0) return null;

	const unidade = (match[2]?.toLowerCase() ?? "h") as keyof typeof UNIDADES_MS;

	return Math.round(quantidade * UNIDADES_MS[unidade]);
}

function formatarMinutos(ms: number): string {
	const minutos = Math.round(ms / 60_000);
	return minutos < 60
		? `${minutos} minutos`
		: `${Math.round(minutos / 60)} horas`;
}

/**
 * Input do `/anuncio` (D-21).
 *
 * `mensagem` é **obrigatória**, ao contrário de `/live` e `/post`: um aviso é o
 * texto: um título sozinho não avisa nada. `duracao` sai daqui já convertida em
 * **milissegundos** — a chave conserva o nome do campo do modal, de onde o valor
 * vem, mas o valor não é mais o texto digitado.
 */
export const avisoInputSchema = z
	.object({
		titulo: z
			.string()
			.trim()
			.min(1, "o título não pode ficar vazio")
			.max(LIMITS.title, `o título passa de ${LIMITS.title} caracteres`),

		mensagem: z
			.string()
			.trim()
			.min(1, "o aviso precisa de um texto")
			.max(
				LIMITS.description,
				`a mensagem passa de ${LIMITS.description} caracteres`,
			),

		duracao: z
			.string()
			.trim()
			.transform((texto, ctx) => {
				const ms = parseDuracao(texto);

				if (ms === null) {
					ctx.addIssue({
						code: "custom",
						message:
							"a duração precisa ser um número com unidade, como 30m, 2h ou 1d",
					});
					return z.NEVER;
				}

				if (ms < config.avisos.minMs) {
					ctx.addIssue({
						code: "custom",
						message: `a duração mínima é de ${formatarMinutos(config.avisos.minMs)}`,
					});
					return z.NEVER;
				}

				if (ms > config.avisos.maxMs) {
					ctx.addIssue({
						code: "custom",
						message: `a duração máxima é de ${Math.round(config.avisos.maxMs / 86_400_000)} dias`,
					});
					return z.NEVER;
				}

				return ms;
			})
			.optional(),
	})
	.strict();

export type AvisoInput = z.infer<typeof avisoInputSchema>;

/** Traduz falha de validação para linguagem de usuário, sem vazar o ZodError. */
export function formatIssues(error: z.ZodError): string {
	return error.issues.map((issue) => `• ${issue.message}`).join("\n");
}
