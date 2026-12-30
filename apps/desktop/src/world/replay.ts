import type { Try } from "@mira/contract/api";
import { DAY_MS } from "@mira/core/moment";
import { isRunning } from "@mira/core/tasks";
import { useEffect, useState } from "react";
import { endOf } from "../task-view.ts";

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

const isRecent = (at: string | null, now: number) =>
	at !== null && Date.parse(at) <= now && Date.parse(at) > now - DAY_MS;

// When each try of the last 24 hours ran.
export function spansOf(tries: Try[], now: number): Span[] {
	return tries
		.map((aTry) => ({
			id: aTry.id,
			project: aTry.project,
			start: Math.max(now - DAY_MS, Date.parse(aTry.startedAt)),
			end: isRunning(aTry) ? now : Date.parse(endOf(aTry)),
			mergedAt:
				aTry.state === "merged" && isRecent(aTry.decidedAt, now)
					? Date.parse(aTry.decidedAt ?? "")
					: null,
		}))
		.filter(({ end, mergedAt }) => end > now - DAY_MS || mergedAt !== null);
}

// Just before the first event, which may be a merge: of a try that ran earlier.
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
