import type { Task } from "@mira/contract/api";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { sendNotification } from "@tauri-apps/plugin-notification";
import { projectName } from "./format.ts";
import { titleOf } from "./task-button.tsx";
import { ASKS } from "./task-view.ts";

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
// each one once. Only a task that ended since Mira opened is news: that is what keeps a restart quiet, with nothing
// to store. The others are on the badge and on the screen.
export function createAlerts(
	desktop: Desktop = macOS,
	openedAt = Date.now(),
): (tasks: Task[]) => void {
	const announced = new Set<string>();

	return (tasks) => {
		const waiting = tasks.filter((task) => task.needsYou);

		desktop.setBadge(waiting.length);

		for (const task of waiting) {
			const isNews = Date.parse(task.endedAt ?? "") >= openedAt;

			if (isNews && !announced.has(task.id)) {
				announced.add(task.id);
				desktop.notify({
					title: ASKS[task.state] ?? "A task needs you",
					body: `${titleOf(task)}, in ${projectName(task.project)}`,
				});
			}
		}
	};
}
