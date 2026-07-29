import type { Message } from "discord.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.mock antes de qualquer import do código sob teste — o Vitest faz hoisting.
vi.mock("../services/announce.js", () => ({ captureOwnMessages: vi.fn() }));
vi.mock("../services/modal.js", () => ({ readModalFields: vi.fn(() => ({})) }));

import { buildAvisoEmbed, buildLiveEmbed } from "../embeds/announcement.js";
import { captureOwnMessages } from "../services/announce.js";
import { offSpec } from "./off.js";
import type { CommandContext } from "./types.js";

/**
 * A checagem D-02 do `/off` filtra as mensagens; o dublê aplica o filtro que o
 * código passou, em vez de devolver a lista crua. Sem isso o teste passaria
 * mesmo com o filtro errado — que é exatamente o defeito sob teste (D-22).
 */
function canalCom(...embeds: { toJSON: () => unknown }[]): void {
	const mensagens = embeds.map(
		(embed) => ({ embeds: [embed.toJSON()] }) as unknown as Message,
	);

	vi.mocked(captureOwnMessages).mockImplementation(
		async (_channel, _botId, filter) =>
			mensagens.filter((message) => filter?.(message) ?? true),
	);
}

function contexto(): CommandContext {
	return {
		submitted: {
			editReply: vi.fn(async () => undefined),
			client: { user: { id: "bot-1" } },
			// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de ModalSubmitInteraction
		} as any,
		// biome-ignore lint/suspicious/noExplicitAny: o canal só é repassado ao dublê
		targetChannel: {} as any,
		mode: "producao",
	};
}

const aviso = () =>
	buildAvisoEmbed({ titulo: "t", mensagem: "m" }, new Date(Date.now() + 3600));

beforeEach(() => {
	vi.clearAllMocks();
});

describe("offSpec.buildPlan — checagem de live ativa (D-02)", () => {
	it("publica quando há anúncio de live no canal", async () => {
		canalCom(buildLiveEmbed({ titulo: "Silent Hill 2" }));

		const plan = await offSpec.buildPlan(contexto());

		expect(plan).not.toBeNull();
		expect(plan?.replace).toBe("tudo");
	});

	it("recusa quando o canal está vazio", async () => {
		canalCom();
		const ctx = contexto();

		expect(await offSpec.buildPlan(ctx)).toBeNull();
		expect(ctx.submitted.editReply).toHaveBeenCalledOnce();
	});

	// O defeito que a D-22 corrige: um aviso sozinho ("a live de hoje foi
	// cancelada") faria o bot anunciar o fim de uma live que nunca começou.
	it("recusa quando o canal só tem aviso (D-22)", async () => {
		canalCom(aviso());
		const ctx = contexto();

		expect(await offSpec.buildPlan(ctx)).toBeNull();
		expect(ctx.submitted.editReply).toHaveBeenCalledOnce();
	});

	it("publica quando há live e aviso conviverem no canal", async () => {
		canalCom(aviso(), buildLiveEmbed({ titulo: "Silent Hill 2" }));

		expect(await offSpec.buildPlan(contexto())).not.toBeNull();
	});

	// O modo teste não exige live real no ar (D-19): exigi-la inverteria o
	// propósito de conferir a aparência do embed.
	it("não checa nada no modo teste", async () => {
		canalCom();

		const plan = await offSpec.buildPlan({ ...contexto(), mode: "teste" });

		expect(plan).not.toBeNull();
		expect(captureOwnMessages).not.toHaveBeenCalled();
	});
});
