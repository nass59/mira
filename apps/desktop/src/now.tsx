import type { Snapshot, Task } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { useState } from "react";
import type { CoreStatus } from "./core-connection.ts";
import { clock, duration, isSameDay, projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import { UpNext, WaitingForYou } from "./needs-you.tsx";
import { Sidebar } from "./sidebar.tsx";
import { TaskButton } from "./task-button.tsx";
import { TaskCard } from "./task-card.tsx";
import { TaskStory } from "./task-story.tsx";
import { costText, isRunning, RESULTS } from "./task-view.ts";

type Props = {
	// Undefined until the core runs.
	core?: Handshake | undefined;
	status: CoreStatus;
	snapshot: Snapshot | undefined;
	now: number;
};

type ListProps = { tasks: Task[]; now: number; onOpen: (id: string) => void };

const EMPTY: Snapshot = { tasks: [], queue: [], unread: [], problems: [] };

export function Now({ core, status, snapshot, now }: Props) {
	const [project, setProject] = useState<string | null>(null);
	const [opened, setOpened] = useState<string | null>(null);
	const { tasks, queue, unread, problems } = snapshot ?? EMPTY;
	const isShown = (name: string) => project === null || name === project;
	const shown = tasks.filter((task) => isShown(task.project));
	const shownUnread = unread.filter(isShown);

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
				{status === "stopped" ? (
					<p className="notice" role="alert">
						Mira's core keeps stopping, so this screen is out of date. Quit Mira and open it again.
					</p>
				) : null}
				{problems.map((problem) => (
					<p key={problem} className="notice">
						{problem}
					</p>
				))}
				{snapshot === undefined ? null : (
					<div className="columns">
						<Open tasks={shown} now={now} onOpen={setOpened} />
						<div className="needs">
							<WaitingForYou tasks={shown} now={now} onOpen={setOpened} />
							<UpNext
								queue={queue.filter((item) => isShown(item.project))}
								unread={shownUnread}
								allUnread={
									shownUnread.length > 0 &&
									shown.every((task) => shownUnread.includes(task.project))
								}
							/>
						</div>
						<Finished tasks={shown} now={now} onOpen={setOpened} />
					</div>
				)}
			</main>
			<TaskStory
				core={core}
				task={tasks.find((task) => task.id === opened)}
				now={now}
				onClose={() => setOpened(null)}
			/>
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

function Open({ tasks, now, onOpen }: ListProps) {
	const open = tasks.filter((task) => isRunning(task) || task.state === "interrupted");

	return (
		<div className="open">
			{open.length === 0 ? (
				<p className="panel empty">Label an issue on GitHub to start a task.</p>
			) : (
				open.map((task) => (
					<TaskCard
						key={task.id}
						task={task}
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
	const finished = tasks.flatMap((task) =>
		task.endedAt !== null && isSameDay(task.endedAt, now)
			? [{ ...task, endedAt: task.endedAt }]
			: [],
	);

	return finished.length === 0 ? null : (
		<section aria-labelledby="finished">
			<h2 id="finished">Finished today</h2>
			<ul className="panel rows">
				{finished.reverse().map((task) => (
					<FinishedRow key={task.id} task={task} onOpen={onOpen} />
				))}
			</ul>
		</section>
	);
}

type RowProps = { task: Task & { endedAt: string }; onOpen: (id: string) => void };

function FinishedRow({ task, onOpen }: RowProps) {
	const { label, tone } = RESULTS[task.state];

	return (
		<li>
			<span className="result" data-tone={tone}>
				{label}
			</span>
			<div className="what">
				<TaskButton task={task} onOpen={onOpen} />
				<p className="row-links">
					<span className="muted cut">{projectName(task.project)}</span>
					<IssueLink task={task} />
					<PullRequestLink task={task} />
				</p>
			</div>
			<div className="spent-on">
				<p>{costText(task)}</p>
				<p className="muted">
					{duration(Date.parse(task.endedAt) - Date.parse(task.startedAt))}, ended{" "}
					{clock(task.endedAt)}
				</p>
			</div>
		</li>
	);
}
