// @vitest-environment happy-dom
import type { Snapshot } from "@mira/contract/api";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { forgetClosed, isReviewed, mark, markOf, review, reviewedFiles } from "./reading-marks.ts";
import { aTry, githubAt, outsideWork } from "./test-tries.ts";

const snapshotOf = (more: Partial<Snapshot>): Snapshot => ({
	tries: [],
	queue: [],
	outside: [],
	projects: [],
	unread: [],
	github: githubAt(30),
	factoryOn: true,
	backlogs: [],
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

describe("the files you reviewed", () => {
	const file = { path: "src/a b#1/c.ts", contentId: "a" };
	const isMarked = (pullRequest: string) => isReviewed(reviewedFiles(), pullRequest, file);

	beforeEach(() => {
		localStorage.clear();
		review("acme/shop#8", file, true);
		review("acme/shop#44", file, true);
	});

	it("are remembered for each pull request, until you take the mark away", () => {
		review("acme/shop#8", file, false);

		expect([isMarked("acme/shop#8"), isMarked("acme/shop#44")]).toEqual([false, true]);
		expect(isMarked("acme/shop#4")).toBe(false);
	});

	it("are forgotten once it is merged or closed", () => {
		forgetClosed(
			snapshotOf({ tries: [aTry({ pullRequest: 8, state: "merged" })], outside: [outsideWork()] }),
		);

		expect([isMarked("acme/shop#8"), isMarked("acme/shop#44")]).toEqual([false, true]);
	});
});
