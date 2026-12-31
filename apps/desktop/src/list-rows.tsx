import type { Lines, OutsideWork } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import type { ReactNode } from "react";
import { count as countText, duration, projectName } from "./format.ts";
import { ciOf, OUTSIDE, standingOf } from "./outside-view.ts";
import { type Icon, StateIcon } from "./state-icon.tsx";
import { Swatch } from "./swatch.tsx";
import { titleOf } from "./task-button.tsx";
import { resultOf, waitsSince } from "./task-view.ts";
import type { Tone } from "./tones.ts";

type GroupProps = {
	name: string;
	count: number;
	isOpen: boolean;
	note?: ReactNode;
	children: ReactNode;
};

// The browser keeps what you fold or unfold, until `isOpen` changes.
export function Group({ name, count, isOpen, note, children }: GroupProps) {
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

export const ROW =
	"group relative grid w-full grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2.5 text-start hover:bg-panel aria-[current]:bg-hover";
const AGE = "col-start-3 row-start-1 text-xs text-soft";

// `row` is its key in the list.
type RowProps = { row: string; isOpened: boolean; onOpen: () => void };

type WaitingRowProps = RowProps & { task: Task; colour: string | undefined; now: number };

export function WaitingRow({ task, now, ...rest }: WaitingRowProps) {
	const { label, tone } = resultOf(task.latest);

	return (
		<TallRow
			icon={task.latest.state}
			tone={tone}
			title={titleOf(task)}
			project={task.project}
			notes={[label]}
			lines={task.latest.lines}
			age={duration(now - waitsSince(task.latest))}
			{...rest}
		/>
	);
}

type OutsideRowProps = RowProps & { work: OutsideWork; colour: string | undefined; now: number };

// One that waits for you.
export function OutsideRow({ work, now, ...rest }: OutsideRowProps) {
	const { label, tone, icon } = standingOf(work);

	return (
		<TallRow
			icon={icon}
			tone={tone}
			title={work.title}
			project={work.project}
			notes={[label, OUTSIDE]}
			lines={work.lines}
			age={duration(now - Date.parse(work.since))}
			{...rest}
		/>
	);
}

type OutsideLineProps = RowProps & { work: OutsideWork; now: number };

// A draft, or one that waits for CI.
export function OutsideLine({ work, now, ...rest }: OutsideLineProps) {
	const { label, tone, icon } = standingOf(work);
	const said = [label, ciOf(work)?.label, OUTSIDE, projectName(work.project)];

	return (
		<Line
			icon={icon}
			tone={tone}
			title={work.title}
			spoken={said.filter(Boolean).join(", ")}
			lines={work.lines}
			aside={duration(now - Date.parse(work.since))}
			{...rest}
		/>
	);
}

type TallRowProps = RowProps & {
	icon: Icon;
	tone: Tone;
	title: string;
	project: string;
	// Its project's.
	colour: string | undefined;
	notes: string[];
	lines: Lines | null;
	age: string;
};

function TallRow({
	icon,
	tone,
	title,
	project,
	colour = "project-other",
	notes,
	lines,
	age,
	row,
	isOpened,
	onOpen,
}: TallRowProps) {
	return (
		<li>
			<button
				type="button"
				className={`${ROW} py-2.5`}
				data-row={row}
				aria-current={isOpened || undefined}
				onClick={onOpen}
			>
				<StateIcon of={icon} tone={tone} isSolid />
				<span className="font-[550] wrap-anywhere text-pretty" dir="auto">
					{title}
				</span>{" "}
				<span className="col-[2/-1] flex flex-wrap gap-x-3 text-sm text-soft">
					<span className="inline-flex items-center gap-1.5">
						<Swatch colour={colour} />
						{projectName(project)}
					</span>{" "}
					{notes.map((note) => (
						<span key={note}>{note} </span>
					))}
					<LineCounts lines={lines} />
				</span>{" "}
				<span className={AGE}>
					<span className="sr-only">for </span>
					{age}
				</span>
			</button>
		</li>
	);
}

// In no colour: green and red say how a task stands.
function LineCounts({ lines }: { lines: Lines | null }) {
	if (lines === null) {
		return null;
	}

	const { added, removed } = lines;

	return (
		<span className="whitespace-nowrap">
			<span aria-hidden="true">
				+{countText(added)} −{countText(removed)}
			</span>
			<span className="sr-only">
				{countText(added)} {added === 1 ? "line" : "lines"} added, {countText(removed)} removed
			</span>
		</span>
	);
}

type TaskLineProps = RowProps & { task: Task; since: number; now: number };

export function TaskLine({ task, since, now, ...rest }: TaskLineProps) {
	const { label, tone } = resultOf(task.latest);

	return (
		<Line
			icon={task.latest.state}
			tone={tone}
			title={titleOf(task)}
			spoken={`${label}, ${projectName(task.project)}`}
			lines={task.latest.lines}
			aside={duration(now - since)}
			{...rest}
		/>
	);
}

type LineProps = RowProps & {
	icon: Icon;
	tone?: Tone;
	title: string;
	// What the icon and the group only show.
	spoken: string;
	// Of its open pull request.
	lines?: Lines | null;
	// Its age, or what else sets it apart.
	aside?: string | undefined;
};

export function Line({
	icon,
	tone,
	title,
	spoken,
	lines = null,
	aside,
	row,
	isOpened,
	onOpen,
}: LineProps) {
	return (
		<li>
			<button
				type="button"
				className={`${ROW} py-1.25`}
				data-row={row}
				aria-current={isOpened || undefined}
				onClick={onOpen}
			>
				<StateIcon of={icon} tone={tone} />
				<span className="min-w-0 truncate text-soft group-aria-[current]:text-ink" dir="auto">
					{title}
				</span>{" "}
				<span className="sr-only">{spoken}</span>{" "}
				<span className={`${AGE} flex gap-x-3`}>
					<LineCounts lines={lines} /> <span>{aside}</span>
				</span>
			</button>
		</li>
	);
}
