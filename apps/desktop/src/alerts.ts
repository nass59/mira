import type { OutsideWork, Try } from "@mira/contract/api";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { sendNotification } from "@tauri-apps/plugin-notification";
import { projectName } from "./format.ts";
import { outsideKey, waitsForYou } from "./outside-view.ts";
import { titleOf } from "./task-button.tsx";
import { ASKS, isRunning, waitsSince } from "./task-view.ts";

type Desktop = {
	setBadge(count: number): void;
	notify(notification: { title: string; body: string }): void;
};

const macOS: Desktop = {
	setBadge(count) {
		// Zero takes the badge off.
		getCurrentWindow()
			.setBadgeCount(count === 0 ? undefined : count)
			.catch(console.error);
	},
	notify: sendNotification,
};

// Returns a function to call with each new list of tries. It counts the waiting ones on the Dock icon, and announces
// each thing they ask of you once. Only a try that waits since Mira opened is news: that is what keeps a restart quiet, with nothing
// to store. The others are on the badge and on the screen. A try of an `unanswered` project is only counted: what it
// waits for is a guess until GitHub answers, and is announced then. Outside work always comes from GitHub.
// What waits in a `hidden` project is neither counted nor announced, not even once you show the project again.
export function createAlerts(
	desktop: Desktop = macOS,
	openedAt = Date.now(),
): (tries: Try[], unanswered?: string[], outside?: OutsideWork[], hidden?: string[]) => void {
	const announced = new Set<string>();
	// Those that ran, or were split, while Mira was open.
	const quiet = new Set<string>();

	return (tries, unanswered = [], outside = [], hidden = []) => {
		const isShown = ({ project }: { project: string }) => !hidden.includes(project);
		const confirmed = tries.filter((aTry) => !unanswered.includes(aTry.project));

		const ready = outside.filter(waitsForYou);
		const waiting = [...tries.filter(({ needsYou }) => needsYou), ...ready];

		function announce(project: string, title: string, text: string) {
			if (isShown({ project })) {
				desktop.notify({ title, body: `${text}, in ${projectName(project)}` });
			}
		}

		desktop.setBadge(waiting.filter(isShown).length);

		for (const aTry of confirmed.filter(({ needsYou }) => needsYou)) {
			// The log does not say when a try was interrupted, but one that asked nothing while Mira was open is news.
			const isNews = quiet.has(aTry.id) || waitsSince(aTry) >= openedAt;

			if (isNews && !announced.has(askOf(aTry))) {
				announced.add(askOf(aTry));
				announce(aTry.project, ASKS[aTry.state] ?? "A task needs you", titleOf(aTry));
			}
		}

		for (const work of ready) {
			const isNews = Date.parse(work.since) >= openedAt;

			if (isNews && !announced.has(outsideKey(work))) {
				announced.add(outsideKey(work));
				announce(work.project, "Review your pull request", work.title);
			}
		}

		for (const { id, state } of confirmed) {
			// The factory hands an interrupted try back when it next starts, which is the same news.
			if (state === "interrupted") {
				announced.add(`${id} handed_back`);
			}
		}

		// The factory may ask about a split long after its try ended, once the smaller issues are closed.
		for (const aTry of confirmed.filter(({ state }) => state === "split")) {
			quiet.add(aTry.id);
		}

		for (const aTry of tries.filter(isRunning)) {
			quiet.add(aTry.id);
		}
	};
}

// A draft whose CI failed asks again when a later commit fails too, or when it is ready for review.
const askOf = ({ id, state, ciFailedAt }: Try) =>
	state === "ci_failed" ? `${id} ${state} ${ciFailedAt}` : `${id} ${state}`;
