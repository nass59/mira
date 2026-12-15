import { describe, expect, it } from "vite-plus/test";
import { ORIGIN, PORT, TOKEN, readUntil, request, startCore } from "./test-core.ts";

const { handler } = startCore();

describe("core API guards", () => {
	it("answers a request with the token, host and origin", async () => {
		const response = await handler(request("/health"), PORT);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
		expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
	});

	it("accepts the token as a query parameter, for EventSource", async () => {
		const response = await handler(request(`/health?token=${TOKEN}`, { authorization: "" }), PORT);

		expect(response.status).toBe(200);
	});

	it("refuses a request without the token", async () => {
		const response = await handler(request("/health", { authorization: "" }), PORT);

		expect(response.status).toBe(401);
	});

	it("refuses a wrong token of the same length", async () => {
		const response = await handler(
			request("/health", { authorization: `Bearer ${"b".repeat(43)}` }),
			PORT,
		);

		expect(response.status).toBe(401);
	});

	it("refuses a request with a wrong Host, even with the token", async () => {
		const response = await handler(request("/health", { host: "evil.example:51234" }), PORT);

		expect(response.status).toBe(403);
	});

	it("refuses a request from another Origin, even with the token", async () => {
		const response = await handler(request("/health", { origin: "https://evil.example" }), PORT);

		expect(response.status).toBe(403);
	});

	it("answers a CORS preflight from the app without the token", async () => {
		const preflight = new Request(`http://127.0.0.1:${PORT}/health`, {
			method: "OPTIONS",
			headers: { host: `127.0.0.1:${PORT}`, origin: ORIGIN },
		});

		const response = await handler(preflight, PORT);

		expect(response.status).toBe(204);
	});
});

describe("event stream", () => {
	it("sends a ready event as soon as the UI connects", async () => {
		const response = await handler(request("/events"), PORT);
		const reader = response.body?.getReader();

		const text = await readUntil(reader, (received) => received.includes("event: ready"));

		expect(response.headers.get("content-type")).toBe("text/event-stream");
		expect(text).toContain("event: ready\ndata: {}\n\n");
	});
});
