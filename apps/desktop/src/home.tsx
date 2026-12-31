import type { OutsideWork, QueuedIssue, Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { keyOf, type Task } from "@mira/core/tasks";
import { type ReactNode, use, useState } from "react";
import type { Announced } from "./alerts.ts";
import { CrashGuard } from "./crash-guard.tsx";
import { type Groups, groupsOf, HomeList } from "./home-list.tsx";
import { GonePage, OutsidePage } from "./outside-page.tsx";
import { outsideKey, workOn } from "./outside-view.ts";
import { Panes } from "./panes.tsx";
import { freshnessOf } from "./status-line.tsx";
import { titleOf } from "./task-button.tsx";
import { SnoozesContext } from "./snooze.tsx";
import { asleepOf } from "./snoozes.ts";
import { PullRequestLink } from "./github-links.tsx";
import { Notice } from "./notice.tsx";
import { PageTop, TaskPage, TITLE } from "./task-story.tsx";
import { mainActionOf } from "./task-view.ts";

// Outside work a notification or ⌘K took you to. Without `work`, it is no longer among your open pull requests.
export type AnnouncedWork = Announced & { work: OutsideWork | undefined };

type Props = {
	// The key of the task to start on.
	start?: string | undefined;
	announced?: AnnouncedWork | undefined;
	core: Handshake | undefined;
	tasks: Task[];
	snapshot: Omit<Snapshot, "tries">;
	colours: ReadonlyMap<string, string>;
	now: number;
};

export function Home({ start, announced, core, tasks, snapshot, colours, now }: Props) {
	const { queue, outside, factoryOn, github } = snapshot;
	const { snoozes } = use(SnoozesContext);
	const groups = groupsOf(tasks, queue, outside, asleepOf(snoozes, now));
	const isSettled = freshnessOf(github, now) !== "checking";
	const { opened, isReading, open } = useOpened({
		start,
		announced: announced?.key,
		tasks,
		groups,
		isSettled,
	});
	const asked = announced?.key === opened ? announced : undefined;
	const work = asked?.work ?? outside.find((one) => outsideKey(one) === opened);
	const isTask = work === undefined && asked === undefined;
	const next = neighbourOf(opened, groups.waiting);

	return (
		<Panes
			opened={opened}
			isReading={isReading}
			onOpen={open}
			label={isTask ? "Opened task" : "Opened pull request"}
			list={(onOpen) => (
				<HomeList
					groups={groups}
					snoozes={snoozes}
					snapshot={snapshot}
					colours={colours}
					now={now}
					opened={opened}
					onOpen={onOpen}
				/>
			)}
		>
			{(onOpen, onShow) => (
				<CrashGuard
					heading={<h1>{isTask ? "This task hit a problem" : "This page hit a problem"}</h1>}
				>
					{asked !== undefined && work === undefined ? (
						<GonePage
							of={asked}
							colour={colours.get(asked.project)}
							isSure={github.answeredAt !== null}
						/>
					) : (
						<Opened
							core={core}
							tasks={tasks}
							onOpen={onOpen}
							onNext={next === undefined ? undefined : () => onShow(next)}
							task={tasks.find(({ key }) => key === opened)}
							issue={queue.find((issue) => keyOf(issue) === opened)}
							work={work}
							outside={outside}
							colours={colours}
							factoryOn={factoryOn}
							now={now}
						/>
					)}
				</CrashGuard>
			)}
		</Panes>
	);
}

// What waits after the opened one, or else before it.
function neighbourOf(opened: string | undefined, waiting: Groups["waiting"]): string | undefined {
	const at = waiting.findIndex(({ key }) => key === opened);

	return at === -1 ? undefined : (waiting[at + 1] ?? waiting[at - 1])?.key;
}

type OpenedState = {
	start: string | undefined;
	// The key of one that stays open though no list may have it.
	announced: string | undefined;
	tasks: Task[];
	groups: Groups;
	isSettled: boolean;
};

// The first of the list opens by itself, then stays open like a chosen one. Before GitHub's first answer the list is
// a guess from the logs, so it may still change.
function useOpened({ start, announced, tasks, groups, isSettled }: OpenedState) {
	const [chosen, setChosen] = useState<{ key?: string | undefined; isReading: boolean }>({
		key: start,
		isReading: start !== undefined,
	});
	const { waiting, snoozed, running, queue, finished } = groups;
	const queued = queue.map(keyOf);
	const asleep = snoozed.map(({ key }) => key);
	const listed = [...waiting, ...running].map(({ key }) => key);
	// Not only those of the list: a chosen task may have left it.
	const exists = [announced, ...tasks.map(({ key }) => key), ...listed, ...queued, ...asleep].some(
		(key) => key !== undefined && key === chosen.key,
	);
	const first = [...listed, ...queued, ...finished.map(({ key }) => key), ...asleep][0];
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
	tasks: Task[];
	onOpen: (key: string) => void;
	// After a snooze.
	onNext: (() => void) | undefined;
	task: Task | undefined;
	issue: QueuedIssue | undefined;
	work: OutsideWork | undefined;
	outside: OutsideWork[];
	colours: ReadonlyMap<string, string>;
	factoryOn: boolean;
	now: number;
};

function Opened({
	core,
	tasks,
	onOpen,
	onNext,
	task,
	issue,
	work,
	outside,
	colours,
	factoryOn,
	now,
}: OpenedProps): ReactNode {
	const already = issue && workOn(outside, issue);
	const warning = already === undefined ? null : <AlreadyHas work={already} />;

	if (task !== undefined) {
		return (
			<>
				{warning}
				<TaskPage
					core={core}
					task={task}
					tasks={tasks}
					onOpen={onOpen}
					onNext={onNext}
					colour={colours.get(task.project)}
					now={now}
					heading={
						<h1 className={TITLE} dir="auto">
							{titleOf(task)}
						</h1>
					}
				/>
			</>
		);
	}

	if (work !== undefined) {
		return (
			<OutsidePage
				core={core}
				work={work}
				colour={colours.get(work.project)}
				now={now}
				onNext={onNext}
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
			<PageTop project={issue.project} action={mainActionOf(issue)}>
				<h1 className={TITLE} dir="auto">
					{issue.title}
				</h1>
			</PageTop>
			{warning}
			<p className="text-soft">
				{factoryOn
					? "The factory starts this when it has room."
					: "The factory is off, so this won't start."}
			</p>
		</>
	);
}

function AlreadyHas({ work }: { work: OutsideWork }) {
	return (
		<Notice>
			Already has <PullRequestLink of={work} />. The factory doesn't check, so it could do the same
			work twice. To prevent that, remove the issue's label on GitHub.
		</Notice>
	);
}
