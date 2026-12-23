import type { Snapshot, Task } from "@mira/contract/api";
import { useState } from "react";
import type { CoreStatus } from "./core-connection.ts";
import { clock, duration, isSameDay, projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import { Sidebar } from "./sidebar.tsx";
import { TaskCard } from "./task-card.tsx";
import { costText, isRunning, RESULTS } from "./task-view.ts";

type Props = { status: CoreStatus; snapshot: Snapshot | undefined; now: number };

export function Now({ status, snapshot, now }: Props) {
	const [project, setProject] = useState<string | null>(null);
	const { tasks, problems } = snapshot ?? { tasks: [], problems: [] };
	const shown = tasks.filter((task) => project === null || task.project === project);

	return (
		<div className="app">
			<Sidebar tasks={tasks} project={project} onProject={setProject} now={now} />
			<main>
				<header className="screen-header">
					<h1>{snapshot === undefined ? "Reading the factory's logs…" : headline(shown)}</h1>
					<p className="muted">{today(now)}</p>
				</header>
				{status === "disconnected" ? (
					<p className="notice" role="alert">
						Mira's core is not answering. This screen may be out of date.
					</p>
				) : null}
				{problems.map((problem) => (
					<p key={problem} className="notice">
						{problem}
					</p>
				))}
				{snapshot === undefined ? null : <Tasks tasks={shown} now={now} />}
			</main>
		</div>
	);
}

function headline(tasks: Task[]): string {
	const running = tasks.filter(isRunning).length;

	if (running === 0) {
		return "Nothing is running";
	}

	return running === 1 ? "1 task running" : `${running} tasks running`;
}

function today(now: number): string {
	const day = new Date(now).toLocaleDateString("en-GB", {
		weekday: "long",
		day: "numeric",
		month: "long",
	});

	return `${day}, ${clock(now)}`;
}

function Tasks({ tasks, now }: { tasks: Task[]; now: number }) {
	const open = tasks.filter((task) => isRunning(task) || task.state === "interrupted");
	const finished = tasks.flatMap((task) =>
		task.endedAt !== null && isSameDay(task.endedAt, now)
			? [{ ...task, endedAt: task.endedAt }]
			: [],
	);

	return (
		<>
			{open.length === 0 ? (
				<p className="panel empty">Label an issue on GitHub to start a task.</p>
			) : (
				open.map((task) => <TaskCard key={task.id} task={task} now={now} />)
			)}
			{finished.length === 0 ? null : (
				<section aria-labelledby="finished">
					<h2 id="finished">Finished today</h2>
					<ul className="panel rows">
						{finished.reverse().map((task) => (
							<FinishedRow key={task.id} task={task} />
						))}
					</ul>
				</section>
			)}
		</>
	);
}

function FinishedRow({ task }: { task: Task & { endedAt: string } }) {
	const { label, tone } = RESULTS[task.state];

	return (
		<li>
			<span className="result" data-tone={tone}>
				{label}
			</span>
			<span className="row-links">
				<span className="cut">{projectName(task.project)}</span>
				<IssueLink task={task} />
				<PullRequestLink task={task} />
			</span>
			<span className="muted">{clock(task.endedAt)}</span>
			<span className="muted">
				{duration(Date.parse(task.endedAt) - Date.parse(task.startedAt))}
			</span>
			<span>{costText(task)}</span>
		</li>
	);
}
