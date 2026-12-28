import type { Task } from "@mira/contract/api";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { sendNotification } from "@tauri-apps/plugin-notification";
import { projectName } from "./format.ts";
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

// Returns a function to call with each new list of tasks. It counts the waiting ones on the Dock icon, and announces
// each thing they ask of you once. Only a task that waits since Mira opened is news: that is what keeps a restart quiet, with nothing
// to store. The others are on the badge and on the screen. A task of an `unanswered` project is only counted: what it
// waits for is a guess until GitHub answers, and is announced then.
export function createAlerts(
	desktop: Desktop = macOS,
	openedAt = Date.now(),
): (tasks: Task[], unanswered?: string[]) => void {
	const announced = new Set<string>();
	const ran = new Set<string>();

	return (tasks, unanswered = []) => {
		const confirmed = tasks.filter((task) => !unanswered.includes(task.project));

		desktop.setBadge(tasks.filter((task) => task.needsYou).length);

		for (const task of confirmed.filter(({ needsYou }) => needsYou)) {
			// The log does not say when a task was interrupted, but one that ran while Mira was open is news.
			const isNews = ran.has(task.id) || waitsSince(task) >= openedAt;

			if (isNews && !announced.has(askOf(task))) {
				announced.add(askOf(task));
				desktop.notify({
					title: ASKS[task.state] ?? "A task needs you",
					body: `${titleOf(task)}, in ${projectName(task.project)}`,
				});
			}
		}

		for (const { id, state } of confirmed) {
			// The factory hands an interrupted task back when it next starts, which is the same news.
			if (state === "interrupted") {
				announced.add(`${id} handed_back`);
			}
		}

		for (const task of tasks.filter(isRunning)) {
			ran.add(task.id);
		}
	};
}

// A draft whose CI failed asks again when a later commit fails too, or when it is ready for review.
const askOf = ({ id, state, ciFailedAt }: Task) =>
	state === "ci_failed" ? `${id} ${state} ${ciFailedAt}` : `${id} ${state}`;
