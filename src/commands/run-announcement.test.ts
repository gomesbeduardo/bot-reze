import { EmbedBuilder, MessageFlags, TextChannel } from "discord.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.mock antes de qualquer import do código sob teste — o Vitest faz hoisting.
vi.mock("../services/authorize.js", () => ({ authorize: vi.fn() }));
vi.mock("../services/announce.js", () => ({ publishAnnouncement: vi.fn() }));
vi.mock("../services/confirm.js", () => ({
	requestConfirmation: vi.fn(),
	closePreview: vi.fn(),
}));
vi.mock("../services/audit.js", () => ({ logAnnouncementSafely: vi.fn() }));
vi.mock("../services/modal.js", () => ({
	showAndAwaitModal: vi.fn(),
	readModalFields: vi.fn(() => ({})),
}));

import { publishAnnouncement } from "../services/announce.js";
import { logAnnouncementSafely } from "../services/audit.js";
import { authorize } from "../services/authorize.js";
import { closePreview, requestConfirmation } from "../services/confirm.js";
import { showAndAwaitModal } from "../services/modal.js";
import {
	type AnnouncementPlan,
	type CommandSpec,
	runAnnouncementCommand,
} from "./run-announcement.js";

const TARGET = "200000000000000002";
const STAFF = "100000000000000001";
const ROLE = "300000000000000002";

/** Ordem global das chamadas — é assim que verificamos "defer antes de I/O". */
let ordem: string[] = [];

function fakeTextChannel(id: string): TextChannel {
	const channel = Object.create(TextChannel.prototype) as TextChannel;
	Object.defineProperty(channel, "id", { value: id, configurable: true });
	return channel;
}

const staffChannel = fakeTextChannel(STAFF);

function fakeCommandInteraction() {
	return {
		id: "interaction-1",
		user: { id: "user-1" },
		reply: vi.fn(async () => {
			ordem.push("reply");
		}),
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de ChatInputCommandInteraction
	} as any;
}

function fakeSubmitted() {
	return {
		id: "submit-1",
		user: { id: "user-1" },
		deferReply: vi.fn(async () => {
			ordem.push("deferReply");
		}),
		editReply: vi.fn(async () => {
			ordem.push("editReply");
		}),
		client: {
			user: { id: "bot-1" },
			channels: {
				fetch: vi.fn(async (id: string) => {
					ordem.push("fetchChannel");
					return fakeTextChannel(id);
				}),
			},
		},
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de ModalSubmitInteraction
	} as any;
}

function planoValido(): AnnouncementPlan {
	return {
		command: "live",
		titulo: "Título de teste",
		embed: new EmbedBuilder().setTitle("Título de teste"),
		targetChannelId: TARGET,
		roleId: ROLE,
		replacePrevious: true,
	};
}

function fakeSpec(
	buildPlan: CommandSpec["buildPlan"] = async () => planoValido(),
): CommandSpec {
	return {
		name: "live",
		description: "desc",
		modal: { title: "Anunciar", fields: [] },
		targetChannelId: TARGET,
		buildPlan,
	};
}

function permitir() {
	vi.mocked(authorize).mockReturnValue({ allowed: true, staffChannel });
}

beforeEach(() => {
	vi.clearAllMocks();
	ordem = [];
	vi.mocked(showAndAwaitModal).mockResolvedValue(fakeSubmitted());
	vi.mocked(publishAnnouncement).mockResolvedValue({
		url: "https://discord.com/x",
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de Message
	} as any);
});

