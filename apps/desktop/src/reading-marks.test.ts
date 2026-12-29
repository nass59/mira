// @vitest-environment happy-dom
import type { Snapshot } from "@mira/contract/api";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { forgetClosed, mark, markOf } from "./reading-marks.ts";
import { aTry, githubAt, outsideWork } from "./test-tries.ts";

const snapshotOf = (more: Partial<Snapshot>): Snapshot => ({
	tries: [],
	queue: [],
	outside: [],
	projects: [],
	unread: [],
	github: githubAt(30),
	factoryOn: true,
	problems: [],
	...more,
});

describe("the last commit you read of a pull request", () => {
	beforeEach(() => {
		localStorage.clear();
		mark("acme/shop#8", "one");
		mark("acme/shop#44", "two");
	});

	it("is remembered for each, and replaced by a newer one", () => {
		mark("acme/shop#8", "three");

		expect([markOf("acme/shop#8"), markOf("acme/shop#44")]).toEqual(["three", "two"]);
		expect(markOf("acme/shop#4")).toBeNull();
	});

	it("is kept while the pull request is open", () => {
		forgetClosed(
			snapshotOf({ tries: [aTry({ pullRequest: 8, state: "review" })], outside: [outsideWork()] }),
		);

		expect([markOf("acme/shop#8"), markOf("acme/shop#44")]).toEqual(["one", "two"]);
	});

	it.each(["merged", "closed"] as const)("is forgotten once it is %s", (state) => {
		const tries = [
			aTry({ pullRequest: 8, state: "done" }),
			aTry({ id: "b", pullRequest: 8, state }),
		];

		forgetClosed(snapshotOf({ tries }));

		expect([markOf("acme/shop#8"), markOf("acme/shop#44")]).toEqual([null, null]);
	});

	it("is kept until GitHub answered about every project", () => {
		forgetClosed(snapshotOf({ github: githubAt(30, { answeredAt: null }) }));

		expect(markOf("acme/shop#8")).toBe("one");
	});
});
