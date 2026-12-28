import type { Snapshot, Try } from "@mira/contract/api";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { projectName, usd } from "./format.ts";
import { StatusLine } from "./status-line.tsx";
import { costOn, dailyLimits, isRunning, startedOn } from "./task-view.ts";

export type Screen = "now" | "world" | "history";

type Props = {
	screen: Screen;
	onScreen: (screen: Screen) => void;
	tries: Try[];
	// Undefined until the core answers.
	snapshot: Pick<Snapshot, "github" | "factoryOn"> | undefined;
	project: string | null;
	onProject: (project: string | null) => void;
	// The World draws each project in its colour, so its names carry them. Undefined on the other screens.
	colours: ReadonlyMap<string, string> | undefined;
	now: number;
};

// Not a project's name: those are `owner/repo`.
const ALL = "all";

const SCREENS: Record<Screen, string> = { now: "Now", world: "World", history: "History" };

export function Sidebar({
	screen,
	onScreen,
	tries,
	snapshot,
	project,
	onProject,
	colours,
	now,
}: Props) {
	const projects = [...new Set(tries.map((aTry) => aTry.project))].sort();
	const running = tries.filter(isRunning);

	return (
		<aside className="sidebar">
			<p className="brand">Mira</p>
			<nav aria-label="Screens">
				{(["now", "world", "history"] as const).map((name) => (
					<button
						key={name}
						type="button"
						aria-current={name === screen ? "page" : undefined}
						onClick={() => onScreen(name)}
					>
						{SCREENS[name]}
					</button>
				))}
			</nav>
			<section>
				<h2 id="projects">Projects</h2>
				<Listbox
					aria-labelledby="projects"
					value={project ?? ALL}
					onValueChange={(value) =>
						onProject(typeof value === "string" && value !== ALL ? value : null)
					}
				>
					<ProjectItem value={ALL} label="All projects" running={running.length} />
					{projects.map((name) => (
						<ProjectItem
							key={name}
							value={name}
							label={projectName(name)}
							colour={colours?.get(name)}
							running={running.filter((aTry) => aTry.project === name).length}
						/>
					))}
				</Listbox>
			</section>
			<Today tries={tries} project={project} now={now} />
			{snapshot === undefined ? null : (
				<StatusLine github={snapshot.github} factoryOn={snapshot.factoryOn} now={now} />
			)}
		</aside>
	);
}

function Today({ tries, project, now }: Pick<Props, "tries" | "project" | "now">) {
	const spent = costOn(tries, now);
	const limits = dailyLimits(tries, project);

	if (limits === undefined) {
		return (
			<div className="today">
				<p>
					<span>Spent today</span> <strong>{usd(spent)}</strong>
				</p>
			</div>
		);
	}

	const started = startedOn(tries, now);

	return (
		<div className="today">
			<Gauge
				label="Spent today"
				value={spent}
				max={limits.usd}
				text={usd(spent)}
				of={`$${limits.usd}`}
			/>
			<Gauge
				label="Tries today"
				value={started}
				max={limits.tries}
				text={`${started}`}
				of={`${limits.tries}`}
			/>
		</div>
	);
}

type GaugeProps = { label: string; value: number; max: number; text: string; of: string };

function Gauge({ label, value, max, text, of }: GaugeProps) {
	return (
		<div>
			<p>
				<span>{label}</span>
				<span>
					<strong>{text}</strong> <span className="muted">of {of}</span>
				</span>
			</p>
			{/* The last fifth is close to the limit. */}
			<meter
				aria-label={label}
				value={value}
				max={max}
				high={max * 0.8}
				optimum={0}
				aria-valuetext={`${text} of ${of}`}
			/>
		</div>
	);
}

type ProjectItemProps = {
	value: string;
	label: string;
	colour?: string | undefined;
	running: number;
};

function ProjectItem({ value, label, colour, running }: ProjectItemProps) {
	return (
		<ListboxItem value={value} aria-label={running === 0 ? label : `${label}, ${running} running`}>
			{colour === undefined ? null : (
				<span className="swatch" style={{ background: `var(--${colour})` }} />
			)}
			<span className="cut">{label}</span>
			{running === 0 ? null : <span className="count">{running}</span>}
		</ListboxItem>
	);
}
