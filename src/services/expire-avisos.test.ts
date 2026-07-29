import { type Message, TextChannel } from "discord.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.mock antes de qualquer import do código sob teste — o Vitest faz hoisting.
vi.mock("./announce.js", () => ({
	captureOwnMessages: vi.fn(),
	deleteMessages: vi.fn(),
}));
vi.mock("../lib/alert.js", () => ({ sendAlert: vi.fn() }));

import { config } from "../config/index.js";
import { buildAvisoEmbed, buildLiveEmbed } from "../embeds/announcement.js";
import { sendAlert } from "../lib/alert.js";
import { captureOwnMessages, deleteMessages } from "./announce.js";
import { sweepExpiredAvisos, sweepSafely } from "./expire-avisos.js";

const BOT_ID = "999";

function fakeMessage(
	embed: { toJSON: () => unknown },
	criadaEm = new Date(),
): Message {
	return {
		createdTimestamp: criadaEm.getTime(),
		embeds: [embed.toJSON()],
	} as unknown as Message;
}

function fakeTextChannel(): TextChannel {
	return Object.create(TextChannel.prototype) as TextChannel;
}

/** Client cujo `channels.fetch` registra o id pedido. */
function fakeClient(channel: unknown = fakeTextChannel()) {
	const fetch = vi.fn(async () => channel);
	// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de Client
	return { client: { channels: { fetch } } as any, fetch };
}

/** Aplica o filtro recebido, como o `captureOwnMessages` de verdade faria. */
function canalCom(...mensagens: Message[]): void {
	vi.mocked(captureOwnMessages).mockImplementation(
		async (_channel, _botId, filter) =>
			mensagens.filter((message) => filter?.(message) ?? true),
	);
}

const vencido = (embed: { toJSON: () => unknown }) => fakeMessage(embed);

beforeEach(() => {
	vi.clearAllMocks();
	canalCom();
});

describe("sweepExpiredAvisos", () => {
	// A garantia mais importante: o canal da staff nunca é varrido, porque é onde
	// mora o log de auditoria (RN-12) e o aviso de /test-anuncio (RN-19).
	it("varre apenas o canal de lives", async () => {
		const { client, fetch } = fakeClient();

		await sweepExpiredAvisos(client, BOT_ID);

		expect(fetch).toHaveBeenCalledWith(config.channels.lives);
		expect(fetch).not.toHaveBeenCalledWith(config.channels.staff);
	});

	it("apaga o aviso vencido", async () => {
		const aviso = vencido(
			buildAvisoEmbed({ titulo: "t", mensagem: "m" }, new Date(Date.now() - 1)),
		);
		canalCom(aviso);
		const { client } = fakeClient();

		await sweepExpiredAvisos(client, BOT_ID);

		expect(vi.mocked(deleteMessages).mock.calls[0]?.[0]).toEqual([aviso]);
	});

	it("preserva o aviso que ainda vale", async () => {
		canalCom(
			fakeMessage(
				buildAvisoEmbed(
					{ titulo: "t", mensagem: "m" },
					new Date(Date.now() + 60_000),
				),
			),
		);
		const { client } = fakeClient();

		await sweepExpiredAvisos(client, BOT_ID);

		expect(deleteMessages).not.toHaveBeenCalled();
	});

	// O anúncio de live sai por /live ou /off, nunca por prazo (D-22).
	it("nunca toca no anúncio de live, por antigo que seja", async () => {
		canalCom(
			fakeMessage(
				buildLiveEmbed({ titulo: "Silent Hill 2" }),
				new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
			),
		);
		const { client } = fakeClient();

		await sweepExpiredAvisos(client, BOT_ID);

		expect(deleteMessages).not.toHaveBeenCalled();
	});

	it("lança quando o canal de lives não é um canal de texto", async () => {
		const { client } = fakeClient(null);

		await expect(sweepExpiredAvisos(client, BOT_ID)).rejects.toThrow();
	});
});

describe("sweepSafely", () => {
	// Erro que escapasse daqui derrubaria a expiração até o próximo deploy.
	it("engole o erro e alerta", async () => {
		const { client } = fakeClient(null);

		await expect(sweepSafely(client, BOT_ID)).resolves.toBeUndefined();
		expect(sendAlert).toHaveBeenCalledOnce();
	});

	it("não alerta quando a varredura corre bem", async () => {
		const { client } = fakeClient();

		await sweepSafely(client, BOT_ID);

		expect(sendAlert).not.toHaveBeenCalled();
	});
});
