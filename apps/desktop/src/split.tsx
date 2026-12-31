import type { Try } from "@mira/contract/api";
import { keyOf, type Task } from "@mira/core/tasks";
import { duration } from "./format.ts";
import { type Icon, StateIcon } from "./state-icon.tsx";
import { titleOf } from "./task-button.tsx";
import { resultOf, sinceOf, splitText } from "./task-view.ts";
import type { Tone } from "./tones.ts";

type Family = {
	task: Task;
	// Of its project at least.
	tasks: Task[];
	onOpen: (key: string) => void;
};

type Smaller = Try["splitInto"][number];

const byKey = (tasks: Task[]) => new Map(tasks.map((task) => [task.key, task] as const));

// One split again is merged once all of its own are. It ends, since the factory only splits into newer issues.
function isMerged({ latest }: Task, tasks: ReadonlyMap<string, Task>): boolean {
	const { state, project, splitInto } = latest;

	return splitInto.length === 0
		? state === "merged"
		: splitInto.every(({ issue }) => {
				const task = tasks.get(keyOf({ project, issue }));

				return task !== undefined && isMerged(task, tasks);
			});
}

// The smaller issues a task was split into, and how far they are.
export function SplitInto({
	task: { project, latest },
	tasks,
	now,
	onOpen,
}: Family & { now: number }) {
	if (latest.splitInto.length === 0) {
		return null;
	}

	const known = byKey(tasks);
	const rows = latest.splitInto.map((smaller) => ({
		smaller,
		task: known.get(keyOf({ project, issue: smaller.issue })),
	}));
	const merged = rows.filter(({ task }) => task !== undefined && isMerged(task, known)).length;

	return (
		<section aria-labelledby="split">
			<h2 id="split" className="mb-2.5 flex justify-between gap-3 font-normal text-soft">
				{splitText(rows.length)}
				<span>
					{merged} of {rows.length} merged
				</span>
			</h2>
			<ol>
				{rows.map(({ smaller, task }) => (
					<li key={smaller.issue}>
						{task === undefined ? (
							<NotStarted project={project} smaller={smaller} />
						) : (
							<button
								type="button"
								className={`${ROW} text-start`}
								onClick={() => onOpen(task.key)}
							>
								<Row
									icon={task.latest.state}
									title={titleOf(task)}
									age={duration(now - sinceOf(task.latest))}
									isYours={task.latest.needsYou}
									{...resultOf(task.latest)}
								/>
							</button>
						)}
					</li>
				))}
			</ol>
		</section>
	);
}

// Mira has nothing to show for it, so it opens on GitHub.
function NotStarted({ project, smaller }: { project: string; smaller: Smaller }) {
	return (
		<a
			className={`${ROW} text-inherit no-underline`}
			href={`https://github.com/${project}/issues/${smaller.issue}`}
			rel="noreferrer"
		>
			<Row
				icon={smaller.isClosed ? "done" : "queued"}
				title={titleOf(smaller)}
				label={smaller.isClosed ? "Closed" : "Not started"}
				age="↗"
			/>
		</a>
	);
}

const ROW =
	"grid w-full grid-cols-[26px_minmax(0,1fr)_max-content_60px] items-center gap-3 rounded-md px-2 py-1.25 hover:bg-hover";

type RowProps = {
	icon: Icon;
	tone?: Tone;
	title: string;
	label: string;
	age: string;
	isYours?: boolean;
};

function Row({ icon, tone, title, label, age, isYours = false }: RowProps) {
	return (
		<>
			<span className="grid">
				<StateIcon of={icon} tone={tone} isSolid={isYours} />
			</span>
			<span className="min-w-0 truncate" dir="auto">
				{title}
			</span>{" "}
			<span className="text-sm text-soft">{label}</span>{" "}
			<span className="text-end text-xs whitespace-nowrap text-soft">{age}</span>
		</>
	);
}

// The bigger issue a task comes from.
export function PartOf({ task: { project, issue }, tasks, onOpen }: Family) {
	const whole = tasks.find(
		(task) =>
			task.project === project &&
			task.tries.some(({ splitInto }) => splitInto.some((smaller) => smaller.issue === issue)),
	);

	return whole === undefined ? null : (
		<span className="inline-flex min-w-0 gap-1.5">
			Part of
			<button
				type="button"
				className="min-w-0 truncate text-work underline underline-offset-2"
				dir="auto"
				onClick={() => onOpen(whole.key)}
			>
				{titleOf(whole)}
			</button>
		</span>
	);
}
