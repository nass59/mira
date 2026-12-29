import type { OutsideWork, Snapshot, Try } from "@mira/contract/api";
import { keyOf } from "@mira/core/tasks";
import { clock, isSameDay } from "./format.ts";
import { outsideKey, waitsForYou } from "./outside-view.ts";

// `key` is that of the task or outside work, `ask` what it asked of you then. Without a time, `until` is null: it sleeps
// until it asks something else.
export type Snooze = { key: string; until: number | null; ask: string };

// A draft whose CI failed asks again when a later commit fails too, or when it is ready for review. GitHub does not
// date a failure, so `ciFailedAt` is null for one only GitHub knows.
export const askOf = ({ id, state, ciFailedAt }: Try) =>
	state === "ci_failed" && ciFailedAt !== null ? `${id} ${state} ${ciFailedAt}` : `${id} ${state}`;

export const outsideAskOf = (work: OutsideWork) => `${outsideKey(work)} ${work.state}`;

export const isOver = ({ until }: Snooze, now: number) => until !== null && until <= now;

// The keys of what is still snoozed.
export const asleepOf = (snoozes: Snooze[], now: number): ReadonlySet<string> =>
	new Set(snoozes.filter((snooze) => !isOver(snooze, now)).map(({ key }) => key));

// Which snoozes go on, and the keys of what waits for you again because its time is over. The others ended without a
// word: they ask something else, which has its own notification, or nothing any more.
// O(n) in tries, a few thousand at most, for each new snapshot.
export function settle(
	snoozes: Snooze[],
	{ tries, outside, github }: Pick<Snapshot, "tries" | "outside" | "github">,
	now: number,
): { kept: Snooze[]; woken: ReadonlySet<string> } {
	const asks = new Map([
		...tries.filter(({ needsYou }) => needsYou).map((aTry) => [keyOf(aTry), askOf(aTry)] as const),
		...outside.filter(waitsForYou).map((work) => [outsideKey(work), outsideAskOf(work)] as const),
	]);
	const kept: Snooze[] = [];
	const woken = new Set<string>();

	for (const snooze of snoozes) {
		const { key } = snooze;
		const ask = asks.get(key);
		// Until GitHub answers, what waits is a guess, and what is missing may still come.
		const isGuess =
			github.unanswered.some((project) => key.startsWith(`${project}#`)) ||
			(ask === undefined && github.answeredAt === null);

		if (isGuess || (ask === snooze.ask && !isOver(snooze, now))) {
			kept.push(snooze);
		} else if (ask !== undefined && isOver(snooze, now)) {
			woken.add(key);
		}
	}

	return { kept, woken };
}

const MORNING = 9;
const MONDAY = 1;

function morningIn(days: number, now: number): number {
	const day = new Date(now);

	return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, MORNING).getTime();
}

export const tomorrow = (now: number) => morningIn(1, now);

// On a Monday, the next one.
export const nextMonday = (now: number) =>
	morningIn((MONDAY + 7 - new Date(now).getDay()) % 7 || 7, now);

// Until 09:00 today, until Mon 09:00 on another day: no snooze is longer than a week.
export function untilText({ until }: Snooze, now: number): string {
	if (until === null) {
		return "until it changes";
	}

	const day = new Date(until).toLocaleDateString("en-GB", { weekday: "short" });

	return isSameDay(until, now) ? `until ${clock(until)}` : `until ${day} ${clock(until)}`;
}

// One per line, as "owner/repo#12 <time, or never> <what it asked>".
export const writeSnoozes = (snoozes: Snooze[]) =>
	snoozes.map(({ key, until, ask }) => `${key} ${until ?? "never"} ${ask}`).join("\n");

export const readSnoozes = (stored: string): Snooze[] =>
	stored.split("\n").flatMap((line) => {
		const [, key, end, ask] = /^(\S+) (\d+|never) (.+)$/.exec(line) ?? [];

		return key && ask ? [{ key, until: end === "never" ? null : Number(end), ask }] : [];
	});
