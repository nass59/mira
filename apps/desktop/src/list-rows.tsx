import type { Task } from "@mira/core/tasks";
import type { ReactNode } from "react";
import { duration, projectName } from "./format.ts";
import { type Icon, StateIcon } from "./state-icon.tsx";
import { Swatch } from "./swatch.tsx";
import { titleOf } from "./task-button.tsx";
import { RESULTS, waitsSince } from "./task-view.ts";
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

const ROW =
	"group relative grid w-full grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2.5 text-start hover:bg-panel aria-[current]:bg-hover";
const AGE = "col-start-3 row-start-1 text-xs text-soft";

// `row` is its key in the list.
type RowProps = { row: string; isOpened: boolean; onOpen: () => void };

type WaitingRowProps = RowProps & { task: Task; colour: string | undefined; now: number };

export function WaitingRow({
	task,
	colour = "project-other",
	now,
	row,
	isOpened,
	onOpen,
}: WaitingRowProps) {
	const { label, tone } = RESULTS[task.latest.state];

	return (
		<li>
			<button
				type="button"
				className={`${ROW} py-2.5`}
				data-row={row}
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

export function TaskLine({ task, since, now, ...rest }: TaskLineProps) {
	const { label, tone } = RESULTS[task.latest.state];

	return (
		<Line
			icon={task.latest.state}
			tone={tone}
			title={titleOf(task)}
			spoken={`${label}, ${projectName(task.project)}`}
			age={duration(now - since)}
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
	age?: string;
};

export function Line({ icon, tone, title, spoken, age, row, isOpened, onOpen }: LineProps) {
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
				<span className="min-w-0 truncate text-soft group-aria-[current]:text-ink">
					{title}
				</span>{" "}
				<span className="sr-only">{spoken}</span> <span className={AGE}>{age}</span>
			</button>
		</li>
	);
}
