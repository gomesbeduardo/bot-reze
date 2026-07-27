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

import { publishAnnouncement } from "../services/announce.js";
import { logAnnouncementSafely } from "../services/audit.js";
import { authorize } from "../services/authorize.js";
import { closePreview, requestConfirmation } from "../services/confirm.js";
import {
	type AnnouncementPlan,
	runAnnouncementCommand,
} from "./run-announcement.js";

const TARGET = "200000000000000002";

/** Ordem global das chamadas — é assim que verificamos "defer antes de I/O". */
let ordem: string[] = [];

function fakeTextChannel(): TextChannel {
	return Object.create(TextChannel.prototype) as TextChannel;
}

function fakeInteraction() {
	const staffChannel = fakeTextChannel();

	return {
		id: "interaction-1",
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
				fetch: vi.fn(async () => {
					ordem.push("fetchChannel");
					return fakeTextChannel();
				}),
			},
		},
		_staffChannel: staffChannel,
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de ChatInputCommandInteraction
	} as any;
}

function planoValido(): AnnouncementPlan {
	return {
		command: "live",
		titulo: "Silent Hill 2",
		embed: new EmbedBuilder().setTitle("Silent Hill 2"),
		targetChannelId: TARGET,
		roleId: "300000000000000002",
		replacePrevious: true,
	};
}

beforeEach(() => {
	vi.clearAllMocks();
	ordem = [];
	vi.mocked(publishAnnouncement).mockResolvedValue({
		url: "https://discord.com/x",
		// biome-ignore lint/suspicious/noExplicitAny: dublê mínimo de Message
	} as any);
});

describe("runAnnouncementCommand", () => {
	it("chama deferReply como primeira ação, antes de qualquer I/O", async () => {
		const interaction = fakeInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: true,
			staffChannel: interaction._staffChannel,
		});
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(interaction, TARGET, async () =>
			planoValido(),
		);

		expect(ordem[0]).toBe("deferReply");
		expect(interaction.deferReply).toHaveBeenCalledWith({
			flags: MessageFlags.Ephemeral,
		});
	});

	it("recusa sem publicar quando a autorização falha (RN-01, RN-10)", async () => {
		const interaction = fakeInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: false,
			reason: "nao pode",
		});

		await runAnnouncementCommand(interaction, TARGET, async () =>
			planoValido(),
		);

		expect(publishAnnouncement).not.toHaveBeenCalled();
		expect(logAnnouncementSafely).not.toHaveBeenCalled();
		expect(requestConfirmation).not.toHaveBeenCalled();
	});

	it("não publica quando o plano é abortado pelo comando", async () => {
		const interaction = fakeInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: true,
			staffChannel: interaction._staffChannel,
		});

		await runAnnouncementCommand(interaction, TARGET, async () => null);

		expect(requestConfirmation).not.toHaveBeenCalled();
		expect(publishAnnouncement).not.toHaveBeenCalled();
	});

	it("cancelar não publica nem registra (RN-16)", async () => {
		const interaction = fakeInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: true,
			staffChannel: interaction._staffChannel,
		});
		vi.mocked(requestConfirmation).mockResolvedValue("cancelado");

		await runAnnouncementCommand(interaction, TARGET, async () =>
			planoValido(),
		);

		expect(publishAnnouncement).not.toHaveBeenCalled();
		expect(logAnnouncementSafely).not.toHaveBeenCalled();
		expect(closePreview).toHaveBeenCalledOnce();
	});

	it("expirar não publica nem registra, e fecha o preview", async () => {
		const interaction = fakeInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: true,
			staffChannel: interaction._staffChannel,
		});
		vi.mocked(requestConfirmation).mockResolvedValue("expirado");

		await runAnnouncementCommand(interaction, TARGET, async () =>
			planoValido(),
		);

		expect(publishAnnouncement).not.toHaveBeenCalled();
		expect(logAnnouncementSafely).not.toHaveBeenCalled();
		// Botão órfão é pior que botão ausente — o preview sempre é fechado.
		expect(closePreview).toHaveBeenCalledOnce();
	});

	it("publica o MESMO embed exibido no preview (D-13)", async () => {
		const interaction = fakeInteraction();
		const plano = planoValido();
		vi.mocked(authorize).mockReturnValue({
			allowed: true,
			staffChannel: interaction._staffChannel,
		});
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(interaction, TARGET, async () => plano);

		expect(vi.mocked(requestConfirmation).mock.calls[0]?.[0].embed).toBe(
			plano.embed,
		);
		expect(vi.mocked(publishAnnouncement).mock.calls[0]?.[0].embed).toBe(
			plano.embed,
		);
	});

	it("registra no log após publicar (RN-12)", async () => {
		const interaction = fakeInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: true,
			staffChannel: interaction._staffChannel,
		});
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(interaction, TARGET, async () =>
			planoValido(),
		);

		expect(publishAnnouncement).toHaveBeenCalledOnce();
		expect(logAnnouncementSafely).toHaveBeenCalledOnce();

		const entry = vi.mocked(logAnnouncementSafely).mock.calls[0]?.[0];
		expect(entry?.command).toBe("live");
		expect(entry?.titulo).toBe("Silent Hill 2");
	});

	it("propaga replacePrevious do plano para a publicação", async () => {
		const interaction = fakeInteraction();
		vi.mocked(authorize).mockReturnValue({
			allowed: true,
			staffChannel: interaction._staffChannel,
		});
		vi.mocked(requestConfirmation).mockResolvedValue("publicar");

		await runAnnouncementCommand(interaction, TARGET, async () => ({
			...planoValido(),
			replacePrevious: false,
		}));

		expect(
			vi.mocked(publishAnnouncement).mock.calls[0]?.[0].replacePrevious,
		).toBe(false);
	});
});
