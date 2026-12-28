import type { Try } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import type { ReactNode } from "react";
import { duration, projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import {
	isRunning,
	liveOf,
	spentOn,
	type Station,
	type StationState,
	stationsOf,
	timesSentBack,
} from "./task-view.ts";

// Its steps are those of the latest try, its cost that of them all.
type Props = { task: Task; now: number; heading: ReactNode };

export function TaskCard({ task, now, heading }: Props) {
	const aTry = task.latest;
	const { model = null, skills = [] } = aTry.steps.at(-1) ?? {};
	const open = aTry.endedAt === null;

	return (
		<article
			className="panel task"
			aria-label={aTry.title ?? `${aTry.project} issue ${aTry.issue}`}
		>
			<header>
				<p className="muted">
					<span>{projectName(aTry.project)}</span>
					<IssueLink of={aTry} />
					<PullRequestLink of={aTry} />
					<span className="so-far">
						{isRunning(aTry) ? `${duration(now - Date.parse(aTry.startedAt))}, ` : null}
						{spentOn(task)}
					</span>
				</p>
				{heading}
			</header>
			<StepLine aTry={aTry} now={now} />
			{open ? <LiveRow aTry={aTry} now={now} /> : null}
			{open && (model !== null || skills.length > 0) ? (
				<p className="muted uses">
					{model === null ? null : (
						<span>
							Model <strong>{model}</strong>
						</span>
					)}
					{skills.length === 0 ? null : (
						<span>
							Skills opened <strong>{skills.join(", ")}</strong>
						</span>
					)}
				</p>
			) : null}
		</article>
	);
}

function LiveRow({ aTry, now }: { aTry: Try; now: number }) {
	const { tone, label, detail, age } = liveOf(aTry, now);

	return (
		<p className="live" data-tone={tone}>
			<strong>{label}</strong>
			{detail === "" ? null : <span className="cut detail">{detail}</span>}
			<span className="age">{age}</span>
		</p>
	);
}

function StepLine({ aTry, now }: { aTry: Try; now: number }) {
	const stations = stationsOf(aTry, now);
	const sentBack = timesSentBack(aTry);

	return (
		<ol
			className="line"
			aria-label="Steps"
			// How many columns the line has is data, not state.
			style={{ gridTemplateColumns: `repeat(${stations.length}, minmax(0, 1fr))` }}
		>
			{stations.map((station, index) => (
				<li key={station.stage} className="station" data-state={station.state}>
					<span className="dot" aria-hidden="true">
						{MARKS[station.state] ?? index + 1}
					</span>
					<span className="name">{station.name}</span>
					<StationNote station={station} />
					{station.stage === "review" && sentBack > 0 ? <SentBack times={sentBack} /> : null}
				</li>
			))}
		</ol>
	);
}

const MARKS: Partial<Record<StationState, string>> = {
	done: "✓",
	again: "↻",
	broken: "!",
	skipped: "–",
};

const SPOKEN: Partial<Record<StationState, string>> = {
	done: "done, ",
	current: "working now, ",
	broken: "ended here, ",
};

function StationNote({ station: { state, note } }: { station: Station }) {
	return (
		<small className="muted">
			<span className="spoken">{SPOKEN[state]}</span>
			{note}
		</small>
	);
}

// Drawn from the review station back over to the one before it.
function SentBack({ times }: { times: number }) {
	return (
		<span className="sent-back">
			<svg viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true">
				<path d="M100 20 C96 -3 4 -3 0 18 M0 18 l-2.2 -7 M0 18 l3.4 -6" />
			</svg>
			<span>{times === 1 ? "sent back once" : `sent back ${times} times`}</span>
		</span>
	);
}
