import type { Try } from "@mira/contract/api";
import { type Task, tasksOf } from "@mira/core/tasks";
import { CostBars } from "./cost-bars.tsx";
import { clock, dayName, duration, projectName } from "./format.ts";
import { TaskRow } from "./task-row.tsx";
import { amountText, type Cost, costBy, stageName, totalCost } from "./task-view.ts";

type Props = { tries: Try[]; now: number; onOpen: (key: string) => void };

const DAYS_SHOWN = 14;

const dayOf = (at: string) => new Date(at).toDateString();

// Running tries are here too, so the totals agree with "Spent today" in the sidebar.
export function History({ tries, now, onOpen }: Props) {
	const tasks = tasksOf(tries);
	const total = totalCost(tries);

	return (
		<>
			<header className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h1>{headline(tasks.length, total)}</h1>
				<p className="text-soft">{unknownText(total.unknown)}</p>
			</header>
			{tasks.length === 0 ? (
				<p className="rounded-lg border border-line bg-panel px-5 py-7 text-center text-soft">
					Tasks appear here once the factory starts them.
				</p>
			) : (
				<div className="grid grid-cols-1 gap-x-7 split:grid-cols-[minmax(0,1fr)_288px] split:grid-rows-[max-content_1fr]">
					<Costs tries={tries} now={now} />
					<Days tasks={tasks} now={now} onOpen={onOpen} />
				</div>
			)}
		</>
	);
}

function headline(count: number, total: Cost): string {
	if (count === 0) {
		return "No task yet";
	}

	return `${count === 1 ? "1 task" : `${count} tasks`}, ${amountText(total)}`;
}

function unknownText(steps: number): string {
	if (steps === 0) {
		return "";
	}

	return `The cost of ${steps === 1 ? "1 step" : `${steps} steps`} was never logged`;
}

function Costs({ tries, now }: Omit<Props, "onOpen">) {
	const projects = costBy(tries, (_, { project }) => project);
	const stages = costBy(tries, (step) => step.stage);
	// A step counts on the day it ended, as in "Spent today".
	const days = costBy(tries, (step) => dayOf(step.endedAt ?? step.startedAt));

	projects.sort((a, b) => b.usd - a.usd);
	stages.sort((a, b) => b.usd - a.usd);
	days.sort((a, b) => Date.parse(b.key) - Date.parse(a.key));

	return (
		<div className="split:col-start-2 split:row-span-2 split:row-start-1 split:[&>:first-child>h2]:mt-0">
			<section aria-labelledby="by-project">
				<h2 id="by-project" className="mt-3.5 mb-2.5">
					Cost by project
				</h2>
				<CostBars costs={projects} nameOf={projectName} />
			</section>
			<section aria-labelledby="by-step">
				<h2 id="by-step" className="mt-3.5 mb-2.5">
					Cost by step
				</h2>
				<CostBars costs={stages} nameOf={stageName} />
			</section>
			<section aria-labelledby="by-day">
				<h2 id="by-day" className="mt-3.5 mb-2.5">
					Cost by day
					{days.length > DAYS_SHOWN ? (
						<span className="text-soft"> latest {DAYS_SHOWN}</span>
					) : null}
				</h2>
				<CostBars costs={days.slice(0, DAYS_SHOWN)} nameOf={(day) => dayName(day, now)} />
			</section>
		</div>
	);
}

// ponytail: every task is a row in the page; show a month at a time once there are more than a few hundred.
function Days({ tasks, now, onOpen }: Omit<Props, "tries"> & { tasks: Task[] }) {
	const days = new Map<string, Task[]>();

	for (const task of [...tasks].reverse()) {
		const day = dayOf(task.latest.startedAt);

		days.set(day, [...(days.get(day) ?? []), task]);
	}

	return (
		<div className="split:[&>:first-child>h2]:mt-0">
			{[...days].map(([day, started]) => (
				<section key={day} aria-label={dayName(day, now)}>
					<h2 className="mt-3.5 mb-2.5">
						{dayName(day, now)} <span className="text-soft">{started.length}</span>
					</h2>
					<ul className="rounded-lg border border-line bg-panel">
						{started.map((task) => (
							<TaskRow key={task.key} task={task} when={whenOf(task.latest)} onOpen={onOpen} />
						))}
					</ul>
				</section>
			))}
		</div>
	);
}

function whenOf({ startedAt, endedAt }: Try): string {
	const started = `started ${clock(startedAt)}`;

	return endedAt === null
		? started
		: `${duration(Date.parse(endedAt) - Date.parse(startedAt))}, ${started}`;
}
