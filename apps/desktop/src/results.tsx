import { type Cost, totalCost } from "@mira/core/costs";
import { DAYS_SHOWN } from "@mira/core/periods";
import { type Measure, type Results as AllResults, resultsOf } from "@mira/core/results";
import type { Task } from "@mira/core/tasks";
import { unloggedText } from "./costs.tsx";
import { duration, projectName, usd } from "./format.ts";
import { Line } from "./list-rows.tsx";
import { titleOf } from "./task-button.tsx";
import { amountText, resultOf } from "./task-view.ts";
import { TONES } from "./tones.ts";

type Props = { tasks: Task[]; now: number; onOpen: (key: string) => void };

const PERIOD = `the ${DAYS_SHOWN} days before`;

// What the factory gives for its cost, against the days before.
export function Results({ tasks, now, onOpen }: Props) {
	const { current, before } = resultsOf(tasks, now);

	return (
		<article className="mx-auto grid w-full max-w-[780px] grid-cols-1 gap-3.5">
			<header>
				<h1>Results of the last {DAYS_SHOWN} days</h1>
				<p className="text-soft">
					Compared with {PERIOD}. A try the factory refused to start does not count.
				</p>
			</header>
			<div className="divide-y divide-line border-y border-line">
				{FIGURES.map(({ name, read }) => (
					<Figure
						key={name}
						name={name}
						shown={read(current)}
						before={read(before)}
						onOpen={onOpen}
					/>
				))}
			</div>
		</article>
	);
}

type Shown = {
	value: number | null;
	// The value in words, for one that is not null.
	text: string;
	// How many tasks it counts, and which.
	counts: string;
	// Whether a cost is missing from it, so that it says less than the truth.
	isPartial: boolean;
	isBetterHigh: boolean;
	note?: string;
	rows: { task: Task; aside: string }[];
};

const tasksText = (count: number) => (count === 1 ? "1 task" : `${count} tasks`);

function costShown({ value, counted, spent }: AllResults["costPerMerged"]): Shown {
	return {
		value,
		text: costText(value ?? 0, spent),
		counts: `${tasksText(counted.length)} merged. All spending counts, failed tries included: ${amountText(spent)}`,
		isPartial: spent.unknown > 0,
		isBetterHigh: false,
		...(spent.unknown > 0 && { note: unloggedText(spent.unknown) }),
		rows: counted.map((task) => ({ task, aside: amountText(totalCost(task.tries)) })),
	};
}

function costText(value: number, { usd: known, unknown }: Cost): string {
	if (unknown === 0) {
		return usd(value);
	}

	return known === 0 ? "Unknown" : `at least ${usd(value)}`;
}

type ShareWords = { of: string; hit: string; isBetterHigh?: boolean };

// Those that make up the share come first in the list.
function shareShown({ value, counted }: Measure, { of, hit, isBetterHigh = false }: ShareWords) {
	const hits = counted.filter(({ amount }) => amount === 1);
	const others = counted.filter(({ amount }) => amount === 0);

	return {
		value,
		text: `${Math.round((value ?? 0) * 100)}%`,
		counts: `${hits.length} of ${tasksText(counted.length)} ${of}`,
		isPartial: false,
		isBetterHigh,
		rows: [...hits, ...others].map(({ task, amount }) => ({
			task,
			aside: amount === 1 ? hit : "",
		})),
	};
}

const timeShown = ({ value, counted }: Measure): Shown => ({
	value,
	text: duration(value ?? 0),
	counts: `Median of ${tasksText(counted.length)} merged or closed, from ready for review`,
	isPartial: false,
	isBetterHigh: false,
	rows: [...counted]
		.sort((a, b) => b.amount - a.amount)
		.map(({ task, amount }) => ({ task, aside: duration(amount) })),
});

const FIGURES: { name: string; read: (results: AllResults) => Shown }[] = [
	{ name: "Cost per merged task", read: ({ costPerMerged }) => costShown(costPerMerged) },
	{
		name: "Merged in one try",
		read: ({ mergedInOneTry }) =>
			shareShown(mergedInOneTry, { of: "merged", hit: "One try", isBetterHigh: true }),
	},
	{
		name: "Stopped to ask you",
		read: ({ stoppedToAsk }) => shareShown(stoppedToAsk, { of: "started", hit: "Asked you" }),
	},
	{
		name: "Sent back",
		read: ({ sentBack }) =>
			shareShown(sentBack, {
				of: "that reached a stage that can send work back",
				hit: "Sent back",
			}),
	},
	{ name: "Your time to decide", read: ({ timeToDecide }) => timeShown(timeToDecide) },
];

type FigureProps = { name: string; shown: Shown; before: Shown; onOpen: (key: string) => void };

const HEAD = "grid grid-cols-[minmax(0,1fr)_max-content_12px] items-center gap-x-4 px-2.5 py-3.5";

function Figure({ name, shown, before, onOpen }: FigureProps) {
	const head = (
		<>
			<span className="grid gap-0.5">
				<strong className="font-[550]">{name}</strong>{" "}
				<span className="text-sm text-soft">{shown.counts}</span>{" "}
				{shown.note ? <span className="text-sm text-soft">{shown.note}</span> : null}
			</span>{" "}
			<span className="grid justify-items-end gap-0.5">
				<span className="text-3xl leading-[1.2] font-medium tracking-[-0.03em]">
					{shown.value === null ? "–" : shown.text}
				</span>{" "}
				<Change shown={shown} before={before} />
			</span>
		</>
	);

	if (shown.rows.length === 0) {
		return <div className={HEAD}>{head}</div>;
	}

	return (
		<details>
			<summary
				className={`${HEAD} rounded-md after:text-center after:text-soft after:content-['›'] hover:bg-panel [details[open]>&]:after:rotate-90`}
			>
				{head}
			</summary>
			<ul className="pb-3">
				{shown.rows.map(({ task, aside }) => {
					const { label, tone } = resultOf(task.latest);

					return (
						<Line
							key={task.key}
							icon={task.latest.state}
							tone={tone}
							title={titleOf(task)}
							spoken={`${label}, ${projectName(task.project)}`}
							aside={aside}
							row={task.key}
							isOpened={false}
							onOpen={() => onOpen(task.key)}
						/>
					);
				})}
			</ul>
		</details>
	);
}

function Change({ shown, before }: Pick<FigureProps, "shown" | "before">) {
	if (before.value === null) {
		return <span className="text-sm text-soft">No task to count in {PERIOD}</span>;
	}

	const { word, tone } = verdictOf(shown, before);
	const was = `${before.text} over ${tasksText(before.rows.length)}`;

	return (
		<span className="text-sm text-soft">
			{word === undefined ? "Was" : <span className={tone}>{word}</span>}
			{word === undefined ? " " : ", was "}
			{was}
		</span>
	);
}

// As the two read on screen: a difference too small to see is none. Without all the costs, nobody knows.
function verdictOf(shown: Shown, before: Shown): { word?: string; tone?: string } {
	if (shown.value === null || before.value === null || shown.isPartial || before.isPartial) {
		return {};
	}

	if (shown.text === before.text) {
		return { word: "Same" };
	}

	return shown.value > before.value === shown.isBetterHigh
		? { word: "Better", tone: TONES.ok }
		: { word: "Worse", tone: TONES.bad };
}
