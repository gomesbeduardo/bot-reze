import { config } from "../config/index.js";

/**
 * Heartbeat para healthchecks.io (D-05).
 *
 * O ping sai do mesmo event loop que sustenta o websocket do Discord: se o
 * processo morrer OU o loop travar, os pings param e o alerta dispara. Um
 * healthcheck HTTP externo não pegaria o segundo caso.
 *
 * `unref()` no timer para que ele não segure o processo vivo durante o shutdown.
 */
export function startHeartbeat(): () => void {
	const url = config.observability.healthcheckUrl;

	if (!url) {
		console.warn(
			"[heartbeat] HEALTHCHECK_URL não configurada — sem monitoramento de uptime",
		);
		return () => {};
	}

	const ping = async (): Promise<void> => {
		try {
			await fetch(url, { method: "GET" });
		} catch (error) {
			console.error("[heartbeat] falha ao pingar:", error);
		}
	};

	void ping();

	const timer = setInterval(
		() => void ping(),
		config.observability.heartbeatIntervalMs,
	);
	timer.unref();

	return () => clearInterval(timer);
}
