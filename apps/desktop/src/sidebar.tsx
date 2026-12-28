import type { Snapshot, Try } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import type { ReactNode } from "react";
import logo from "../src-tauri/icons/128x128.png?no-inline";
import { projectName, usd } from "./format.ts";
import { StatusLine } from "./status-line.tsx";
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
		<aside className="sidebar" data-tauri-drag-region>
			<p className="brand" data-tauri-drag-region>
				<img src={logo} alt="" />
				Mira
			</p>
			<nav aria-label="Screens">
				{(["home", "world", "history"] as const).map((name) => (
					<button
						key={name}
						type="button"
						aria-current={name === screen ? "page" : undefined}
						onClick={() => onScreen(name)}
					>
						<svg viewBox="0 0 16 16" aria-hidden="true">
							{ICONS[name]}
						</svg>
						{SCREENS[name]}
						{name === "home" ? (
							<Waiting count={project === null ? waiting.length : waitingIn(project)} />
						) : null}
					</button>
				))}
			</nav>
			<section className="projects">
				<h2 id="projects">Projects</h2>
				<Listbox
					aria-labelledby="projects"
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
		<span className="count">
			{count} <span className="spoken">waiting</span>
		</span>
	);
}

type TodayProps = Pick<Props, "tries" | "project" | "colours" | "now">;

// From here on, a limit is close.
const CLOSE = 0.8;

function Today({ tries, project, colours, now }: TodayProps) {
	const spent = costOn(tries, now);
	const limits = dailyLimits(tries, project);

	if (limits === undefined) {
		return (
			<div className="today">
				<p>Spent today</p>
				<p className="amount">{usd(spent)}</p>
			</div>
		);
	}

	const started = startedOn(tries, now);

	return (
		<div className="today">
			<p>Spent today</p>
			<p className="amount" data-close={spent >= limits.usd * CLOSE}>
				{usd(spent)} <small className="muted">of ${limits.usd}</small>
			</p>
			<div className="spend" aria-hidden="true">
				{[...colours].map(([name, colour]) => {
					const cost = costOn(
						tries.filter((aTry) => aTry.project === name),
						now,
					);

					return cost === 0 ? null : (
						// The width and the project's colour are data, not state.
						<i
							key={name}
							style={{
								inlineSize: `${(cost / limits.usd) * 100}%`,
								background: `var(--${colour})`,
							}}
						/>
					);
				})}
			</div>
			<p data-close={started >= limits.tries * CLOSE}>
				<span>Tries today</span>{" "}
				<span>
					{started} of {limits.tries}
				</span>
			</p>
			<div className="pips" aria-hidden="true">
				{Array.from({ length: limits.tries }, (_, index) => (
					<i key={index} data-used={index < started} />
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
		<ListboxItem value={value} aria-label={waiting === 0 ? label : `${label}, ${waiting} waiting`}>
			<span
				className="swatch"
				style={colour === undefined ? undefined : { background: `var(--${colour})` }}
			/>
			<span className="cut">{label}</span>
			{waiting === 0 ? null : <span className="count">{waiting}</span>}
		</ListboxItem>
	);
}
