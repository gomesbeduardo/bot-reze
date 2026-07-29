import { TextInputStyle } from "discord.js";
import { LIMITS } from "../lib/input.js";
import type { ModalField } from "../services/modal.js";

/**
 * Campos compartilhados por `/live` e `/post`.
 *
 * `mensagem` e `detalhes` são `Paragraph` de propósito: é a diferença entre uma
 * caixa de uma linha, que desencoraja escrever, e uma caixa alta com quebra de
 * linha. Era o que tornava a descrição inútil quando ela era opção de slash.
 */
export const tituloField: ModalField = {
	id: "titulo",
	label: "Título",
	style: TextInputStyle.Short,
	required: true,
	maxLength: LIMITS.title,
};

export const mensagemField: ModalField = {
	id: "mensagem",
	label: "Descrição",
	style: TextInputStyle.Paragraph,
	required: false,
	maxLength: LIMITS.modalText,
	placeholder: "Texto principal do anúncio. Pode usar várias linhas.",
};

export const detalhesField: ModalField = {
	id: "detalhes",
	label: "Detalhes (opcional)",
	style: TextInputStyle.Paragraph,
	required: false,
	// Vai para um campo do embed, não para a descrição — limite bem menor.
	maxLength: LIMITS.fieldValue,
	placeholder: "Bloco extra, exibido separado da descrição.",
};

/**
 * Texto do aviso. Igual ao `mensagem` acima, menos o `required: false`.
 *
 * Num aviso o texto é o conteúdo inteiro — "AVISO" como título e nada embaixo
 * não avisa nada. É a única diferença entre os dois campos, e ela é deliberada.
 */
export const avisoMensagemField: ModalField = {
	id: "mensagem",
	label: "Aviso",
	style: TextInputStyle.Paragraph,
	required: true,
	maxLength: LIMITS.modalText,
	placeholder: "O que aconteceu. Pode usar várias linhas.",
};

/**
 * Prazo do aviso. Em branco cai no padrão do config (D-21).
 *
 * `Short` e texto livre porque modal não tem dropdown (D-16) — e é o formato que
 * já se escreve naturalmente ao avisar de um atraso.
 */
export const duracaoField: ModalField = {
	id: "duracao",
	label: "Duração (opcional)",
	style: TextInputStyle.Short,
	required: false,
	maxLength: 16,
	placeholder: "30m, 2h, 1d — em branco usa 6h",
};

export const linkField: ModalField = {
	id: "link",
	label: "Link (opcional)",
	style: TextInputStyle.Short,
	required: false,
	maxLength: 512,
	placeholder: "https://…",
};
