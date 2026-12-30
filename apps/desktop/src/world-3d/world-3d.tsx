import type { Snapshot } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { type PointerEvent, type ReactNode, use, useEffect, useRef, useState } from "react";
import { projectName } from "../format.ts";
import { Notice } from "../notice.tsx";
import { ProjectIconsContext } from "../project-icon.tsx";
import { SnoozesContext } from "../snooze.tsx";
import { asleepOf } from "../snoozes.ts";
import { stageName } from "../task-view.ts";
import { Doing, openIssue, WORLD, WORLD_TOP } from "../world/world.tsx";
import { cratesAt, countsOf, type Floor, floorAt, type Machine, titleOf } from "./floor.ts";
import { QUEUE, TRAY } from "./layout.ts";
import type { Target } from "./machine.ts";
import type { Look, WorldScene } from "./scene.ts";

type Props = {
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
	// More buttons, in the corner of the picture.
	children?: ReactNode;
};

// The factory as a dark floor, with a steel machine for each project (ADR-0026).
export function World3D({
	snapshot,
	hidden,
	tasks,
	project,
	onProject,
	colours,
	now,
	onOpen,
	children,
}: Props) {
	const asleep = asleepOf(use(SnoozesContext).snoozes, now);
	const floor = floorAt({ snapshot, hidden, asleep, now });
	const { machines, isOn } = floor;
	const mine = machines.filter((machine) => project === null || machine.project === project);
	const title = titleOf(mine, isOn);
	const counts = countsOf(mine);
	// A station is one of the project it was chosen on.
	const [chosen, setChosen] = useState<Look>({ project: null, station: null });
	const isThere = mine[0]?.layout.stations.some(({ name }) => name === chosen.station) === true;
	const station = chosen.project === project && isThere ? chosen.station : null;
	const back = () => (station === null ? onProject(null) : setChosen({ project, station: null }));

	useShortcut("escape", back, { when: () => project !== null });

	function choose({ project: next, station: name, crate: key }: Target) {
		if (next !== project) {
			onProject(next);

			return;
		}

		const crate = mine[0]?.crates.find((one) => one.key === key);

		if (crate === undefined) {
			setChosen({ project, station: name ?? station });
		} else if (tasks.some((task) => task.key === crate.key) && crate.place !== QUEUE) {
			onOpen(crate.key);
		} else {
			openIssue({ project: next, issue: crate.issue });
		}
	}

	return (
		<div className={WORLD} data-full="island">
			<header className={WORLD_TOP}>
				<h1>{title}</h1>
				{title === counts || mine.length === 0 ? null : <p className="text-soft">{counts}</p>}
			</header>
			<Picture
				floor={floor}
				look={{ project: mine.length === 0 ? null : project, station }}
				title={title}
				colours={colours}
				onChoose={choose}
				onProject={onProject}
			>
				<div className="absolute end-3 top-3 flex gap-2">
					{project === null ? null : (
						<button type="button" className={BUTTON} onClick={back}>
							{station === null ? "All projects" : projectName(project)}
						</button>
					)}
					{children}
				</div>
			</Picture>
			{project !== null && mine.length === 0 && machines.length > 0 ? (
				<Notice>
					The factory has not worked on {projectName(project)} yet, so it has no machine.
				</Notice>
			) : null}
			<Doing tasks={tasks} moment={now} onOpen={onOpen} />
		</div>
	);
}

export const BUTTON =
	"rounded-md border border-line bg-panel px-3 py-1.5 text-sm font-semibold text-ink hover:bg-hover";

type PictureProps = {
	floor: Floor;
	look: Look;
	title: string;
	colours: ReadonlyMap<string, string>;
	onChoose: (target: Target) => void;
	onProject: (project: string) => void;
	children: ReactNode;
};

function Picture({ floor, look, title, colours, onChoose, onProject, children }: PictureProps) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const labels = useRef<HTMLDivElement>(null);
	const { letters } = use(ProjectIconsContext);
	const { scene, failed } = useScene(canvas, labels);
	const hands = useHands(scene, onChoose);

	// After each render, as the clock ticks: the scene builds again only what changed.
	useEffect(() => {
		const root = labels.current;

		if (scene !== undefined && root !== null) {
			scene.show(floor, (project) => ({
				colour: colourOf(root, colours.get(project) ?? "project-other"),
				letters: letters.get(project) ?? projectName(project).charAt(0).toUpperCase(),
			}));
			scene.look(look);
		}
	});

	return (
		<div className="relative overflow-hidden rounded-lg border border-line bg-[#14161b] text-ink always-dark">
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
			<div ref={labels} className="pointer-events-none absolute inset-0 overflow-hidden">
				{failed ? null : floor.machines.flatMap((machine) => labelsOf(machine, look, onProject))}
			</div>
			{children}
		</div>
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
		onPointerCancel() {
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
				data-place={`${project} `}
				className={`${LABEL} pointer-events-auto ${crates.some(({ isAtWork }) => isAtWork) ? RUNNING : PLAIN}`}
				onClick={() => onProject(project)}
			>
				{/* The label of the machine in front can hide its sign. */}
				<strong className="font-bold">{projectName(project)}</strong>{" "}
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
			const [first, ...others] = cratesAt(machine, name);

			return first === undefined
				? []
				: [
						label(
							name,
							others.length === 0 ? first.says : `${others.length + 1} here`,
							first.isAtWork ? RUNNING : PLAIN,
						),
					];
		});

	return [
		...stations,
		...(station === null ? inTray : []),
		...(station === null && next > 0 ? [label(QUEUE, `${next} up next`, PLAIN)] : []),
	];
}

const RUNNING = "bg-work text-on-you";
const PLAIN = "bg-raised text-ink";

// What goes on in a machine, for the view of all of them.
function statusOf(machine: Machine): string {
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
