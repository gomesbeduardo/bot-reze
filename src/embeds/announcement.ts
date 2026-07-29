import { EmbedBuilder } from "discord.js";
import { config } from "../config/index.js";
import { formatExpiry } from "../lib/expiry.js";
import type { AnnouncementInput, AvisoInput, OffInput } from "../lib/input.js";

/**
 * Builders puros. Sem I/O, sem dependência de interação — é o que permite
 * testá-los diretamente (D-10).
 *
 * O embed produzido aqui é exibido no preview E publicado: é o MESMO objeto,
 * nunca reconstruído entre um e outro. Preview que diverge da publicação é pior
 * que preview nenhum (D-13).
 */

function withOptionalFields(
	embed: EmbedBuilder,
	input: AnnouncementInput,
): EmbedBuilder {
	if (input.mensagem) {
		embed.setDescription(input.mensagem);
	}

	// Campo próprio, e não emendado na descrição: o rótulo em negrito é o que
	// separa visualmente a chamada do detalhe. Concatenar devolveria um bloco só.
	if (input.detalhes) {
		embed.addFields({
			name: config.embeds.detailsLabel,
			value: input.detalhes,
		});
	}

	if (input.link) {
		// setURL torna o título clicável; o campo extra garante que o link
		// continue visível em clientes que não renderizam o título como link.
		embed.setURL(input.link);
		embed.addFields({ name: "Link", value: input.link });
	}

	return embed;
}

/** 🔴 AO VIVO — vermelho (§9 do PRD). */
export function buildLiveEmbed(input: AnnouncementInput): EmbedBuilder {
	const embed = new EmbedBuilder()
		.setColor(config.colors.live)
		.setAuthor({ name: config.embeds.live.title })
		.setTitle(input.titulo)
		.setTimestamp()
		.setFooter({ text: config.streamer.name });

	// Só o /live a exibe. Vem do ambiente, então pode simplesmente não existir.
	if (config.embeds.live.thumbnailUrl) {
		embed.setThumbnail(config.embeds.live.thumbnailUrl);
	}

	return withOptionalFields(embed, input);
}

/**
 * ⚫ Live Encerrada — cinza (§9 do PRD).
 *
 * A mensagem de agradecimento é opcional: sem ela, o embed cai no texto padrão
 * do config, para o encerramento nunca sair sem despedida.
 */
export function buildOffEmbed(input: OffInput = {}): EmbedBuilder {
	return new EmbedBuilder()
		.setColor(config.colors.off)
		.setTitle(config.embeds.off.title)
		.setDescription(input.mensagem ?? config.embeds.off.description)
		.setTimestamp()
		.setFooter({ text: config.streamer.name });
}

/**
 * ⚠️ AVISO — amarelo, temporário (D-21).
 *
 * O `author.name` não é só estilo: é o que identifica esta mensagem como aviso
 * para o `/anuncio`, para o `/off` e para a vassoura. E o campo de expiração não
 * é decoração — é onde o prazo fica guardado, já que não há persistência (D-01).
 *
 * `expiraEm` vem por parâmetro em vez de sair de um `Date.now()` aqui dentro:
 * builder sem relógio próprio é builder puro, testável com instante fixo (D-10).
 */
export function buildAvisoEmbed(
	input: AvisoInput,
	expiraEm: Date,
): EmbedBuilder {
	return new EmbedBuilder()
		.setColor(config.colors.aviso)
		.setAuthor({ name: config.embeds.aviso.title })
		.setTitle(input.titulo)
		.setDescription(input.mensagem)
		.addFields({
			name: config.embeds.aviso.expiresLabel,
			value: formatExpiry(expiraEm),
		})
		.setTimestamp()
		.setFooter({ text: config.streamer.name });
}

/** 📢 Novo Post — azul (§9 do PRD). */
export function buildPostEmbed(input: AnnouncementInput): EmbedBuilder {
	const embed = new EmbedBuilder()
		.setColor(config.colors.post)
		.setAuthor({ name: config.embeds.post.title })
		.setTitle(input.titulo)
		.setTimestamp()
		.setFooter({ text: config.streamer.name });

	return withOptionalFields(embed, input);
}