describe("runAnnouncementCommand", () => {
	it("autoriza ANTES de abrir o modal — showModal precisa ser a 1ª resposta", async () => {
		const interaction = fakeCommandInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: false,
			reason: "nao pode",
		});

		await runAnnouncementCommand(interaction, fakeSpec(), "producao");

		expect(showAndAwaitModal).not.toHaveBeenCalled();
		expect(interaction.reply).toHaveBeenCalledWith({
			content: "nao pode",
			flags: MessageFlags.Ephemeral,
		});
		expect(publishAnnouncement).not.toHaveBeenCalled();
	});

	it("defere a interação do modal antes de qualquer I/O", async () => {
		permitir();
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(),
			"producao",
		);

		expect(ordem[0]).toBe("deferReply");
	});

	it("não publica nada quando o modal expira sem envio", async () => {
		permitir();
		vi.mocked(showAndAwaitModal).mockResolvedValue(null);

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(),
			"producao",
		);

		expect(requestConfirmation).not.toHaveBeenCalled();
		expect(publishAnnouncement).not.toHaveBeenCalled();
	});

	it("não publica quando o plano é abortado pelo comando", async () => {
		permitir();

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(async () => null),
			"producao",
		);

		expect(requestConfirmation).not.toHaveBeenCalled();
		expect(publishAnnouncement).not.toHaveBeenCalled();
	});

	it("cancelar não publica nem registra (RN-16)", async () => {
		permitir();
		vi.mocked(requestConfirmation).mockResolvedValue("cancelado");

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(),
			"producao",
		);

		expect(publishAnnouncement).not.toHaveBeenCalled();
		expect(logAnnouncementSafely).not.toHaveBeenCalled();
		expect(closePreview).toHaveBeenCalledOnce();
	});

	it("expirar não publica nem registra, e fecha o preview", async () => {
		permitir();
		vi.mocked(requestConfirmation).mockResolvedValue("expirado");

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(),
			"producao",
		);

		expect(publishAnnouncement).not.toHaveBeenCalled();
		expect(logAnnouncementSafely).not.toHaveBeenCalled();
		// Botão órfão é pior que botão ausente — o preview sempre é fechado.
		expect(closePreview).toHaveBeenCalledOnce();
	});

	it("publica o MESMO embed exibido no preview (D-13)", async () => {
		permitir();
		const plano = planoValido();
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(async () => plano),
			"producao",
		);

		expect(vi.mocked(requestConfirmation).mock.calls[0]?.[0].embed).toBe(
			plano.embed,
		);
		expect(vi.mocked(publishAnnouncement).mock.calls[0]?.[0].embed).toBe(
			plano.embed,
		);
	});

	it("registra no log após publicar (RN-12)", async () => {
		permitir();
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(),
			"producao",
		);

		expect(publishAnnouncement).toHaveBeenCalledOnce();
		expect(logAnnouncementSafely).toHaveBeenCalledOnce();

		const entry = vi.mocked(logAnnouncementSafely).mock.calls[0]?.[0];
		expect(entry?.command).toBe("live");
		expect(entry?.titulo).toBe("Título de teste");
	});

	it("propaga replacePrevious do plano para a publicação", async () => {
		permitir();
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(
			fakeCommandInteraction(),
			fakeSpec(async () => ({ ...planoValido(), replacePrevious: false })),
			"producao",
		);

		expect(
			vi.mocked(publishAnnouncement).mock.calls[0]?.[0].replacePrevious,
		).toBe(false);
	});
});

// As três garantias do modo teste são aplicadas pelo orquestrador, não pelos
// comandos — é o que impede um comando novo de esquecer alguma delas.
describe("runAnnouncementCommand no modo teste", () => {
	beforeEach(() => {
		permitir();
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");
	});

	it("publica no canal da staff, e não no canal de anúncios", async () => {
		await runAnnouncementCommand(fakeCommandInteraction(), fakeSpec(), "teste");

		expect(
			vi.mocked(requestConfirmation).mock.calls[0]?.[0].targetChannelId,
		).toBe(STAFF);
	});

	it("nunca notifica, mesmo com o plano pedindo um cargo", async () => {
		await runAnnouncementCommand(fakeCommandInteraction(), fakeSpec(), "teste");

		expect(vi.mocked(publishAnnouncement).mock.calls[0]?.[0].roleId).toBeNull();
	});

	// No canal da staff, "apagar anúncios anteriores do bot" apagaria o log.
	it("nunca apaga mensagens, mesmo com replacePrevious no plano", async () => {
		await runAnnouncementCommand(fakeCommandInteraction(), fakeSpec(), "teste");

		expect(
			vi.mocked(publishAnnouncement).mock.calls[0]?.[0].replacePrevious,
		).toBe(false);
	});

	it("não gera log de auditoria — audita-se o que foi ao ar (RN-12)", async () => {
		await runAnnouncementCommand(fakeCommandInteraction(), fakeSpec(), "teste");

		expect(publishAnnouncement).toHaveBeenCalledOnce();
		expect(logAnnouncementSafely).not.toHaveBeenCalled();
	});
});
