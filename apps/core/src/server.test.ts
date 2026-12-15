import { describe, expect, it } from "vite-plus/test";
import { createHandler } from "./server.ts";

const PORT = 51_234;
const TOKEN = "a".repeat(43);
const ORIGIN = "tauri://localhost";
const handler = createHandler({ token: TOKEN, allowedOrigins: new Set([ORIGIN]) });

function request(path: string, headers: Record<string, string> = {}): Request {
	return new Request(`http://127.0.0.1:${PORT}${path}`, {
		headers: {
			host: `127.0.0.1:${PORT}`,
			origin: ORIGIN,
			authorization: `Bearer ${TOKEN}`,
			...headers,
		},
	});
}

describe("core API guards", () => {
	it("answers a request with the token, host and origin", async () => {
		const response = handler(request("/health"), PORT);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
		expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
	});

	it("accepts the token as a query parameter, for EventSource", () => {
		const response = handler(request(`/health?token=${TOKEN}`, { authorization: "" }), PORT);

		expect(response.status).toBe(200);
	});

	it("refuses a request without the token", () => {
		const response = handler(request("/health", { authorization: "" }), PORT);

		expect(response.status).toBe(401);
	});

	it("refuses a wrong token of the same length", () => {
		const response = handler(
			request("/health", { authorization: `Bearer ${"b".repeat(43)}` }),
			PORT,
		);

		expect(response.status).toBe(401);
	});

	it("refuses a request with a wrong Host, even with the token", () => {
		const response = handler(request("/health", { host: "evil.example:51234" }), PORT);

		expect(response.status).toBe(403);
	});

	it("refuses a request from another Origin, even with the token", () => {
		const response = handler(request("/health", { origin: "https://evil.example" }), PORT);

		expect(response.status).toBe(403);
	});

	it("answers a CORS preflight from the app without the token", () => {
		const preflight = new Request(`http://127.0.0.1:${PORT}/health`, {
			method: "OPTIONS",
			headers: { host: `127.0.0.1:${PORT}`, origin: ORIGIN },
		});

		const response = handler(preflight, PORT);

		expect(response.status).toBe(204);
	});
});

describe("event stream", () => {
	it("sends a ready event as soon as the UI connects", async () => {
		const response = handler(request("/events"), PORT);
		const reader = response.body?.getReader();

		const first = await reader?.read();
		await reader?.cancel();

		expect(response.headers.get("content-type")).toBe("text/event-stream");
		expect(new TextDecoder().decode(first?.value)).toBe("event: ready\ndata: {}\n\n");
	});
});
