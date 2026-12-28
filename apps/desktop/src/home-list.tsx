import type { QueuedIssue, Snapshot } from "@mira/contract/api";
import { keyOf, type Task } from "@mira/core/tasks";
import type { ReactNode } from "react";
import { CopyCommand } from "./copy-command.tsx";
import { duration, projectName } from "./format.ts";
import { type Icon, StateIcon } from "./state-icon.tsx";
import { freshnessOf, lastChecked } from "./status-line.tsx";
import { titleOf } from "./task-button.tsx";
import { finishedAt, isRunning, RESULTS, waitsSince } from "./task-view.ts";

export type Groups = { waiting: Task[]; running: Task[]; queue: QueuedIssue[]; finished: Task[] };

const FINISHED_SHOWN = 10;

// Every task is in one group at most: a finished one that starts again is only in Up next.
export function groupsOf(tasks: Task[], queue: QueuedIssue[]): Groups {
	const queued = new Set(queue.map(keyOf));
	const waiting = tasks.filter(({ latest }) => latest.needsYou);
	const others = tasks.filter(({ latest }) => !latest.needsYou);
	const isGoing = ({ latest }: Task) => isRunning(latest) || latest.state === "ci";

	return {
		waiting: waiting.sort((a, b) => waitsSince(a.latest) - waitsSince(b.latest)),
		running: others.filter(isGoing),
		queue,
		finished: others
			.filter((task) => !isGoing(task) && !queued.has(task.key))
			.sort((a, b) => finishedAt(b.latest) - finishedAt(a.latest))
			.slice(0, FINISHED_SHOWN),
	};
}

type Props = {
	groups: Groups;
	snapshot: Omit<Snapshot, "tries">;
	colours: ReadonlyMap<string, string>;
	now: number;
	// The key of the row shown beside the list.
	opened: string | undefined;
	onOpen: (key: string) => void;
};

export function HomeList({ groups, snapshot, colours, now, opened, onOpen }: Props) {
	const { waiting, running, queue, finished } = groups;
	const { factoryOn, unread } = snapshot;
	const isClear = waiting.length === 0;
	const rowOf = (key: string) => ({ isOpened: key === opened, onOpen: () => onOpen(key) });

	return (
		<>
			<Hero waiting={waiting} github={snapshot.github} now={now} />
			{isClear ? null : (
				<section aria-label="Waiting for you">
					<ul>
						{waiting.map((task) => (
							<WaitingRow
								key={task.key}
								task={task}
								colour={colours.get(task.project)}
								now={now}
								{...rowOf(task.key)}
							/>
						))}
					</ul>
				</section>
			)}
			<Group name="Running" count={running.length} isOpen>
				{running.map((task) => (
					<TaskLine
						key={task.key}
						task={task}
						since={Date.parse(task.latest.startedAt)}
						now={now}
						{...rowOf(task.key)}
					/>
				))}
			</Group>
			<Group
				name="Up next"
				count={queue.length}
				isOpen={isClear || !factoryOn}
				note={factoryOn ? null : <FactoryOff count={queue.length} />}
			>
				{queue.map((issue) => (
					<Line
						key={keyOf(issue)}
						icon="queued"
						title={issue.title}
						spoken={projectName(issue.project)}
						{...rowOf(keyOf(issue))}
					/>
				))}
			</Group>
			<Group name="Recently finished" count={finished.length} isOpen={isClear}>
				{finished.map((task) => (
					<TaskLine
						key={task.key}
						task={task}
						since={finishedAt(task.latest)}
						now={now}
						{...rowOf(task.key)}
					/>
				))}
			</Group>
			{unread.length === 0 ? null : (
				<p className="muted unread">Nothing from GitHub for {unread.join(", ")}</p>
			)}
		</>
	);
}

type HeroProps = { waiting: Task[]; github: Snapshot["github"]; now: number };

