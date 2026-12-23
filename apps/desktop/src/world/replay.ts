import type { Task } from "@mira/contract/api";
import { DAY_MS } from "@mira/core/moment";
import { useEffect, useState } from "react";
import { isRunning } from "../task-view.ts";
import { isRecent } from "./scene.ts";

const TICK_MS = 100;
// How long a full day takes.
const REPLAY_MS = 40_000;
// Hours without work are skipped, up to just before the next event.
const LEAD_MS = 20_000;

export type Span = {
	id: string;
	project: string;
	start: number;
	end: number;
	mergedAt: number | null;
};

// When each task of the last 24 hours ran.
export function spansOf(tasks: Task[], now: number): Span[] {
	return tasks
		.map((task) => ({
			id: task.id,
			project: task.project,
			start: Math.max(now - DAY_MS, Date.parse(task.startedAt)),
			end: endOf(task, now),
			mergedAt:
				task.state === "merged" && isRecent(task.decidedAt, now)
					? Date.parse(task.decidedAt ?? "")
					: null,
		}))
		.filter(({ end, mergedAt }) => end > now - DAY_MS || mergedAt !== null);
}

// An interrupted task has no end: it ran until its last sign of life.
function endOf(task: Task, now: number): number {
	if (isRunning(task)) {
		return now;
	}

	const step = task.steps.at(-1);

	return Date.parse(
		task.endedAt ?? step?.endedAt ?? step?.lastAction?.at ?? step?.startedAt ?? task.startedAt,
	);
}

// Just before the first event, which may be a merge: of a task that ran earlier.
export function startOf(spans: Span[], now: number): number {
	const events = spans.map(({ start, end, mergedAt }) => (end < start ? mergedAt : null) ?? start);

	return Math.min(now, ...events) - 60_000;
}

// The moment one tick later.
export function nextMoment(spans: Span[], moment: number, now: number): number {
	const busy = spans.reduce((total, { start, end }) => total + Math.max(0, end - start), 0);
	const next = moment + Math.max(1_000, (busy / REPLAY_MS) * TICK_MS);

	if (spans.some(({ start, end }) => start <= moment && moment < end)) {
		return next;
	}

	const upcoming = spans
		.flatMap(({ start, mergedAt }) => [start, mergedAt ?? now])
		.filter((event) => event > moment);

	return Math.max(next, Math.min(now, ...upcoming) - LEAD_MS);
}

export type Replay = {
	// Null while live.
	moment: number | null;
	isPlaying: boolean;
	goTo: (moment: number) => void;
	toggle: () => void;
	live: () => void;
};

export function useReplay(spans: Span[], now: number): Replay {
	const [moment, setMoment] = useState<number | null>(null);
	const [isPlaying, setPlaying] = useState(false);

	function goTo(next: number) {
		setMoment(next >= now - 2_000 ? null : next);
	}

	useEffect(() => {
		if (!isPlaying) {
			return;
		}

		if (moment === null) {
			setPlaying(false);

			return;
		}

		const timer = setTimeout(() => goTo(nextMoment(spans, moment, now)), TICK_MS);

		return () => clearTimeout(timer);
		// The clock and new logs arrive while a tick waits; restarting it for them would slow the replay.
	}, [isPlaying, moment]);

	return {
		moment,
		isPlaying,
		goTo: (next) => {
			setPlaying(false);
			goTo(next);
		},
		toggle: () => {
			setMoment(moment ?? startOf(spans, now));
			setPlaying(!isPlaying);
		},
		live: () => {
			setPlaying(false);
			setMoment(null);
		},
	};
}
