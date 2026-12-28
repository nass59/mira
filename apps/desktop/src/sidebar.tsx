import type { Snapshot, Try } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import type { ReactNode } from "react";
import logo from "../src-tauri/icons/128x128.png?no-inline";
import { projectName, usd } from "./format.ts";
import { StatusLine } from "./status-line.tsx";
import { Swatch } from "./swatch.tsx";
import { costOn, dailyLimits, startedOn } from "./task-view.ts";

export type Screen = "home" | "world" | "history";

type Props = {
	screen: Screen;
	onScreen: (screen: Screen) => void;
	tries: Try[];
	tasks: Task[];
	// Undefined until the core answers.
	snapshot: Pick<Snapshot, "github" | "factoryOn"> | undefined;
	project: string | null;
	onProject: (project: string | null) => void;
	colours: ReadonlyMap<string, string>;
	now: number;
};

// Not a project's name: those are `owner/repo`.
const ALL = "all";

const SCREENS: Record<Screen, string> = { home: "Home", world: "World", history: "History" };

const ICONS: Record<Screen, ReactNode> = {
	home: (
		<path d="M8 1.6 1.8 6.7v6.2c0 .8.6 1.4 1.4 1.4h2.9v-3.8h3.8v3.8h2.9c.8 0 1.4-.6 1.4-1.4V6.7z" />
	),
	world: (
		<>
			<path d="M8 1.3 14.3 4.7 8 8.1 1.7 4.7z" />
			<path d="M1.5 6 7.4 9.2v5.5L1.5 11.5z" opacity=".75" />
			<path d="M14.5 6 8.6 9.2v5.5l5.9-3.2z" opacity=".5" />
		</>
	),
	history: (
		<path
			d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM7.2 4.5h1.6v3.2l2.2 1.5-.9 1.3-2.9-2z"
			fillRule="evenodd"
		/>
	),
};

// Only the screen has a filled row, so it is clear where you are. The project is a filter on it.
const ITEM =
	"flex min-h-8.5 items-center gap-2.75 rounded-md px-2.5 py-1 text-start font-medium text-soft hover:bg-hover hover:text-ink";

export function Sidebar({
	screen,
	onScreen,
	tries,
	tasks,
	snapshot,
	project,
	onProject,
	colours,
	now,
}: Props) {
	const projects = [...new Set(tries.map((aTry) => aTry.project))].sort();
	const waiting = tasks.filter(({ latest }) => latest.needsYou);
	const waitingIn = (name: string) => waiting.filter((task) => task.project === name).length;

	return (
		// The window's own buttons are above the logo.
		<aside className="flex flex-col gap-5.5 overflow-y-auto pt-8.5 pl-3" data-tauri-drag-region>
			<p
				className="flex flex-none cursor-default items-center gap-2.5 px-1.5 text-lg font-semibold tracking-[-0.01em] select-none"
				data-tauri-drag-region
			>
				<img src={logo} alt="" className="pointer-events-none size-7" />
				Mira
			</p>
			<nav aria-label="Screens" className="grid flex-none gap-0.5">
				{(["home", "world", "history"] as const).map((name, index) => (
					<button
						key={name}
						type="button"
						className={`${ITEM} aria-[current]:bg-raised aria-[current]:text-ink aria-[current]:inset-ring aria-[current]:inset-ring-line`}
						aria-current={name === screen ? "page" : undefined}
						// `Screens` listens to these keys.
						aria-keyshortcuts={`Meta+${index + 1}`}
						title={`⌘${index + 1}`}
						onClick={() => onScreen(name)}
					>
						<svg viewBox="0 0 16 16" className="size-4 fill-current" aria-hidden="true">
							{ICONS[name]}
						</svg>
						{SCREENS[name]}
						{name === "home" ? (
							<Waiting count={project === null ? waiting.length : waitingIn(project)} />
						) : null}
					</button>
				))}
			</nav>
			{/* In a short window the projects scroll, so today and the status stay in view. */}
			<section className="min-h-15 flex-initial overflow-y-auto">
				<h2 id="projects" className="px-2.5 pb-1.5 text-sm font-medium text-soft">
					Projects
				</h2>
				<Listbox
					aria-labelledby="projects"
					className="grid w-auto gap-0.5 border-0 bg-transparent p-0"
					value={project ?? ALL}
					onValueChange={(value) =>
						onProject(typeof value === "string" && value !== ALL ? value : null)
					}
				>
					<ProjectItem value={ALL} label="All projects" />
					{projects.map((name) => (
						<ProjectItem
							key={name}
							value={name}
							label={projectName(name)}
							colour={colours.get(name)}
							waiting={waitingIn(name)}
						/>
					))}
				</Listbox>
			</section>
			<Today tries={tries} project={project} colours={colours} now={now} />
			{snapshot === undefined ? null : (
				<StatusLine github={snapshot.github} factoryOn={snapshot.factoryOn} now={now} />
			)}
		</aside>
	);
}

