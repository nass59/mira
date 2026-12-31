import type { Snapshot } from "@mira/contract/api";
import type { Log } from "@mira/contract/factory-log";
import type { Handshake } from "@mira/contract/handshake";
import type { Task } from "@mira/core/tasks";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { type PointerEvent, type ReactNode, use, useEffect, useRef, useState } from "react";
import { fetchRecent } from "../core-api.ts";
import { moment as momentText, projectName } from "../format.ts";
import { Notice } from "../notice.tsx";
import { ProjectIconsContext } from "../project-icon.tsx";
import { SnoozesContext } from "../snooze.tsx";
import { asleepOf } from "../snoozes.ts";
import {
	type Crate,
	cratesAt,
	countsOf,
	type Floor,
	floorAt,
	type Machine,
	type Pace,
	titleOf,
} from "./floor.ts";
import { QUEUE, TRAY } from "./layout.ts";
import type { Target } from "./machine.ts";
import { BUTTON, Memory } from "./memory.tsx";
import { type Replay, spansOf, useReplay } from "./replay.ts";
import { Rows, stationText, statusOf } from "./rows.tsx";
import type { Look, WorldScene } from "./scene.ts";

type Props = {
	core: Handshake | undefined;
	// Of all projects, also the hidden ones.
	snapshot: Snapshot;
	hidden: string[];
	// The tasks of the projects shown.
	tasks: Task[];
	project: string | null;
	onProject: (project: string | null) => void;
	colours: ReadonlyMap<string, string>;
	now: number;
	onOpen: (key: string) => void;
};

export const WORLD = "grid flex-1 grid-rows-[auto_minmax(340px,1fr)_auto] gap-3.5";
export const WORLD_TOP = "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1";
// The scene's own dark, as it comes out of its light, so the picture does not change colour once it is drawn.
export const PICTURE =
	"relative overflow-hidden rounded-lg border border-line bg-floor text-ink always-dark";

// The factory as a dark floor, with a steel machine for each project (ADR-0026).
export function World({
	core,
	snapshot,
	hidden,
	tasks,
	project,
	onProject,
	colours,
	now,
	onOpen,
}: Props) {
	const spans = spansOf(
		tasks.flatMap(({ tries }) => tries),
		now,
	);
	const replay = useReplay(spans, now);
	const { logs, failed } = useRecent(core, snapshot, replay.moment !== null);
	// It stays at now until the logs are here.
	const moment = logs === undefined ? null : replay.moment;
	const asleep = asleepOf(use(SnoozesContext).snoozes, now);
	const floor = floorAt(
		moment === null
			? { snapshot, hidden, asleep, now }
			: { snapshot, hidden, asleep: new Set(), now: moment, past: logs },
	);
	const { machines, isOn } = floor;
	const mine = machines.filter((machine) => project === null || machine.project === project);
	const today = titleOf(mine, isOn);
	const title = moment === null ? today : pastTitle(replay, moment, now);
	const counts = moment === null ? countsOf(mine) : today;
	// A station is one of the project it was chosen on.
	const [chosen, setChosen] = useState<Look>({ project: null, station: null });
	const isThere = mine[0]?.layout.stations.some(({ name }) => name === chosen.station) === true;
	const station = chosen.project === project && isThere ? chosen.station : null;
	const look: Look = { project: mine.length === 0 ? null : project, station };
	const back = () => (station === null ? onProject(null) : setChosen({ project, station: null }));

	useShortcut("escape", back, { when: () => project !== null });

	// Up next has no page in Mira yet, so it opens on GitHub.
	function open(of: string, { key, issue, place, isGoing }: Crate) {
		const isQueued = place === QUEUE && !isGoing;

		if (tasks.some((task) => task.key === key) && !isQueued) {
			onOpen(key);
		} else {
			openIssue({ project: of, issue });
		}
	}

	function choose({ project: next, station: name, crate: key }: Target) {
		if (next !== project) {
			onProject(next);

			return;
		}

		const crate = mine[0]?.crates.find((one) => one.key === key);

		if (crate === undefined) {
			setChosen({ project, station: name ?? station });
		} else {
			open(next, crate);
		}
	}

	return (
		<div className={WORLD} data-full="world">
			<header className={WORLD_TOP}>
				<h1>{title}</h1>
				{title === counts || mine.length === 0 ? null : <p className="text-soft">{counts}</p>}
			</header>
			<div className="grid grid-rows-[minmax(0,1fr)_auto] gap-2">
				<Picture
					floor={floor}
					pace={paceOf(replay, moment)}
					look={look}
					title={title}
					colours={colours}
					onChoose={choose}
				>
					{project === null ? null : (
						<button type="button" className={`${BUTTON} absolute end-3 top-3`} onClick={back}>
							{station === null ? "All projects" : projectName(project)}
						</button>
					)}
				</Picture>
				<Memory replay={replay} spans={spans} colours={colours} now={now} />
			</div>
			<div className="grid gap-2" data-later>
				{failed ? (
					<Notice isAlert>Mira can't read the last day's logs, so it can't replay them.</Notice>
				) : null}
				{project !== null && mine.length === 0 && machines.length > 0 ? (
					<Notice>
						The factory has not worked on {projectName(project)} yet, so it has no machine.
					</Notice>
				) : null}
				<Rows
					floor={floor}
					look={look}
					moment={moment ?? now}
					onProject={(next) => onProject(next === project ? null : next)}
					onStation={(next) => setChosen({ project, station: next === station ? null : next })}
					onOpen={open}
				/>
			</div>
		</div>
	);
}

