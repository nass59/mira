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
export function createAlerts(
	desktop: Desktop = macOS,
	openedAt = Date.now(),
): (tries: Try[], unanswered?: string[], outside?: OutsideWork[]) => void {
	const announced = new Set<string>();
	const ran = new Set<string>();

	return (tries, unanswered = [], outside = []) => {
		const confirmed = tries.filter((aTry) => !unanswered.includes(aTry.project));

		const ready = outside.filter(waitsForYou);

		desktop.setBadge(tries.filter((aTry) => aTry.needsYou).length + ready.length);

		for (const aTry of confirmed.filter(({ needsYou }) => needsYou)) {
			// The log does not say when a try was interrupted, but one that ran while Mira was open is news.
			const isNews = ran.has(aTry.id) || waitsSince(aTry) >= openedAt;

			if (isNews && !announced.has(askOf(aTry))) {
				announced.add(askOf(aTry));
				desktop.notify({
					title: ASKS[aTry.state] ?? "A task needs you",
					body: `${titleOf(aTry)}, in ${projectName(aTry.project)}`,
				});
			}
		}

		for (const work of ready) {
			const isNews = Date.parse(work.since) >= openedAt;

			if (isNews && !announced.has(outsideKey(work))) {
				announced.add(outsideKey(work));
				desktop.notify({
					title: "Review your pull request",
					body: `${work.title}, in ${projectName(work.project)}`,
				});
			}
		}

		for (const { id, state } of confirmed) {
			// The factory hands an interrupted try back when it next starts, which is the same news.
			if (state === "interrupted") {
				announced.add(`${id} handed_back`);
			}
		}

		for (const aTry of tries.filter(isRunning)) {
			ran.add(aTry.id);
		}
	};
}

// A draft whose CI failed asks again when a later commit fails too, or when it is ready for review.
const askOf = ({ id, state, ciFailedAt }: Try) =>
	state === "ci_failed" ? `${id} ${state} ${ciFailedAt}` : `${id} ${state}`;
