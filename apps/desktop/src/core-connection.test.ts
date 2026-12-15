import { describe, expect, it } from "vite-plus/test";
import { type CoreStatus, watchCore } from "./core-connection.ts";

class FakeEventSource extends EventTarget {
	closed = false;

	constructor(readonly url: string) {
		super();
	}

	close() {
		this.closed = true;
	}
}

function watch() {
	const statuses: CoreStatus[] = [];
	let source = new FakeEventSource("");
	// Only addEventListener and close are used, which the fake implements.
	const open = (url: string) => (source = new FakeEventSource(url)) as unknown as EventSource;

	const stop = watchCore(
		{ port: 51_234, token: "t+/".repeat(15) },
		(status) => statuses.push(status),
		open,
	);

	return { statuses, source, stop };
}

describe("watchCore", () => {
	it("connects to the core's event stream with the token", () => {
		const { source } = watch();

		expect(source.url).toBe(
			`http://127.0.0.1:51234/events?token=${encodeURIComponent("t+/".repeat(15))}`,
		);
	});

	it("shows connected once the core sends ready", () => {
		const { source, statuses } = watch();

		source.dispatchEvent(new Event("ready"));

		expect(statuses).toEqual(["connected"]);
	});

	it("shows disconnected and stops retrying when the stream breaks", () => {
		const { source, statuses } = watch();

		source.dispatchEvent(new Event("ready"));
		source.dispatchEvent(new Event("error"));

		expect(statuses).toEqual(["connected", "disconnected"]);
		expect(source.closed).toBe(true);
	});
});