function paceOf({ isPlaying }: Replay, moment: number | null): Pace {
	if (moment === null) {
		return "live";
	}

	return isPlaying ? "playing" : "sought";
}

function pastTitle({ isPlaying }: Replay, moment: number, now: number): string {
	const at = momentText(new Date(moment).toISOString(), now);

	return isPlaying ? `Replaying ${at}` : `Back at ${at}`;
}

// The last day's logs, read only for a replay, and again when a new snapshot says there may be more.
// ponytail: the whole last day, about 300 kB, after each change. Send only what is new once that shows.
function useRecent(core: Handshake | undefined, snapshot: Snapshot, isWanted: boolean) {
	const [logs, setLogs] = useState<Log[]>();
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let stale = false;

		if (core === undefined || !isWanted) {
			return;
		}

		fetchRecent(core).then(
			(next) => {
				if (!stale) {
					setLogs(next);
					setFailed(false);
				}
			},
			(error: unknown) => {
				console.error(error);

				if (!stale) {
					setFailed(true);
				}
			},
		);

		return () => {
			stale = true;
		};
	}, [core, snapshot, isWanted]);

	return { logs, failed: failed && isWanted };
}

// The shell opens a click on a real link in the browser.
function openIssue({ project, issue }: { project: string; issue: string }) {
	const link = document.createElement("a");

	link.href = `https://github.com/${project}/issues/${issue}`;
	link.rel = "noreferrer";
	document.body.append(link);
	link.click();
	link.remove();
}

type PictureProps = {
	floor: Floor;
	pace: Pace;
	look: Look;
	title: string;
	colours: ReadonlyMap<string, string>;
	onChoose: (target: Target) => void;
	children: ReactNode;
};

function Picture({ floor, pace, look, title, colours, onChoose, children }: PictureProps) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const labels = useRef<HTMLDivElement>(null);
	const { letters } = use(ProjectIconsContext);
	const { scene, failed } = useScene(canvas, labels);
	const hands = useHands(scene, onChoose);

	// After each render, as the clock ticks: the scene builds again only what changed.
	useEffect(() => {
		const root = labels.current;

		if (scene !== undefined && root !== null) {
			scene.show(floor, pace, (project) => ({
				colour: colourOf(root, colours.get(project) ?? "project-other"),
				letters: letters.get(project) ?? projectName(project).charAt(0).toUpperCase(),
			}));
			scene.look(look);
		}
	});

	return (
		<div className={PICTURE}>
			{failed ? (
				<p className="grid size-full place-items-center px-6 text-soft" role="status">
					World can't be drawn in 3D on this Mac.
				</p>
			) : (
				<canvas
					ref={canvas}
					className="absolute inset-0 size-full touch-none"
					role="img"
					aria-label={`The factory: ${title}`}
					{...hands}
				/>
			)}
			{/* The rows under the picture say all of this, and more. */}
			<div
				ref={labels}
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 overflow-hidden"
			>
				{failed
					? null
					: floor.machines.flatMap((machine) =>
							labelsOf(machine, look, (project) => onChoose({ project })),
						)}
			</div>
			{scene === undefined || failed ? null : (
				<div className="absolute end-3 bottom-3 flex gap-1.5">
					<TurnButton label="Turn left" onClick={() => scene.turn(TURN_BY)} />
					<TurnButton label="Turn right" isMirrored onClick={() => scene.turn(-TURN_BY)} />
				</div>
			)}
			{children}
		</div>
	);
}

// A quarter of the way from the middle to either side, in radians.
const TURN_BY = 0.275;

type TurnButtonProps = { label: string; isMirrored?: boolean; onClick: () => void };

// For a hand that can't drag, and for the keyboard.
function TurnButton({ label, isMirrored = false, onClick }: TurnButtonProps) {
	return (
		<button
			type="button"
			className={`${BUTTON} grid size-8 place-items-center p-0!`}
			aria-label={label}
			title={label}
			onClick={onClick}
		>
			<svg
				viewBox="0 0 16 16"
				className={`size-4 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round] ${isMirrored ? "-scale-x-100" : ""}`}
				aria-hidden="true"
			>
				<path d="M5.2 3 2.4 5.8l2.8 2.8" />
				<path d="M2.4 5.8h6.4a3.9 3.9 0 0 1 0 7.8H6.4" />
			</svg>
		</button>
	);
}

