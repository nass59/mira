import type { Task } from "@mira/contract/api";
import { duration, projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import {
	costText,
	isRunning,
	liveOf,
	type Station,
	type StationState,
	stationsOf,
	timesSentBack,
} from "./task-view.ts";

export function TaskCard({ task, now }: { task: Task; now: number }) {
	const skills = task.steps.at(-1)?.skills ?? [];

	return (
		<article
			className="panel task"
			aria-label={task.title ?? `${task.project} issue ${task.issue}`}
		>
			<header>
				<p className="muted">
					<span>{projectName(task.project)}</span>
					<IssueLink task={task} />
					<PullRequestLink task={task} />
					<span className="so-far">
						{isRunning(task) ? `${duration(now - Date.parse(task.startedAt))}, ` : null}
						{costText(task)}
					</span>
				</p>
				<h2>{task.title ?? `Issue #${task.issue}`}</h2>
			</header>
			<StepLine task={task} now={now} />
			<LiveRow task={task} now={now} />
			{skills.length === 0 ? null : (
				<p className="muted skills">
					Skills opened <strong>{skills.join(", ")}</strong>
				</p>
			)}
		</article>
	);
}

function LiveRow({ task, now }: { task: Task; now: number }) {
	const { tone, label, detail, age } = liveOf(task, now);

	return (
		<p className="live" data-tone={tone}>
			<strong>{label}</strong>
			{detail === "" ? null : <span className="cut detail">{detail}</span>}
			<span className="age">{age}</span>
		</p>
	);
}

function StepLine({ task, now }: { task: Task; now: number }) {
	const stations = stationsOf(task, now);
	const sentBack = timesSentBack(task);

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
