import type { OutsideWork, QueuedIssue, Snapshot } from "@mira/contract/api";
import { isRunning, keyOf, type Task } from "@mira/core/tasks";
import { CopyCommand } from "./copy-command.tsx";
import { duration, projectName } from "./format.ts";
import { freshnessOf, lastChecked } from "./status-line.tsx";
import { Group, Line, OutsideLine, OutsideRow, TaskLine, WaitingRow } from "./list-rows.tsx";
import { outsideKey, standingOf, waitsForYou, workOn } from "./outside-view.ts";
import { type Snooze, untilText } from "./snoozes.ts";
import { titleOf } from "./task-button.tsx";
import { finishedAt, resultOf, waitsSince } from "./task-view.ts";

// `since` is when it started to wait or to run.
type Item = { key: string; since: number } & (
	| { task: Task; work?: undefined }
	| { work: OutsideWork; task?: undefined }
);

export type Groups = {
	waiting: Item[];
	snoozed: Item[];
	running: Item[];
	queue: QueuedIssue[];
	finished: Task[];
};

const FINISHED_SHOWN = 10;

// It runs, or its pull request waits for CI.
export const isGoing = ({ latest }: Pick<Task, "latest">) =>
	isRunning(latest) || latest.state === "ci";

// In a group that Home never folds or cuts. History has every task.
export const isOnHome = (task: Task) => task.latest.needsYou || isGoing(task);

// Every task is in one group at most: a finished one that starts again is only in Up next. `asleep` has the keys of what
// is snoozed.
export function groupsOf(
	tasks: Task[],
	queue: QueuedIssue[],
	outside: OutsideWork[],
	asleep: ReadonlySet<string>,
): Groups {
	const queued = new Set(queue.map(keyOf));
	const waiting: Item[] = [
		...tasks
			.filter(({ latest }) => latest.needsYou)
			.map((task) => ({ key: task.key, since: waitsSince(task.latest), task })),
		...outside.filter(waitsForYou).map(outsideItem),
	].sort((a, b) => a.since - b.since);
	const others = tasks.filter(({ latest }) => !latest.needsYou);

	return {
		waiting: waiting.filter(({ key }) => !asleep.has(key)),
		snoozed: waiting.filter(({ key }) => asleep.has(key)),
		running: [
			...others.filter(isGoing).map((task) => ({
				key: task.key,
				since: Date.parse(task.latest.startedAt),
				task,
			})),
			...outside.filter((work) => !waitsForYou(work)).map(outsideItem),
		],
		queue,
		finished: others
			.filter((task) => !isGoing(task) && !queued.has(task.key))
			.sort((a, b) => finishedAt(b.latest) - finishedAt(a.latest))
			.slice(0, FINISHED_SHOWN),
	};
}

const outsideItem = (work: OutsideWork) => ({
	key: outsideKey(work),
	since: Date.parse(work.since),
	work,
});

type Props = {
	groups: Groups;
	snoozes: Snooze[];
	snapshot: Omit<Snapshot, "tries">;
	colours: ReadonlyMap<string, string>;
	now: number;
	// The key of the row shown beside the list.
	opened: string | undefined;
	onOpen: (key: string) => void;
};

export function HomeList({ groups, snoozes, snapshot, colours, now, opened, onOpen }: Props) {
	const { waiting, snoozed, running, queue, finished } = groups;
	const { factoryOn, unread, outside } = snapshot;
	const isClear = waiting.length === 0;
	const rowOf = (key: string) => ({
		row: key,
		isOpened: key === opened,
		onOpen: () => onOpen(key),
	});

	return (
		<>
			<Hero waiting={waiting} snoozedCount={snoozed.length} github={snapshot.github} now={now} />
			{isClear ? null : (
				<section aria-label="Waiting for you">
					<ul>
						{waiting.map(({ key, task, work }) =>
							task === undefined ? (
								<OutsideRow
									key={key}
									work={work}
									colour={colours.get(work.project)}
									now={now}
									{...rowOf(key)}
								/>
							) : (
								<WaitingRow
									key={key}
									task={task}
									colour={colours.get(task.project)}
									now={now}
									{...rowOf(key)}
								/>
							),
						)}
					</ul>
				</section>
			)}
			<Group name="Snoozed" count={snoozed.length} isOpen={false}>
				{snoozed.map((item) => (
					<SnoozedLine
						key={item.key}
						item={item}
						snooze={snoozes.find(({ key }) => key === item.key)}
						now={now}
						{...rowOf(item.key)}
					/>
				))}
			</Group>
			<Group name="Running" count={running.length} isOpen>
				{running.map(({ key, since, task, work }) =>
					task === undefined ? (
						<OutsideLine key={key} work={work} now={now} {...rowOf(key)} />
					) : (
						<TaskLine key={key} task={task} since={since} now={now} {...rowOf(key)} />
					),
				)}
			</Group>
			<Group
				name="Up next"
				count={queue.length}
				isOpen={isClear || !factoryOn}
				note={factoryOn ? null : <FactoryOff count={queue.length} />}
			>
				{queue.map((issue) => {
					const work = workOn(outside, issue);

					return (
						<Line
							key={keyOf(issue)}
							icon="queued"
							title={issue.title}
							spoken={projectName(issue.project)}
							aside={work && `Has PR #${work.pullRequest}`}
							{...rowOf(keyOf(issue))}
						/>
					);
				})}
			</Group>
			<Group name="Recently finished" count={finished.length} isOpen={isClear}>
				{finished.map((task) => (
					<TaskLine
						key={task.key}
						task={task}
						since={finishedAt(task.latest)}
						now={now}
						{...rowOf(task.key)}
					/>
				))}
			</Group>
			{Object.values(groups).every(({ length }) => length === 0) ? (
				<p className="px-2.5 pt-3.5 text-soft">No task yet</p>
			) : null}
			{unread.length === 0 ? null : (
				<p className="px-2.5 pt-3.5 text-xs wrap-anywhere text-soft">
					Nothing from GitHub for {unread.join(", ")}
				</p>
			)}
		</>
	);
}

