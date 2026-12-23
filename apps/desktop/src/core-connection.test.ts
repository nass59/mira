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
	let changes = 0;
	let source = new FakeEventSource("");
	// Only addEventListener and close are used, which the fake implements.
	const open = (url: string) => (source = new FakeEventSource(url)) as unknown as EventSource;

	const stop = watchCore(
		{ port: 51_234, token: "t+/".repeat(15) },
		{ onStatus: (status) => statuses.push(status), onChange: () => (changes += 1) },
		open,
	);

	return { statuses, source, stop, changes: () => changes };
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

	it("asks for the tasks when the stream opens, and after each change", () => {
		const { source, changes } = watch();

		source.dispatchEvent(new Event("ready"));
		source.dispatchEvent(new Event("changed"));

		expect(changes()).toBe(2);
	});

	it("recovers by itself when the stream breaks and comes back", () => {
		const { source, statuses, changes } = watch();

		source.dispatchEvent(new Event("ready"));
		source.dispatchEvent(new Event("error"));
		source.dispatchEvent(new Event("ready"));

		expect(statuses).toEqual(["connected", "disconnected", "connected"]);
		expect(changes()).toBe(2);
		expect(source.closed).toBe(false);
	});

	it("closes the stream when it stops watching", () => {
		const { source, stop } = watch();

		stop();

		expect(source.closed).toBe(true);
	});
});
