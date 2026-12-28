import type { Snapshot } from "@mira/contract/api";
import { type Task, tasksOf } from "@mira/core/tasks";
import { clock, duration, isSameDay } from "./format.ts";
import { freshnessOf } from "./status-line.tsx";
import { UpNext, WaitingForYou } from "./needs-you.tsx";
import { TaskButton } from "./task-button.tsx";
import { TaskCard } from "./task-card.tsx";
import { TaskRow } from "./task-row.tsx";
import { isRunning, spentOn } from "./task-view.ts";

type Props = { snapshot: Snapshot; now: number; onOpen: (key: string) => void };

type ListProps = { tasks: Task[]; now: number; onOpen: (key: string) => void };

export function Now({ snapshot: { tries, queue, unread, github, factoryOn }, now, onOpen }: Props) {
	const tasks = tasksOf(tries);

	return (
		<>
			<header className="screen-header">
				<h1>{headline(tasks)}</h1>
				<p className="muted">{today(now)}</p>
			</header>
			<div className="columns">
				<Open tasks={tasks} now={now} onOpen={onOpen} />
				<div className="needs">
					<WaitingForYou tasks={tasks} github={github} now={now} onOpen={onOpen} />
					<UpNext
						queue={queue}
						factoryOn={factoryOn}
						unread={unread}
						isFresh={freshnessOf(github, now) === "fresh"}
						allUnread={unread.length > 0 && tasks.every((task) => unread.includes(task.project))}
					/>
				</div>
				<Finished tasks={tasks} now={now} onOpen={onOpen} />
			</div>
		</>
	);
}

export function headline(tasks: Task[]): string {
	const running = tasks.filter(({ latest }) => isRunning(latest)).length;

	if (running === 0) {
		return "Nothing is running";
	}

	return running === 1 ? "1 task running" : `${running} tasks running`;
}

export function today(now: number): string {
	const day = new Date(now).toLocaleDateString("en-GB", {
		weekday: "long",
		day: "numeric",
		month: "long",
	});

	return `${day}, ${clock(now)}`;
}

function Open({ tasks, now, onOpen }: ListProps) {
	const open = tasks.filter(({ latest }) => isRunning(latest));

	return (
		<div className="open">
			{open.length === 0 ? (
				<p className="panel empty">Label an issue on GitHub to start a task.</p>
			) : (
				open.map((task) => (
					<TaskCard
						key={task.key}
						aTry={task.latest}
						spent={spentOn(task)}
						now={now}
						heading={
							<h2>
								<TaskButton task={task} onOpen={onOpen} />
							</h2>
						}
					/>
				))
			)}
		</div>
	);
}

function Finished({ tasks, now, onOpen }: ListProps) {
	const finished = tasks.flatMap((task) => {
		const { startedAt, endedAt } = task.latest;

		return endedAt !== null && isSameDay(endedAt, now) ? [{ task, startedAt, endedAt }] : [];
	});

	return finished.length === 0 ? null : (
		<section aria-labelledby="finished">
			<h2 id="finished">Finished today</h2>
			<ul className="panel rows">
				{finished.reverse().map(({ task, startedAt, endedAt }) => (
					<TaskRow
						key={task.key}
						task={task}
						when={`${duration(Date.parse(endedAt) - Date.parse(startedAt))}, ended ${clock(endedAt)}`}
						onOpen={onOpen}
					/>
				))}
			</ul>
		</section>
	);
}
