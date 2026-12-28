import type { Try } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import { duration, projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import {
	isRunning,
	liveOf,
	spentOn,
	type Station,
	type StationState,
	stationsOf,
	timesSentBack,
} from "./task-view.ts";
import { TONES } from "./tones.ts";

// Its steps are those of the latest try, its cost that of them all.
type Props = { task: Task; now: number };

export function TaskCard({ task, now }: Props) {
	const aTry = task.latest;
	const { model = null, skills = [] } = aTry.steps.at(-1) ?? {};
	const open = aTry.endedAt === null;

	return (
		<article
			className="overflow-hidden rounded-lg border border-line bg-panel"
			aria-label={aTry.title ?? `${aTry.project} issue ${aTry.issue}`}
		>
			<header className="px-5 pt-4">
				<p className="mb-0.5 flex gap-3 text-sm text-soft">
					<span>{projectName(aTry.project)}</span>
					<IssueLink of={aTry} />
					<PullRequestLink of={aTry} />
					<span className="ml-auto">
						{isRunning(aTry) ? `${duration(now - Date.parse(aTry.startedAt))}, ` : null}
						{spentOn(task)}
					</span>
				</p>
			</header>
			<StepLine aTry={aTry} now={now} />
			{open ? <LiveRow aTry={aTry} now={now} /> : null}
			{open && (model !== null || skills.length > 0) ? (
				<p className="flex flex-wrap gap-x-4.5 gap-y-0.5 px-5 pt-2.5 pb-3 text-sm text-soft">
					{model === null ? null : (
						<span>
							Model <strong className="font-[550] text-ink">{model}</strong>
						</span>
					)}
					{skills.length === 0 ? null : (
						<span>
							Skills opened <strong className="font-[550] text-ink">{skills.join(", ")}</strong>
						</span>
					)}
				</p>
			) : null}
		</article>
	);
}

function LiveRow({ aTry, now }: { aTry: Try; now: number }) {
	const { tone, label, detail, age } = liveOf(aTry, now);

	return (
		<p
			className={`flex items-baseline gap-2.5 px-5 py-2.5 ${tone === "warn" ? "bg-warn-wash" : "bg-work-wash"}`}
		>
			<strong className={`flex-none ${TONES[tone]}`}>{label}</strong>
			{detail === "" ? null : <span className="min-w-0 truncate font-mono text-xs">{detail}</span>}
			<span className="ml-auto flex-none text-xs text-soft">{age}</span>
		</p>
	);
}

function StepLine({ aTry, now }: { aTry: Try; now: number }) {
	const stations = stationsOf(aTry, now);
	const sentBack = timesSentBack(aTry);

	return (
		<ol
			className="grid px-5 pt-10 pb-4.5"
			aria-label="Steps"
			// How many columns the line has is data, not state.
			style={{ gridTemplateColumns: `repeat(${stations.length}, minmax(0, 1fr))` }}
		>
			{stations.map((station, index) => (
				<li
					key={station.stage}
					className={`relative grid content-start justify-items-center text-center ${index === 0 ? "" : `${RAIL} ${isAhead(station.state) ? "before:bg-line" : "before:bg-ok"}`}`}
				>
					<span
						className={`mb-1.5 grid size-7.5 place-items-center rounded-full border-2 text-sm font-bold ${DOTS[station.state]}`}
						aria-hidden="true"
					>
						{MARKS[station.state] ?? index + 1}
					</span>
					<span className={`font-semibold ${station.state === "current" ? "text-work" : ""}`}>
						{station.name}
					</span>
					<StationNote station={station} />
					{station.stage === "review" && sentBack > 0 ? <SentBack times={sentBack} /> : null}
				</li>
			))}
		</ol>
	);
}

// The rail from the station before.
const RAIL =
	"before:absolute before:top-3.5 before:right-[calc(50%+20px)] before:left-[calc(-50%+20px)] before:h-0.75 before:rounded-[2px]";

const isAhead = (state: StationState) => state === "todo" || state === "again";

const DOTS: Record<StationState, string> = {
	todo: "border-line text-soft",
	skipped: "border-line text-soft",
	done: "border-ok text-ok",
	again: "border-dashed border-ok text-ok",
	broken: "border-bad text-bad",
	current: "animate-beat border-work bg-work text-panel motion-reduce:animate-none",
};

const MARKS: Partial<Record<StationState, string>> = {
	done: "✓",
	again: "↻",
	broken: "!",
	skipped: "–",
};

const SPOKEN: Partial<Record<StationState, string>> = {
	done: "done, ",
	current: "working now, ",
	broken: "ended here, ",
};

function StationNote({ station: { state, note } }: { station: Station }) {
	return (
		<small className="text-xs text-soft">
			<span className="sr-only">{SPOKEN[state]}</span>
			{note}
		</small>
	);
}

// Drawn from the review station back over to the one before it.
function SentBack({ times }: { times: number }) {
	return (
		<span className="absolute -top-5.5 right-1/2 -left-1/2 h-5.5 text-warn">
			<svg
				viewBox="0 0 100 22"
				className="absolute inset-0 size-full overflow-visible"
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				<path
					className="fill-none stroke-current stroke-2"
					vectorEffect="non-scaling-stroke"
					d="M100 20 C96 -3 4 -3 0 18 M0 18 l-2.2 -7 M0 18 l3.4 -6"
				/>
			</svg>
			<span className="relative -top-3.25 bg-panel px-1.5 text-xs font-semibold whitespace-nowrap">
				{times === 1 ? "sent back once" : `sent back ${times} times`}
			</span>
		</span>
	);
}
