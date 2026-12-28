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
			<header className="screen-header">
				<h1>{headline(tasks.length, total)}</h1>
				<p className="muted">{unknownText(total.unknown)}</p>
			</header>
			{tasks.length === 0 ? (
				<p className="panel empty">Tasks appear here once the factory starts them.</p>
			) : (
				<div className="columns">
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
		<div className="needs facts">
			<section aria-labelledby="by-project">
				<h2 id="by-project">Cost by project</h2>
				<CostBars costs={projects} nameOf={projectName} />
			</section>
			<section aria-labelledby="by-step">
				<h2 id="by-step">Cost by step</h2>
				<CostBars costs={stages} nameOf={stageName} />
			</section>
			<section aria-labelledby="by-day">
				<h2 id="by-day">
					Cost by day
					{days.length > DAYS_SHOWN ? <span className="muted"> latest {DAYS_SHOWN}</span> : null}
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
		<div>
			{[...days].map(([day, started]) => (
				<section key={day} className="day" aria-label={dayName(day, now)}>
					<h2>
						{dayName(day, now)} <span className="muted">{started.length}</span>
					</h2>
					<ul className="panel rows">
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
