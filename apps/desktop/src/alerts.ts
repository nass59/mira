import type { OutsideWork, Try } from "@mira/contract/api";
import { isRunning, keyOf } from "@mira/core/tasks";
import { show } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { onAction, sendNotification } from "@tauri-apps/plugin-notification";
import { projectName } from "./format.ts";
import { outsideKey, waitsForYou } from "./outside-view.ts";
import { askOf, outsideAskOf } from "./snoozes.ts";
import { titleOf } from "./task-button.tsx";
import { ASKS, waitsSince } from "./task-view.ts";

// The task or the outside work a notification is about.
export type Announced = { key: string; project: string; title: string };

type Desktop = {
	setBadge(count: number): void;
	notify(notification: { title: string; body: string; extra: Announced }): void;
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

// A click on a notification brings Mira to the front and hands over what it is about. macOS reports only those shown
// after this, by the Mira that still runs.
export async function onAlertClick(onOpen: (announced: Announced) => void): Promise<void> {
	await onAction(({ notification }) => {
		comeForward().catch(console.error);

		// One about the whole factory has nothing to open.
		if (notification !== null && "key" in notification.extra) {
			// Safe: Mira sent it, and the shell hands it back as it was.
			onOpen(notification.extra as Announced);
		}
	});
}

async function comeForward(): Promise<void> {
	const window = getCurrentWindow();

	await show();
	await window.unminimize();
	await window.setFocus();
}

// Returns a function to call with each new list of tries. It counts the waiting ones on the Dock icon, and announces
// each thing they ask of you once. Only what started to wait, or to ask something else, since Mira opened is news: that
// is what keeps a restart quiet, with nothing to store. The others are on the badge and on the screen. A try of an
// `unanswered` project is only counted: what it waits for is a guess until GitHub answers, and is announced then.
// Outside work always comes from GitHub.
// What waits in a `hidden` project is neither counted nor announced, not even once you show the project again.
// What is `asleep` is not counted, and what has just `woken` is announced again. Both are keys.
export function createAlerts(
	desktop: Desktop = macOS,
	openedAt = Date.now(),
): (
	tries: Try[],
	unanswered?: string[],
	outside?: OutsideWork[],
	hidden?: string[],
	sleep?: { asleep: ReadonlySet<string>; woken: ReadonlySet<string> },
) => void {
	const announced = new Set<string>();
	// What each one last asked while Mira was open, or null for nothing. Neither the log nor GitHub dates every change.
	const asked = new Map<string, string | null>();
	const hasChanged = (key: string, state: string) => asked.has(key) && asked.get(key) !== state;

	return (
		tries,
		unanswered = [],
		outside = [],
		hidden = [],
		{ asleep, woken } = { asleep: new Set(), woken: new Set() },
	) => {
		const isShown = ({ project }: { project: string }) => !hidden.includes(project);
		const confirmed = tries.filter((aTry) => !unanswered.includes(aTry.project));

		const ready = outside.filter(waitsForYou);
		const waiting = [
			...tries.filter((aTry) => aTry.needsYou && !asleep.has(keyOf(aTry))),
			...ready.filter((work) => !asleep.has(outsideKey(work))),
		];

		function announce(ask: string, about: Announced) {
			if (isShown(about)) {
				const body = `${about.title}, in ${projectName(about.project)}`;

				desktop.notify({ title: ask, body, extra: about });
			}
		}

		desktop.setBadge(waiting.filter(isShown).length);

		for (const aTry of confirmed.filter(({ needsYou }) => needsYou)) {
			const isNews = hasChanged(aTry.id, aTry.state) || waitsSince(aTry) >= openedAt;

			if (woken.has(keyOf(aTry)) || (isNews && !announced.has(askOf(aTry)))) {
				announced.add(askOf(aTry));
				announce(ASKS[aTry.state] ?? "A task needs you", {
					key: keyOf(aTry),
					project: aTry.project,
					title: titleOf(aTry),
				});
			}
		}

		for (const work of ready) {
			const key = outsideKey(work);
			const ask = outsideAskOf(work);
			const isNews = hasChanged(key, work.state) || Date.parse(work.since) >= openedAt;

			if (woken.has(key) || (isNews && !announced.has(ask))) {
				announced.add(ask);
				announce(OUTSIDE_ASKS[work.state] ?? "Review your pull request", {
					key,
					project: work.project,
					title: work.title,
				});
			}
		}

		for (const { id, state } of confirmed) {
			// The factory hands an interrupted try back when it next starts, which is the same news.
			if (state === "interrupted") {
				announced.add(`${id} handed_back`);
			}
		}

		// What runs is certain without GitHub.
		const certain = tries.filter((aTry) => isRunning(aTry) || confirmed.includes(aTry));

		for (const { key, state, waits } of [
			...certain.map(({ id, state, needsYou }) => ({ key: id, state, waits: needsYou })),
			...outside.map((work) => ({
				key: outsideKey(work),
				state: work.state,
				waits: waitsForYou(work),
			})),
		]) {
			asked.set(key, waits ? state : null);

			// CI runs again, so a failure after it is a new one.
			if (state === "ci") {
				announced.delete(`${key} ci_failed`);
			}
		}
	};
}

const { conflict, ci_failed, changes_requested } = ASKS;
const OUTSIDE_ASKS: Partial<Record<string, string>> = { conflict, ci_failed, changes_requested };
