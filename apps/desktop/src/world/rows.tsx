import { projectName } from "../format.ts";
import { titleOf } from "../task-button.tsx";
import { liveOf, spentOn, stageName } from "../task-view.ts";
import { type Crate, cratesAt, type Floor, type Machine } from "./floor.ts";
import { QUEUE, TRAY } from "./layout.ts";
import type { Look } from "./scene.ts";

type Props = {
	floor: Floor;
	look: Look;
	// Now, or the moment of a replay.
	moment: number;
	onProject: (project: string) => void;
	onStation: (name: string) => void;
	onOpen: (project: string, crate: Crate) => void;
};

// All that the picture says and does, for the keyboard, a screen reader, and a Mac that can't draw it.
export function Rows({ floor, look, moment, onProject, onStation, onOpen }: Props) {
	const { machines, tasks } = floor;
	const mine = machines.filter(({ project }) => look.project === null || project === look.project);
	const chosen = look.project === null ? undefined : mine[0];
	const crates = mine
		.flatMap(({ project, crates: all }) => all.map((crate) => ({ project, crate })))
		.filter(({ crate }) => look.station === null || crate.place === look.station)
		.sort((a, b) => rankOf(a.crate) - rankOf(b.crate));

	if (machines.length === 0) {
		return null;
	}

	return (
		<section aria-label="Machines" className="grid gap-2">
			<ul className={STRIP}>
				{machines.map((machine) => (
					<li key={machine.project}>
						<button
							type="button"
							className={PLACE}
							aria-pressed={machine.project === look.project}
							onClick={() => onProject(machine.project)}
						>
							<strong className="font-semibold">{projectName(machine.project)}</strong>{" "}
							<span className="text-soft">{allOf(machine)}</span>
						</button>
					</li>
				))}
			</ul>
			{chosen === undefined ? null : (
				<ul className={STRIP} aria-label={`Stations of ${projectName(chosen.project)}`}>
					{chosen.layout.stations.map(({ name }) => (
						<li key={name}>
							<button
								type="button"
								className={PLACE}
								aria-pressed={name === look.station}
								onClick={() => onStation(name)}
							>
								{stageName(name)} <span className="text-soft">{stationText(chosen, name)}</span>
							</button>
						</li>
					))}
				</ul>
			)}
			{/* As tall with any number of rows, so the picture stays as it is during a replay. */}
			<div className="@container h-44 overflow-y-auto rounded-lg border border-line bg-panel">
				{crates.length === 0 ? <p className="px-4 py-2 text-soft">No task here</p> : null}
				<ul aria-label="Tasks on the machines">
					{crates.map(({ project, crate }) => {
						const task = tasks.get(crate.key);
						const isQueued = crate.place === QUEUE && !crate.isGoing;
						const live = task && crate.isGoing ? liveOf(task.latest, moment) : undefined;

						return (
							<li key={crate.key} className={ROW}>
								<span className={`text-sm font-semibold ${toneOf(crate)}`}>{placeOf(crate)}</span>
								<div className="min-w-0 @max-[600px]:col-span-full @max-[600px]:row-start-2">
									<button
										type="button"
										// Holds the words for a screen reader, which would make the list scroll sideways.
										className="relative block max-w-full truncate text-start hover:underline hover:underline-offset-2"
										dir="auto"
										onClick={() => onOpen(project, crate)}
									>
										{titleOf(crate)}
										{isQueued ? <span className="sr-only">, on GitHub</span> : null}
									</button>
									{live === undefined ? null : (
										<p className="truncate text-soft">
											{crate.isAtWork && task?.latest.state !== "working" ? (
												crate.says
											) : (
												<>
													<strong className="font-[550]">{live.label}</strong> {live.detail}
												</>
											)}
										</p>
									)}
								</div>
								<span className="text-end wrap-anywhere text-soft">
									{projectName(project)} #{crate.issue}
									{task === undefined || isQueued ? null : ` · ${spentOn(task)}`}
								</span>
							</li>
						);
					})}
				</ul>
			</div>
		</section>
	);
}

const STRIP = "flex flex-wrap gap-1.5";
const PLACE =
	"rounded-md border border-line bg-panel px-2.5 py-1 text-start text-sm wrap-anywhere hover:bg-hover aria-pressed:border-work aria-pressed:bg-work-wash";
// Without room for three columns, the title gets a line of its own.
const ROW =
	"grid grid-cols-[128px_minmax(0,1fr)_fit-content(40%)] items-baseline gap-3 border-line px-4 py-2 not-first:border-t @max-[600px]:grid-cols-[auto_minmax(0,1fr)] @max-[600px]:gap-y-0.5";

// What runs first, then what waits for you, then what comes next.
function rankOf({ isGoing, place }: Crate): number {
	if (isGoing) {
		return 0;
	}

	return place === TRAY ? 1 : 2;
}

function placeOf({ place, isGoing, says }: Crate): string {
	if (place === TRAY) {
		return says;
	}

	if (place === QUEUE) {
		return isGoing ? "Starting" : "Up next";
	}

	return stageName(place);
}

function toneOf({ place, isAtWork }: Crate): string {
	if (place === TRAY) {
		return "text-warn";
	}

	return isAtWork ? "text-work" : "text-soft";
}

const allOf = (machine: Machine): string => {
	const waiting = cratesAt(machine, TRAY).length;

	return waiting === 0 ? statusOf(machine) : `${statusOf(machine)}, ${waiting} waiting for you`;
};

// What is at a station, or nothing.
export function stationText(machine: Machine, name: string): string {
	const [first, ...others] = cratesAt(machine, name);

	if (first === undefined) {
		return "";
	}

	return others.length === 0 ? first.says : `${others.length + 1} here`;
}

// What goes on in a machine, for the view of all of them.
export function statusOf(machine: Machine): string {
	const { crates, layout, isAtLimit } = machine;
	const working = layout.stations
		.filter(({ name }) => cratesAt(machine, name).some(({ isAtWork }) => isAtWork))
		.map(({ name }) => stageName(name));
	const next = cratesAt(machine, QUEUE).length;

	if (working.length > 0) {
		return `${working.join(", ")} running`;
	}

	if (isAtLimit) {
		return "Day's limit reached";
	}

	if (crates.length === 0) {
		return "Quiet";
	}

	return next === 0 ? "Nothing running" : `${next} up next`;
}
