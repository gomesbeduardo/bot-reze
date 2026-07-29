import { EmbedBuilder, RESTJSONErrorCodes } from "discord.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../config/index.js";
import { deleteMessages, publishAnnouncement } from "./announce.js";

const BOT_ID = "999";

type FakeMessage = {
	id: string;
	author: { id: string };
	embeds: { author?: { name: string } }[];
	delete: ReturnType<typeof vi.fn>;
};

function fakeMessage(id: string, authorId: string): FakeMessage {
	return {
		id,
		author: { id: authorId },
		embeds: [],
		delete: vi.fn().mockResolvedValue(undefined),
	};
}

/** Mensagem que `isAviso` reconhece: o discriminador é o author do embed (D-21). */
function fakeAviso(id: string): FakeMessage {
	const message = fakeMessage(id, BOT_ID);
	message.embeds = [{ author: { name: config.embeds.aviso.title } }];
	return message;
}

/** Canal falso que registra a ordem das operações — é o que os testes de D-14 verificam. */
function fakeChannel(existentes: FakeMessage[], ordem: string[]) {
	return {
		messages: {
			fetch: vi.fn(async () => {
				ordem.push("fetch");
				return new Map(existentes.map((m) => [m.id, m]));
			}),
		},
		send: vi.fn(async () => {
			ordem.push("send");
			return fakeMessage("nova", BOT_ID);
		}),
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de TextChannel
	} as any;
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe("publishAnnouncement", () => {
	it("menciona o cargo no content, nunca no embed (RN-09)", async () => {
		const ordem: string[] = [];
		const channel = fakeChannel([], ordem);

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder().setTitle("t"),
			roleId: "42",
			replace: "nada",
			botId: BOT_ID,
		});

		const payload = channel.send.mock.calls[0][0];
		expect(payload.content).toBe("<@&42>");
		expect(JSON.stringify(payload.embeds)).not.toContain("<@&42>");
	});

	it("restringe allowedMentions ao cargo pretendido", async () => {
		const channel = fakeChannel([], []);

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder(),
			roleId: "42",
			replace: "nada",
			botId: BOT_ID,
		});

		expect(channel.send.mock.calls[0][0].allowedMentions).toEqual({
			roles: ["42"],
		});
	});

	it("publica sem menção alguma quando roleId é null (/off)", async () => {
		const channel = fakeChannel([], []);

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder().setTitle("Live Encerrada"),
			roleId: null,
			replace: "tudo",
			botId: BOT_ID,
		});

		const payload = channel.send.mock.calls[0][0];
		expect(payload.content).toBeUndefined();
		// Sem cargo, allowedMentions continua explícito — bloqueando tudo.
		expect(payload.allowedMentions).toEqual({ parse: [] });
	});

	// D-14: deletar antes de publicar arriscaria canal vazio se o send falhasse.
	it("publica ANTES de deletar as anteriores", async () => {
		const ordem: string[] = [];
		const antiga = fakeMessage("antiga", BOT_ID);
		const channel = fakeChannel([antiga], ordem);
		antiga.delete.mockImplementation(async () => {
			ordem.push("delete");
		});

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder(),
			roleId: "42",
			replace: "tudo",
			botId: BOT_ID,
		});

		expect(ordem).toEqual(["fetch", "send", "delete"]);
	});

	it('não deleta nada quando o escopo é "nada" (RN-07)', async () => {
		const antiga = fakeMessage("antiga", BOT_ID);
		const channel = fakeChannel([antiga], []);

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder(),
			roleId: "42",
			replace: "nada",
			botId: BOT_ID,
		});

		expect(channel.messages.fetch).not.toHaveBeenCalled();
		expect(antiga.delete).not.toHaveBeenCalled();
	});

	it("ignora mensagens de outros autores na varredura (D-01)", async () => {
		const minha = fakeMessage("minha", BOT_ID);
		const alheia = fakeMessage("alheia", "outro-usuario");
		const channel = fakeChannel([minha, alheia], []);

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder(),
			roleId: "42",
			replace: "tudo",
			botId: BOT_ID,
		});

		expect(minha.delete).toHaveBeenCalledOnce();
		expect(alheia.delete).not.toHaveBeenCalled();
	});

	// D-22: o anúncio de live/off é soberano no canal. Um aviso nunca o remove.
	it('escopo "avisos" apaga só os avisos, nunca o anúncio de live', async () => {
		const anuncioDeLive = fakeMessage("live", BOT_ID);
		const aviso = fakeAviso("aviso");
		const channel = fakeChannel([anuncioDeLive, aviso], []);

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder(),
			roleId: "42",
			replace: "avisos",
			botId: BOT_ID,
		});

		expect(aviso.delete).toHaveBeenCalledOnce();
		expect(anuncioDeLive.delete).not.toHaveBeenCalled();
	});

	it('escopo "tudo" leva os avisos junto do anúncio anterior (D-22)', async () => {
		const anuncioDeLive = fakeMessage("live", BOT_ID);
		const aviso = fakeAviso("aviso");
		const channel = fakeChannel([anuncioDeLive, aviso], []);

		await publishAnnouncement({
			channel,
			embed: new EmbedBuilder(),
			roleId: "42",
			replace: "tudo",
			botId: BOT_ID,
		});

		expect(aviso.delete).toHaveBeenCalledOnce();
		expect(anuncioDeLive.delete).toHaveBeenCalledOnce();
	});
});

describe("deleteMessages", () => {
	it("tolera mensagem já deletada (10008 não é erro)", async () => {
		const sumiu = fakeMessage("sumiu", BOT_ID);
		sumiu.delete.mockRejectedValue({ code: RESTJSONErrorCodes.UnknownMessage });

		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de Message
		await expect(deleteMessages([sumiu as any])).resolves.toBeUndefined();
	});

	it("propaga erros que não sejam 10008", async () => {
		const semPermissao = fakeMessage("x", BOT_ID);
		semPermissao.delete.mockRejectedValue({
			code: RESTJSONErrorCodes.MissingPermissions,
		});

		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de Message
		await expect(deleteMessages([semPermissao as any])).rejects.toBeDefined();
	});

	it("continua deletando as demais após uma já inexistente", async () => {
		const sumiu = fakeMessage("a", BOT_ID);
		sumiu.delete.mockRejectedValue({ code: RESTJSONErrorCodes.UnknownMessage });
		const viva = fakeMessage("b", BOT_ID);

		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de Message
		await deleteMessages([sumiu, viva] as any);

		expect(viva.delete).toHaveBeenCalledOnce();
	});
});
