import type { QueuedIssue, Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { keyOf, type Task } from "@mira/core/tasks";
import { type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CrashGuard } from "./crash-guard.tsx";
import { type Groups, groupsOf, HomeList } from "./home-list.tsx";
import { freshnessOf } from "./status-line.tsx";
import { titleOf } from "./task-button.tsx";
import { PageTop, TaskPage, TITLE } from "./task-story.tsx";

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
		<div
			className="grid min-h-0 flex-1 grid-cols-1 gap-2 wide:grid-cols-[396px_minmax(0,1fr)]"
			data-full="panes"
		>
			<section
				ref={list}
				className={`overflow-y-auto rounded-2xl border border-line bg-page px-2 pt-2 pb-5 **:focus-visible:-outline-offset-2 ${isReading ? "max-wide:hidden" : ""}`}
				aria-label="Tasks"
			>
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
			<section
				key={opened}
				className={`grid content-start gap-3.5 overflow-y-auto rounded-2xl border border-line bg-page px-7 pt-6 pb-8 ${isReading ? "" : "max-wide:hidden"}`}
				aria-label="Opened task"
			>
				<button
					ref={back}
					type="button"
					className="w-max py-1 text-work wide:hidden"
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
						colours={colours}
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