type SnoozedLineProps = {
	item: Item;
	snooze: Snooze | undefined;
	now: number;
	row: string;
	isOpened: boolean;
	onOpen: () => void;
};

function SnoozedLine({ item: { task, work }, snooze, now, ...rest }: SnoozedLineProps) {
	const { label, tone, icon, title, project, lines } =
		task === undefined
			? { ...standingOf(work), title: work.title, project: work.project, lines: work.lines }
			: {
					...resultOf(task.latest),
					icon: task.latest.state,
					title: titleOf(task),
					project: task.project,
					lines: task.latest.lines,
				};

	return (
		<Line
			icon={icon}
			tone={tone}
			title={title}
			spoken={`${label}, ${projectName(project)}`}
			lines={lines}
			aside={snooze && untilText(snooze, now)}
			{...rest}
		/>
	);
}

// Without a tone, it is not sure.
export const HERO =
	"mb-2 min-h-27 rounded-lg bg-unsure px-4.5 pt-3.5 pb-4 inset-ring inset-ring-line data-tone:bg-rings data-tone:text-on-you data-tone:inset-ring-0 data-[tone=ok]:bg-ok-fill data-[tone=you]:bg-you";
export const HERO_TITLE = "text-2xl leading-[1.25] font-semibold tracking-[-0.02em]";

// A screen reader says it again when it changes. Not the age below it, which changes each minute.
const SAID = { "aria-live": "polite", "aria-atomic": true } as const;

type HeroProps = { waiting: Item[]; snoozedCount: number; github: Snapshot["github"]; now: number };

// Whether anything needs you, readable from across the room. It has a colour only while that is certain.
function Hero({ waiting, snoozedCount, github, now }: HeroProps) {
	const freshness = freshnessOf(github, now);
	const isSilent = freshness === "silent";
	const [first] = waiting;

	if (first !== undefined) {
		return (
			<header className={HERO} data-tone={isSilent ? undefined : "you"}>
				<h1 className={HERO_TITLE} {...SAID}>
					<b className="mr-1 text-[54px] leading-none font-medium tracking-[-0.04em]">
						{waiting.length}
					</b>{" "}
					{waiting.length === 1 ? "thing needs you" : "things need you"}
				</h1>
				<p className="mt-1 text-sm">
					{isSilent
						? `Can't check GitHub. ${lastChecked(github, now)}`
						: `Waiting for up to ${duration(now - first.since)}`}
				</p>
			</header>
		);
	}

	const { title, text } = {
		checking: { title: "Checking GitHub…", text: "What needs you shows here." },
		// "All clear" never hides something that waits.
		fresh:
			snoozedCount === 0
				? { title: "All clear", text: "Nothing needs you." }
				: { title: "Nothing else needs you", text: `${snoozedCount} snoozed` },
		silent: { title: "Can't check GitHub", text: lastChecked(github, now) },
	}[freshness];

	return (
		<header className={HERO} data-tone={freshness === "fresh" ? "ok" : undefined}>
			<h1 className={HERO_TITLE} {...SAID}>
				{title}
			</h1>
			<p className="mt-1 text-sm">{text}</p>
		</header>
	);
}

function FactoryOff({ count }: { count: number }) {
	return (
		<div className="px-2.5 pt-0.5 pb-2">
			<p>The factory is off, so {count === 1 ? "this issue" : "these issues"} won't start.</p>
			<CopyCommand command="factory dev" />
		</div>
	);
}
