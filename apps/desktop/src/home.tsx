import type { QueuedIssue, Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { keyOf, type Task } from "@mira/core/tasks";
import { type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CrashGuard } from "./crash-guard.tsx";
import { MainLink } from "./github-links.tsx";
import { type Groups, groupsOf, HomeList } from "./home-list.tsx";
import { freshnessOf } from "./status-line.tsx";
import { titleOf } from "./task-button.tsx";
import { TaskPage } from "./task-story.tsx";

type Props = {
	core: Handshake | undefined;
	tasks: Task[];
	snapshot: Omit<Snapshot, "tries">;
	colours: ReadonlyMap<string, string>;
	now: number;
};

// The list, and beside it what you chose there. A narrow window shows one of the two.
export function Home({ core, tasks, snapshot, colours, now }: Props) {
	const { queue, factoryOn, github } = snapshot;
	const groups = groupsOf(tasks, queue);
	const isSettled = freshnessOf(github, now) !== "checking";
	const { opened, isReading, open, goBack } = useOpened(tasks, groups, isSettled);
	const list = useRef<HTMLElement>(null);
	const back = useRef<HTMLButtonElement>(null);

	return (
		<div className="home" data-reading={isReading}>
			<section ref={list} className="list" aria-label="Tasks">
				<HomeList
					groups={groups}
					snapshot={snapshot}
					colours={colours}
					now={now}
					opened={opened}
					onOpen={(key) => {
						flushSync(() => open(key));
						// Does nothing in a wide window, where the button is hidden: the focus stays on the row.
						back.current?.focus();
					}}
				/>
			</section>
			{/* Another task starts at its top. */}
			<section key={opened} className="pane" aria-label="Opened task">
				<button
					ref={back}
					type="button"
					className="back"
					onClick={() => {
						flushSync(goBack);
						list.current?.querySelector<HTMLElement>("[aria-current]")?.focus();
					}}
				>
					← Back to the list
				</button>
				<CrashGuard heading={<h1>This task hit a problem</h1>}>
					<Opened
						core={core}
						task={tasks.find(({ key }) => key === opened)}
						issue={queue.find((issue) => keyOf(issue) === opened)}
						factoryOn={factoryOn}
						now={now}
					/>
				</CrashGuard>
			</section>
		</div>
	);
}

// The first of the list opens by itself, then stays open like a chosen one. Before GitHub's first answer the list is
// a guess from the logs, so it may still change.
function useOpened(tasks: Task[], groups: Groups, isSettled: boolean) {
	const [chosen, setChosen] = useState<{ key?: string | undefined; isReading: boolean }>({
		isReading: false,
	});
	const { waiting, running, queue, finished } = groups;
	const queued = queue.map(keyOf);
	// Not only those of the list: a chosen task may have left it.
	const exists = [...tasks.map(({ key }) => key), ...queued].some((key) => key === chosen.key);
	const listed = [...waiting, ...running].map(({ key }) => key);
	const first = [...listed, ...queued, ...finished.map(({ key }) => key)][0];
	const opened = exists ? chosen.key : first;

	if (isSettled && opened !== chosen.key) {
		setChosen({ key: opened, isReading: false });
	}

	return {
		opened,
		isReading: exists && chosen.isReading,
		open: (key: string) => setChosen({ key, isReading: true }),
		goBack: () => setChosen({ key: opened, isReading: false }),
	};
}

type OpenedProps = {
	core: Handshake | undefined;
	task: Task | undefined;
	issue: QueuedIssue | undefined;
	factoryOn: boolean;
	now: number;
};

function Opened({ core, task, issue, factoryOn, now }: OpenedProps): ReactNode {
	if (task !== undefined) {
		return <TaskPage core={core} task={task} now={now} heading={<h1>{titleOf(task)}</h1>} />;
	}

	if (issue === undefined) {
		return <p className="empty">Label an issue on GitHub to start a task.</p>;
	}

	return (
		<>
			<header className="page-top">
				<h1>{issue.title}</h1>
				<MainLink of={issue} />
			</header>
			<p className="muted">
				{factoryOn
					? "The factory starts this when it has room."
					: "The factory is off, so this won't start."}
			</p>
		</>
	);
}
