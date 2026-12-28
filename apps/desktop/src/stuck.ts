import type { Snapshot, Try } from "@mira/contract/api";
import { keyOf } from "@mira/core/tasks";
import { sendNotification } from "@tauri-apps/plugin-notification";
import type { Announced } from "./alerts.ts";
import { duration, projectName, usd } from "./format.ts";
import { titleOf } from "./task-button.tsx";
import { costOn, dailyLimits, endOf, startedOn } from "./task-view.ts";

const MINUTE = 60_000;
const OFF_AFTER_MS = 10 * MINUTE;
const SILENT_AFTER_MS = 15 * MINUTE;
// Mira checks every second. After a longer gap the Mac slept, or the core did not answer: nobody saw what happened.
const GAP_MS = MINUTE;

type Notification = { title: string; body: string; extra?: Announced };
type Facts = Pick<Snapshot, "tries" | "queue" | "factoryOn" | "github">;

// `isDue` is false while it is too early to say so. Its key stays the same for as long as the problem lasts.
type Problem = Notification & { key: string; isDue: boolean };

// Returns a function to call every second, while the core answers. It notifies once when work stops, and again only after
// that went away and came back. What was already so when Mira opened, or when you hid or showed a project, is on the
// screen, so it is not news.
export function createStuckAlerts(
	notify: (notification: Notification) => void = sendNotification,
): (snapshot: Facts, hidden: string[], now: number) => void {
	const told = new Set<string>();
	const factory = watchFactory();
	const silenceOf = watchSilence();
	let checkedAt: number | undefined;
	let seenWith: string | undefined;

	return (snapshot, hidden, now) => {
		const isGap = checkedAt !== undefined && now - checkedAt > GAP_MS;
		const isShown = ({ project }: { project: string }) => !hidden.includes(project);
		const tries = snapshot.tries.filter(isShown);
		const queue = snapshot.queue.filter(isShown);

		checkedAt = now;

		const offFor = factory.offFor(snapshot.factoryOn, isGap, now);
		const silences = silenceOf(snapshot.tries, isGap, now);

		// Until GitHub answered about every project, Up next is not complete. That is also so after the core restarts.
		if (snapshot.github.answeredAt === null) {
			return;
		}

		const problems = [
			...factory.problems(tries, queue, offFor),
			...tries.filter(isWorking).map((aTry) => silentProblem(aTry, silences.get(aTry.id) ?? 0)),
			// The factory counts the day over all projects.
			...limitProblems(snapshot.tries, queue, now),
		];
		const lasting = new Set(problems.map(({ key }) => key));
		const isNews = seenWith === hidden.join("\n");

		seenWith = hidden.join("\n");

		for (const key of told) {
			if (!lasting.has(key)) {
				told.delete(key);
			}
		}

		for (const { key, isDue, ...notification } of problems) {
			if (isDue && !told.has(key)) {
				told.add(key);

				if (isNews) {
					notify(notification);
				}
			}
		}
	};
}

function watchFactory() {
	// Null while it is on. One that was off when Mira opened may have been for days.
	let offSince: number | null = Number.NEGATIVE_INFINITY;
	let hasCutShort = false;
	let interrupted = new Set<string>();

	function offFor(factoryOn: boolean, isGap: boolean, now: number): number | null {
		if (factoryOn) {
			offSince = null;
		} else if (offSince === null || isGap) {
			offSince = now;
		}

		return offSince === null ? null : now - offSince;
	}

	function problems(tries: Try[], queue: Facts["queue"], off: number | null): Problem[] {
		const cut = tries.filter(({ state, needsYou }) => state === "interrupted" && needsYou);

		if (off === null) {
			interrupted = new Set(cut.map(({ id }) => id));
			hasCutShort = false;

			return [];
		}

		// The notification about that task already says that the factory stopped.
		hasCutShort ||= cut.some(({ id }) => !interrupted.has(id));

		return queue.length === 0 || hasCutShort
			? []
			: [
					{
						key: "off",
						isDue: off >= OFF_AFTER_MS,
						title: "The factory is off",
						body: waitText(queue.length),
					},
				];
	}

	return { offFor, problems };
}

const isWorking = ({ state }: Try) => state === "working";

// How long each agent at work has been silent, by try. Only while Mira watched, or before it opened.
function watchSilence() {
	const pausedAt = new Map<string, number>();
	let watchedSince = Number.NEGATIVE_INFINITY;

	// O(n) in tries, every second: a few hundred.
	return (tries: Try[], isGap: boolean, now: number): Map<string, number> => {
		if (isGap) {
			watchedSince = now;
		}

		// The usage limit pauses all tasks of a factory, but only the log of the one that hit it says so.
		for (const { project, state } of tries) {
			if (state === "paused") {
				pausedAt.set(project, now);
			}
		}

		return new Map(
			tries.filter(isWorking).map((aTry) => {
				const paused = pausedAt.get(aTry.project) ?? watchedSince;
				const since = Math.max(Date.parse(endOf(aTry)), watchedSince, paused);

				return [aTry.id, now - since] as const;
			}),
		);
	};
}

function silentProblem(aTry: Try, silence: number): Problem {
	const { id, project } = aTry;
	const title = titleOf(aTry);

	return {
		// A sign of life ends the silence, so the next one is another problem.
		key: `silent ${id} ${endOf(aTry)}`,
		isDue: silence >= SILENT_AFTER_MS,
		title: `An agent has been silent for ${duration(silence)}`,
		body: `${title}, in ${projectName(project)}`,
		extra: { key: keyOf(aTry), project, title },
	};
}

// `tries` are of all projects. Projects with the same limit reach it together, which is one problem.
function limitProblems(tries: Try[], queue: Facts["queue"], now: number): Problem[] {
	if (queue.length === 0) {
		return [];
	}

	const spent = costOn(tries, now);
	const started = startedOn(tries, now);
	const reached = new Map<string, string[]>();

	for (const { project } of queue) {
		const limits = dailyLimits(tries, project);

		if (limits !== undefined && spent >= limits.usd) {
			const title = `The day's spending reached the ${usd(limits.usd)} limit`;

			reached.set(title, [...(reached.get(title) ?? []), project]);
		}

		if (limits !== undefined && started >= limits.tries) {
			const title = `The day's tries reached the limit of ${limits.tries}`;

			reached.set(title, [...(reached.get(title) ?? []), project]);
		}
	}

	return [...reached].map(([title, projects]) => {
		const names = [...new Set(projects)].map(projectName).join(", ");

		return { key: title, isDue: true, title, body: `${waitText(projects.length)}, in ${names}` };
	});
}

const waitText = (count: number) =>
	count === 1 ? "1 issue waits in Up next" : `${count} issues wait in Up next`;
