import type { QueuedIssue, Snapshot } from "@mira/contract/api";
import { keyOf, type Task } from "@mira/core/tasks";
import type { ReactNode } from "react";
import { CopyCommand } from "./copy-command.tsx";
import { duration, projectName } from "./format.ts";
import { type Icon, StateIcon } from "./state-icon.tsx";
import { freshnessOf, lastChecked } from "./status-line.tsx";
import { Swatch } from "./swatch.tsx";
import { titleOf } from "./task-button.tsx";
import { finishedAt, isRunning, RESULTS, waitsSince } from "./task-view.ts";
import type { Tone } from "./tones.ts";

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
				<p className="px-2.5 pt-3.5 text-xs wrap-anywhere text-soft">
					Nothing from GitHub for {unread.join(", ")}
				</p>
			)}
		</>
	);
}

// Without a tone, it is not sure.
const HERO =
	"mb-2 rounded-lg bg-unsure px-4.5 pt-3.5 pb-4 inset-ring inset-ring-line data-tone:bg-rings data-tone:text-on-you data-tone:inset-ring-0 data-[tone=ok]:bg-ok-fill data-[tone=you]:bg-you";
const HERO_TITLE = "text-2xl leading-[1.25] font-semibold tracking-[-0.02em]";

type HeroProps = { waiting: Task[]; github: Snapshot["github"]; now: number };

// Whether anything needs you, readable from across the room. It has a colour only while that is certain.
function Hero({ waiting, github, now }: HeroProps) {
	const freshness = freshnessOf(github, now);
	const isSilent = freshness === "silent";
	const [first] = waiting;

	if (first !== undefined) {
		return (
			<header className={HERO} data-tone={isSilent ? undefined : "you"}>
				<h1 className={HERO_TITLE}>
					<b className="mr-1 text-[54px] leading-none font-medium tracking-[-0.04em]">
						{waiting.length}
					</b>{" "}
					{waiting.length === 1 ? "thing needs you" : "things need you"}
				</h1>
				<p className="mt-1 text-sm">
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
		<header className={HERO} data-tone={freshness === "fresh" ? "ok" : undefined}>
			<h1 className={HERO_TITLE}>{title}</h1>
			<p className="mt-1 text-sm">{text}</p>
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
		<details className="mt-1.5 [section+&]:mt-3.5" open={isOpen}>
			<summary className="flex gap-1.5 rounded-md px-2.5 py-1.75 text-sm font-medium text-soft hover:bg-panel after:ml-auto after:w-3 after:text-center after:content-['›'] [details[open]>&]:after:rotate-90">
				{name} <span>{count}</span>
			</summary>
			{note}
			<ul>{children}</ul>
		</details>
	);
}

function FactoryOff({ count }: { count: number }) {
	return (
		<div className="px-2.5 pt-0.5 pb-2">
			<p>The factory is off, so {count === 1 ? "this issue" : "these issues"} won't start.</p>
			<CopyCommand command="factory dev" />
		</div>
	);
}

const ROW =
	"group relative grid w-full grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2.5 text-start hover:bg-panel aria-[current]:bg-hover";
const AGE = "col-start-3 row-start-1 text-xs text-soft";

type RowProps = { isOpened: boolean; onOpen: () => void };

type WaitingRowProps = RowProps & { task: Task; colour: string | undefined; now: number };

function WaitingRow({ task, colour = "project-other", now, isOpened, onOpen }: WaitingRowProps) {
	const { label, tone } = RESULTS[task.latest.state];

	return (
		<li>
			<button
				type="button"
				className={`${ROW} py-2.5`}
				aria-current={isOpened || undefined}
				onClick={onOpen}
			>
				<StateIcon of={task.latest.state} tone={tone} isSolid />
				<span className="font-[550] wrap-anywhere text-pretty">{titleOf(task)}</span>{" "}
				<span className="col-[2/-1] flex gap-3 text-sm text-soft">
					<span className="inline-flex items-center gap-1.5">
						<Swatch colour={colour} />
						{projectName(task.project)}
					</span>{" "}
					<span>{label}</span>
				</span>{" "}
				<span className={AGE}>
					<span className="sr-only">for </span>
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
	tone?: Tone;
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
				className={`${ROW} py-1.25`}
				aria-current={isOpened || undefined}
				onClick={onOpen}
			>
				<StateIcon of={icon} tone={tone} />
				<span className="min-w-0 truncate text-soft group-aria-[current]:text-ink">
					{title}
				</span>{" "}
				<span className="sr-only">{spoken}</span> <span className={AGE}>{age}</span>
			</button>
		</li>
	);
}