function Waiting({ count }: { count: number }) {
	return count === 0 ? null : (
		<span className="ml-auto min-w-5.5 rounded-full bg-you px-1.75 py-px text-center text-xs font-bold text-on-you">
			{count} <span className="sr-only">waiting</span>
		</span>
	);
}

type TodayProps = Pick<Props, "tries" | "project" | "colours" | "now">;

const CARD =
	"mt-auto grid flex-none gap-1.5 rounded-xl border border-line bg-page px-3.5 pt-3.25 pb-3.75 text-sm text-soft";
const CARD_LINE = "flex justify-between whitespace-nowrap";
const AMOUNT =
	"flex items-baseline gap-1.5 text-xl leading-[1.2] font-medium tracking-[-0.02em] whitespace-nowrap text-ink data-[close=true]:text-warn";

// From here on, a limit is close.
const CLOSE = 0.8;

function Today({ tries, project, colours, now }: TodayProps) {
	const spent = costOn(tries, now);
	const limits = dailyLimits(tries, project);

	if (limits === undefined) {
		return (
			<div className={CARD}>
				<p className={CARD_LINE}>Spent today</p>
				<p className={AMOUNT}>{usd(spent)}</p>
			</div>
		);
	}

	const started = startedOn(tries, now);

	return (
		<div className={CARD}>
			<p className={CARD_LINE}>Spent today</p>
			<p className={AMOUNT} data-close={spent >= limits.usd * CLOSE}>
				{usd(spent)}{" "}
				<small className="text-xs font-normal tracking-normal text-soft">of ${limits.usd}</small>
			</p>
			<div
				className="mb-1.5 flex h-2 gap-0.5 overflow-hidden rounded-[4px] bg-hatch"
				aria-hidden="true"
			>
				{[...colours].map(([name, colour]) => {
					const cost = costOn(
						tries.filter((aTry) => aTry.project === name),
						now,
					);

					return cost === 0 ? null : (
						// The width and the project's colour are data, not state.
						<i
							key={name}
							className="flex-none"
							style={{
								inlineSize: `${(cost / limits.usd) * 100}%`,
								background: `var(--${colour})`,
							}}
						/>
					);
				})}
			</div>
			<p
				className={`${CARD_LINE} data-[close=true]:text-warn`}
				data-close={started >= limits.tries * CLOSE}
			>
				<span>Tries today</span>{" "}
				<span>
					{started} of {limits.tries}
				</span>
			</p>
			<div className="flex gap-0.75" aria-hidden="true">
				{Array.from({ length: limits.tries }, (_, index) => (
					<i
						key={index}
						className={`h-2 flex-1 rounded-[3px] ${index < started ? "bg-ink" : "bg-hatch"}`}
					/>
				))}
			</div>
		</div>
	);
}

type ProjectItemProps = {
	value: string;
	label: string;
	colour?: string | undefined;
	waiting?: number;
};

function ProjectItem({ value, label, colour, waiting = 0 }: ProjectItemProps) {
	return (
		<ListboxItem
			value={value}
			className={`${ITEM} data-selected:font-[650] data-selected:text-ink`}
			aria-label={waiting === 0 ? label : `${label}, ${waiting} waiting`}
		>
			<span className="mx-[3.5px] flex-none">
				<Swatch colour={colour} />
			</span>
			<span className="min-w-0 truncate">{label}</span>
			{waiting === 0 ? null : <span className="ml-auto text-xs font-normal">{waiting}</span>}
		</ListboxItem>
	);
}
