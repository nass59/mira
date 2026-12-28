import type { QueuedIssue, Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { keyOf, type Task } from "@mira/core/tasks";
import { type ReactNode, useState } from "react";
import { CrashGuard } from "./crash-guard.tsx";
import { type Groups, groupsOf, HomeList } from "./home-list.tsx";
import { Panes } from "./panes.tsx";
import { freshnessOf } from "./status-line.tsx";
import { titleOf } from "./task-button.tsx";
import { PageTop, TaskPage, TITLE } from "./task-story.tsx";

type Props = {
	// The key of the task to start on.
	start?: string | undefined;
	core: Handshake | undefined;
	tasks: Task[];
	snapshot: Omit<Snapshot, "tries">;
	colours: ReadonlyMap<string, string>;
	now: number;
};

export function Home({ start, core, tasks, snapshot, colours, now }: Props) {
	const { queue, factoryOn, github } = snapshot;
	const groups = groupsOf(tasks, queue);
	const isSettled = freshnessOf(github, now) !== "checking";
	const { opened, isReading, open } = useOpened({ start, tasks, groups, isSettled });

	return (
		<Panes
			opened={opened}
			isReading={isReading}
			onOpen={open}
			list={(onOpen) => (
				<HomeList
					groups={groups}
					snapshot={snapshot}
					colours={colours}
					now={now}
					opened={opened}
					onOpen={onOpen}
				/>
			)}
		>
			<CrashGuard heading={<h1>This task hit a problem</h1>}>
				<Opened
					core={core}
					task={tasks.find(({ key }) => key === opened)}
					issue={queue.find((issue) => keyOf(issue) === opened)}
					colours={colours}
					factoryOn={factoryOn}
					now={now}
				/>
			</CrashGuard>
		</Panes>
	);
}

type OpenedState = {
	start: string | undefined;
	tasks: Task[];
	groups: Groups;
	isSettled: boolean;
};

// The first of the list opens by itself, then stays open like a chosen one. Before GitHub's first answer the list is
// a guess from the logs, so it may still change.
function useOpened({ start, tasks, groups, isSettled }: OpenedState) {
	const [chosen, setChosen] = useState<{ key?: string | undefined; isReading: boolean }>({
		key: start,
		isReading: start !== undefined,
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
		open: (key: string, isReading: boolean) => setChosen({ key, isReading }),
	};
}

type OpenedProps = {
	core: Handshake | undefined;
	task: Task | undefined;
	issue: QueuedIssue | undefined;
	colours: ReadonlyMap<string, string>;
	factoryOn: boolean;
	now: number;
};

function Opened({ core, task, issue, colours, factoryOn, now }: OpenedProps): ReactNode {
	if (task !== undefined) {
		return (
			<TaskPage
				core={core}
				task={task}
				colour={colours.get(task.project)}
				now={now}
				heading={<h1 className={TITLE}>{titleOf(task)}</h1>}
			/>
		);
	}

	if (issue === undefined) {
		return (
			<p className="px-5 py-7 text-center text-soft">Label an issue on GitHub to start a task.</p>
		);
	}

	return (
		<>
			<PageTop of={issue}>
				<h1 className={TITLE}>{issue.title}</h1>
			</PageTop>
			<p className="text-soft">
				{factoryOn
					? "The factory starts this when it has room."
					: "The factory is off, so this won't start."}
			</p>
		</>
	);
}