// Whether anything needs you, readable from across the room. It has a colour only while that is certain.
function Hero({ waiting, github, now }: HeroProps) {
	const freshness = freshnessOf(github, now);
	const isSilent = freshness === "silent";
	const [first] = waiting;

	if (first !== undefined) {
		return (
			<header className="hero" data-tone={isSilent ? undefined : "you"}>
				<h1>
					<b>{waiting.length}</b> {waiting.length === 1 ? "thing needs you" : "things need you"}
				</h1>
				<p>
					{isSilent
						? `Can't check GitHub. ${lastChecked(github, now)}`
						: `Waiting for up to ${duration(now - waitsSince(first.latest))}`}
				</p>
			</header>
		);
	}

	const { title, text } = {
		none: { title: "No task yet", text: "No task has run yet." },
		checking: { title: "Checking GitHub…", text: "What needs you shows here." },
		fresh: { title: "All clear", text: "Nothing needs you." },
		silent: { title: "Can't check GitHub", text: lastChecked(github, now) },
	}[freshness];

	return (
		<header className="hero" data-tone={freshness === "fresh" ? "ok" : undefined}>
			<h1>{title}</h1>
			<p>{text}</p>
		</header>
	);
}

type GroupProps = {
	name: string;
	count: number;
	isOpen: boolean;
	note?: ReactNode;
	children: ReactNode;
};

// The browser keeps what you fold or unfold, until `isOpen` changes.
function Group({ name, count, isOpen, note, children }: GroupProps) {
	return count === 0 ? null : (
		<details className="group" open={isOpen}>
			<summary>
				{name} <span>{count}</span>
			</summary>
			{note}
			<ul>{children}</ul>
		</details>
	);
}

function FactoryOff({ count }: { count: number }) {
	return (
		<div className="note">
			<p>The factory is off, so {count === 1 ? "this issue" : "these issues"} won't start.</p>
			<CopyCommand command="factory dev" />
		</div>
	);
}

type RowProps = { isOpened: boolean; onOpen: () => void };

type WaitingRowProps = RowProps & { task: Task; colour: string | undefined; now: number };

function WaitingRow({ task, colour = "project-other", now, isOpened, onOpen }: WaitingRowProps) {
	const { label, tone } = RESULTS[task.latest.state];

	return (
		<li>
			<button type="button" className="row" aria-current={isOpened || undefined} onClick={onOpen}>
				<StateIcon of={task.latest.state} tone={tone} isSolid />
				<span className="title">{titleOf(task)}</span>{" "}
				<span className="under">
					<span className="place">
						<span className="swatch" style={{ background: `var(--${colour})` }} />
						{projectName(task.project)}
					</span>{" "}
					<span>{label}</span>
				</span>{" "}
				<span className="age">
					<span className="spoken">for </span>
					{duration(now - waitsSince(task.latest))}
				</span>
			</button>
		</li>
	);
}

type TaskLineProps = RowProps & { task: Task; since: number; now: number };

function TaskLine({ task, since, now, ...row }: TaskLineProps) {
	const { label, tone } = RESULTS[task.latest.state];

	return (
		<Line
			icon={task.latest.state}
			tone={tone}
			title={titleOf(task)}
			spoken={`${label}, ${projectName(task.project)}`}
			age={duration(now - since)}
			{...row}
		/>
	);
}

type LineProps = RowProps & {
	icon: Icon;
	tone?: string;
	title: string;
	// What the icon and the group only show.
	spoken: string;
	age?: string;
};

function Line({ icon, tone, title, spoken, age, isOpened, onOpen }: LineProps) {
	return (
		<li>
			<button
				type="button"
				className="row line-row"
				aria-current={isOpened || undefined}
				onClick={onOpen}
			>
				<StateIcon of={icon} tone={tone} />
				<span className="title cut">{title}</span> <span className="spoken">{spoken}</span>{" "}
				<span className="age">{age}</span>
			</button>
		</li>
	);
}