// three.js is large, so it only loads with World.
function useScene(
	canvas: React.RefObject<HTMLCanvasElement | null>,
	labels: React.RefObject<HTMLDivElement | null>,
) {
	const [scene, setScene] = useState<WorldScene>();
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let made: WorldScene | undefined;
		let stale = false;

		async function start() {
			const { createScene } = await import("./scene.ts");

			if (!stale && canvas.current !== null && labels.current !== null) {
				made = createScene(canvas.current, labels.current);
				setScene(made);
			}
		}

		start().catch((error: unknown) => {
			console.error(error);
			setFailed(true);
		});

		return () => {
			stale = true;
			made?.dispose();
		};
	}, [canvas, labels]);

	return { scene, failed };
}

const DRAG_FROM = 4;

// A click chooses, and a drag turns the camera.
function useHands(scene: WorldScene | undefined, onChoose: (target: Target) => void) {
	const drag = useRef<{ x: number; hasMoved: boolean } | null>(null);

	return {
		onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
			// The menu of a right click keeps the release to itself, so the camera would go on turning.
			if (event.button !== 0 || event.ctrlKey) {
				return;
			}

			drag.current = { x: event.clientX, hasMoved: false };
			event.currentTarget.setPointerCapture(event.pointerId);
		},
		onPointerMove({ currentTarget, clientX, clientY }: PointerEvent<HTMLCanvasElement>) {
			if (drag.current === null) {
				currentTarget.style.cursor =
					scene?.under(clientX, clientY) === undefined ? "grab" : "pointer";

				return;
			}

			const moved = clientX - drag.current.x;

			drag.current.hasMoved ||= Math.abs(moved) > DRAG_FROM;

			if (drag.current.hasMoved) {
				scene?.turn(-moved * 0.005);
				drag.current.x = clientX;
			}
		},
		onPointerUp({ clientX, clientY }: PointerEvent<HTMLCanvasElement>) {
			const isClick = drag.current?.hasMoved === false;
			const target = isClick ? scene?.under(clientX, clientY) : undefined;

			drag.current = null;

			if (target !== undefined) {
				onChoose(target);
			}
		},
		// After a release too, and when the window loses the pointer.
		onLostPointerCapture() {
			drag.current = null;
		},
	};
}

// The dark one of a project's two colours, as `element` shows it.
function colourOf(element: HTMLElement, name: string): string {
	element.style.color = `var(--${name})`;

	const { color } = getComputedStyle(element);

	element.style.color = "";

	return color;
}

// The scene moves each label over its place, and shows it from then on.
const LABEL =
	"invisible absolute top-0 left-0 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap will-change-transform";

function labelsOf(
	machine: Machine,
	{ project: chosen, station }: Look,
	onProject: (project: string) => void,
): ReactNode[] {
	const { project, crates, layout } = machine;
	const label = (place: string, text: string, tone: string) => (
		<span
			key={`${project} ${place}`}
			data-place={`${project} ${place}`}
			className={`${LABEL} ${tone}`}
		>
			{text}
		</span>
	);
	const waiting = cratesAt(machine, TRAY).length;
	const inTray =
		waiting === 0 ? [] : [label(TRAY, `${waiting} waiting for you`, "bg-you text-on-you")];

	if (chosen === null) {
		const text = statusOf(machine);

		return [
			<button
				key={project}
				type="button"
				tabIndex={-1}
				data-place={`${project} `}
				className={`${LABEL} pointer-events-auto ${crates.some(({ isAtWork }) => isAtWork) ? RUNNING : PLAIN}`}
				onClick={() => onProject(project)}
			>
				{/* The label of the machine in front can hide its sign. */}
				<strong className="inline-block max-w-40 truncate align-bottom font-bold">
					{projectName(project)}
				</strong>{" "}
				<span className="font-medium">{text}</span>
			</button>,
			...inTray,
		];
	}

	if (project !== chosen) {
		return [];
	}

	const next = cratesAt(machine, QUEUE).filter(({ isGoing }) => !isGoing).length;
	const stations = layout.stations
		.filter(({ name }) => station === null || name === station)
		.flatMap(({ name }) => {
			const [first] = cratesAt(machine, name);

			return first === undefined
				? []
				: [label(name, stationText(machine, name), first.isAtWork ? RUNNING : PLAIN)];
		});

	return [
		...stations,
		...(station === null ? inTray : []),
		...(station === null && next > 0 ? [label(QUEUE, `${next} up next`, PLAIN)] : []),
	];
}

const RUNNING = "bg-work text-on-you";
const PLAIN = "bg-raised text-ink";
