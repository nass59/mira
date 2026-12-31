import type { Try } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { totalCost } from "@mira/core/costs";
import { DAYS_SHOWN } from "@mira/core/periods";
import type { Task } from "@mira/core/tasks";
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { useState } from "react";
import { recentOf } from "./cost-days.ts";
import { Costs } from "./costs.tsx";
import { CrashGuard } from "./crash-guard.tsx";
import { dayName } from "./format.ts";
import { Group, Line, TaskLine, WaitingRow } from "./list-rows.tsx";
import { Panes } from "./panes.tsx";
import { Results } from "./results.tsx";
import { titleOf } from "./task-button.tsx";
import { TaskPage, TITLE } from "./task-story.tsx";
import { FILTERS, type Filter, isFilter } from "./history-filters.ts";
import { amountText, sinceOf } from "./task-view.ts";

type Props = {
	// The key of the task to start on, in place of the costs.
	start?: string | undefined;
	core: Handshake | undefined;
	tries: Try[];
	tasks: Task[];
	colours: ReadonlyMap<string, string>;
	now: number;
};

// Not a task's key: those are `owner/repo#issue`.
const COSTS = "costs";
const RESULTS = "results";
const VIEW_NAMES = { [COSTS]: "Costs", [RESULTS]: "Results" };

export function History({ start, core, tries, tasks, colours, now }: Props) {
	const [chosen, setChosen] = useState({ key: start ?? COSTS, isReading: start !== undefined });
	const [filter, setFilter] = useState<Filter>("all");
	const listed = tasks.filter(FILTERS[filter].matches);
	const task = tasks.find(({ key }) => key === chosen.key);
	// A chosen task may have left with its project.
	const view = chosen.key === RESULTS ? RESULTS : COSTS;
	const opened = task?.key ?? view;

	// Only a new filter closes a task: one that you merge while you read it stays open.
	function choose(next: Filter) {
		setFilter(next);

		if (task !== undefined && !FILTERS[next].matches(task)) {
			setChosen({ key: COSTS, isReading: false });
		}
	}

	return (
		<Panes
			opened={opened}
			isReading={chosen.isReading && opened === chosen.key}
			onOpen={(key, isReading) => setChosen({ key, isReading })}
			label={task === undefined ? VIEW_NAMES[view] : "Opened task"}
			list={(onOpen) => (
				<>
					<h1 className="px-2.5 pt-3 pb-3.5 text-2xl font-semibold tracking-[-0.02em]">History</h1>
					<ul>
						<Line
							icon="costs"
							title="Costs"
							spoken={`in the last ${DAYS_SHOWN} days`}
							aside={amountText(totalCost(recentOf(tries, now)))}
							row={COSTS}
							isOpened={opened === COSTS}
							onOpen={() => onOpen(COSTS)}
						/>
						<Line
							icon="results"
							title="Results"
							spoken={`of the last ${DAYS_SHOWN} days`}
							row={RESULTS}
							isOpened={opened === RESULTS}
							onOpen={() => onOpen(RESULTS)}
						/>
					</ul>
					<Filters filter={filter} onFilter={choose} />
					{listed.length === 0 ? (
						<p className="px-2.5 pt-3.5 text-soft">{FILTERS[filter].none}</p>
					) : null}
					<Days tasks={listed} colours={colours} now={now} opened={opened} onOpen={onOpen} />
				</>
			)}
		>
			{(onOpen) => {
				if (task === undefined) {
					return view === RESULTS ? (
						<Results tasks={tasks} now={now} onOpen={onOpen} />
					) : (
						<Costs tries={tries} colours={colours} now={now} />
					);
				}

				return (
					<CrashGuard heading={<h1>This task hit a problem</h1>}>
						<TaskPage
							core={core}
							task={task}
							tasks={tasks}
							onOpen={onOpen}
							colour={colours.get(task.project)}
							now={now}
							heading={
								<h1 className={TITLE} dir="auto">
									{titleOf(task)}
								</h1>
							}
						/>
					</CrashGuard>
				);
			}}
		</Panes>
	);
}

type FiltersProps = { filter: Filter; onFilter: (filter: Filter) => void };

function Filters({ filter, onFilter }: FiltersProps) {
	return (
		<SegmentedControl
			aria-label="Tasks to show"
			className="mt-3 flex"
			value={filter}
			onValueChange={(value) => {
				if (isFilter(value)) {
					onFilter(value);
				}
			}}
		>
			<SegmentedControlIndicator />
			{Object.entries(FILTERS).map(([value, { label }]) => (
				<SegmentedControlItem key={value} value={value}>
					{label}
				</SegmentedControlItem>
			))}
		</SegmentedControl>
	);
}

type DaysProps = Pick<Props, "tasks" | "colours" | "now"> & {
	opened: string;
	onOpen: (key: string) => void;
};

// Newest first, by the day the latest try started.
// ponytail: every task is a row in the page; show a month at a time once there are more than a few hundred.
function Days({ tasks, colours, now, opened, onOpen }: DaysProps) {
	const days = new Map<string, Task[]>();

	for (const task of [...tasks].reverse()) {
		const day = new Date(task.latest.startedAt).toDateString();
		const started = days.get(day) ?? [];

		started.push(task);
		days.set(day, started);
	}

	return [...days].map(([day, started]) => (
		<Group key={day} name={dayName(day, now)} count={started.length} isOpen>
			{started.map((task) => {
				const row = {
					task,
					now,
					row: task.key,
					isOpened: task.key === opened,
					onOpen: () => onOpen(task.key),
				};

				return task.latest.needsYou ? (
					<WaitingRow key={task.key} colour={colours.get(task.project)} {...row} />
				) : (
					<TaskLine key={task.key} since={sinceOf(task.latest)} {...row} />
				);
			})}
		</Group>
	));
}
