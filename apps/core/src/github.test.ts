import { describe, expect, it, vi } from "vite-plus/test";
import { PID, startCore } from "./test-core.ts";

const ts = (minute: number) => new Date(Date.UTC(2026, 0, 15, 10, minute)).toISOString();

type Issue = { number: number; title: string; labels: string[] };

// GitHub's answer for one project.
const answer = (open: Issue[], pullRequests: number[] = [], closed: object[] = []) =>
	JSON.stringify({
		data: {
			repository: {
				open: {
					nodes: open.map((issue) => ({
						...issue,
						labels: { nodes: issue.labels.map((name) => ({ name })) },
					})),
				},
				closed: { nodes: closed },
				pullRequests: { nodes: pullRequests.map((number) => ({ number })) },
			},
		},
	});

const issue = (number: number, ...labels: string[]): Issue => ({
	number,
	title: `Title ${number}`,
	labels,
});

// One try at issue `ticket`, which ended with `outcome`, or still runs without one.
function tried(ticket: number, outcome?: string, pullRequest?: number): object[] {
	const events: object[] = [
		{
			ts: ts(0),
			type: "delivery.started",
			project: "acme/shop",
			ticket: String(ticket),
			branch: `factory/${ticket}-${crypto.randomUUID()}`,
			pid: PID,
		},
	];

	if (pullRequest !== undefined) {
		events.push({ ts: ts(8), type: "pr.opened", number: pullRequest });
	}

	if (outcome !== undefined) {
		events.push({ ts: ts(9), type: "delivery.finished", outcome });
	}

	return events;
}

type Core = ReturnType<typeof startCore>;

// The first read only asks GitHub; its answer is in a later one.
async function answered(core: Core) {
	return vi.waitFor(async () => {
		const snapshot = await core.snapshot();

		expect(snapshot.unread).toEqual([]);

		return snapshot;
	});
}

const waiting = ({ tasks }: Awaited<ReturnType<Core["snapshot"]>>) =>
	tasks.filter((task) => task.needsYou).map((task) => task.issue);

describe("tasks with GitHub", () => {
	it("gives each task its issue's title, open or closed", async () => {
		const core = startCore(async () =>
			answer([issue(1)], [], [{ number: 2, title: "Closed one" }]),
		);

		core.write("a", ...tried(1));
		core.write("b", ...tried(2, "done", 5));
		core.write("c", ...tried(3));

		const { tasks } = await answered(core);

		expect(tasks.map((task) => task.title)).toEqual(["Title 1", "Closed one", null]);
	});

	it("waits for you on an open pull request, a question, a hand-back and a failure", async () => {
		const open = [
			issue(1),
			issue(2, "needs-info"),
			issue(3, "ready-for-human"),
			issue(4),
			issue(5),
		];
		const core = startCore(async () => answer(open, [11]));

		core.write("a", ...tried(1, "done", 11));
		core.write("b", ...tried(2, "needs_info"));
		core.write("c", ...tried(3, "handed_back"));
		core.write("d", ...tried(4, "failed"));
		core.write("e", ...tried(5, "stopped"));

		expect(waiting(await answered(core))).toEqual(["1", "2", "3", "4"]);
	});

	it("stops waiting once you merged, answered, took over or closed the issue", async () => {
		const core = startCore(async () => answer([issue(1), issue(2), issue(3)]));

		core.write("a", ...tried(1, "done", 11));
		core.write("b", ...tried(2, "needs_info"));
		core.write("c", ...tried(3, "handed_back"));
		core.write("d", ...tried(4, "failed"));

		expect(waiting(await answered(core))).toEqual([]);
	});

	it("waits for you on a draft whose CI failed, while it is open", async () => {
		const core = startCore(async () => answer([issue(1), issue(2)], [11]));
		const draft = (ticket: number, number: number) => [
			...tried(ticket),
			{ ts: ts(8), type: "pr.opened", number, draft: true },
			{ ts: ts(9), type: "delivery.finished", outcome: "done" },
			{ ts: ts(12), type: "ci.failed", number },
		];

		core.write("a", ...draft(1, 11));
		core.write("b", ...draft(2, 12));

		expect(waiting(await answered(core))).toEqual(["1"]);
	});

	it("stops waiting on a try once a new one of the same issue started", async () => {
		const core = startCore(async () => answer([issue(2, "needs-info")]));

		core.write("a", ...tried(2, "needs_info"));
		core.write("b", ...tried(2));

		expect(waiting(await answered(core))).toEqual([]);
	});

	it("queues the issues with both labels that the factory would start, newest first", async () => {
		const ready = ["ready-for-agent", "factory"];
		const open = [
			issue(9, ...ready),
			issue(8, "ready-for-agent"),
			issue(7, ...ready),
			issue(6, ...ready),
			issue(5, ...ready),
			issue(4, ...ready),
		];
		const core = startCore(async () => answer(open));

		core.write("a", ...tried(7));
		core.write("b", ...tried(6, "done", 11));
		core.write("c", ...tried(5, "stopped"));
		core.write("d", ...tried(4, "failed"));

		const snapshot = await answered(core);

		expect(snapshot.queue.map((queued) => queued.issue)).toEqual(["9", "5"]);
		// It has the labels, and would start again by itself, but a failure is worth a look first.
		expect(waiting(snapshot)).toEqual(["4"]);
	});

	it("goes by the logs while GitHub can't be read, says so once, and recovers", async () => {
		let online = false;
		const core = startCore(async () => {
			if (!online) {
				throw new Error("offline");
			}

			return answer([]);
		});

		core.write("a", ...tried(1, "done", 11));
		core.write("b", { ...tried(1)[0], project: "acme/notes" });

		await vi.waitFor(async () => {
			const { problems, unread, tasks } = await core.snapshot();

			expect(problems).toEqual([expect.stringContaining("GitHub can't be read right now")]);
			expect(unread).toEqual(["acme/shop", "acme/notes"]);
			expect(tasks[0]?.needsYou).toBe(true);
		});

		online = true;

		await vi.waitFor(async () => {
			const { problems, unread, tasks } = await core.snapshot();

			expect([problems, unread]).toEqual([[], []]);
			expect(tasks[0]?.needsYou).toBe(false);
		});
	});

	it.each([
		[{ code: "ENOENT" }, "can't find the gh command"],
		[{ code: 4 }, "gh auth login"],
	])("says what to fix when gh fails with %o", async (failure, words) => {
		const core = startCore(() => Promise.reject(Object.assign(new Error("gh"), failure)));

		core.write("a", ...tried(1));

		await vi.waitFor(async () => {
			expect((await core.snapshot()).problems).toEqual([expect.stringContaining(words)]);
		});
	});

	it("lists a project GitHub does not know as unread, without a warning", async () => {
		const stdout = '{"data":{"repository":null},"errors":[{"type":"NOT_FOUND"}]}';
		const ask = vi.fn(() => Promise.reject(Object.assign(new Error("gh"), { code: 1, stdout })));
		const core = startCore(ask);

		core.write("a", ...tried(1));
		await core.snapshot();
		await vi.waitFor(() => expect(ask).toHaveBeenCalled());

		const { problems, unread } = await core.snapshot();

		expect([problems, unread]).toEqual([[], ["acme/shop"]]);
	});
});
