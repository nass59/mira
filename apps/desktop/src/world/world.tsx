import "./world.css";
import type { Snapshot } from "@mira/contract/api";
import type { Log } from "@mira/contract/factory-log";
import type { Handshake } from "@mira/contract/handshake";
import { logsAt, triesAt } from "@mira/core/moment";
import { isRunning, keyOf, type Task, tasksOf } from "@mira/core/tasks";
import { use, useEffect, useRef, useState } from "react";
import { fetchRecent } from "../core-api.ts";
import { clock, moment as momentText } from "../format.ts";
import { Notice } from "../notice.tsx";
import { SnoozesContext } from "../snooze.tsx";
import { asleepOf } from "../snoozes.ts";
import { TaskButton } from "../task-button.tsx";
import { Row } from "../task-row.tsx";
import { liveOf, spentOn, stageName } from "../task-view.ts";
import { useCamera, WHOLE_VIEW_BOX } from "./camera.ts";
import { Crate } from "./crate.tsx";
import { BackGarden, Belts, Cab, FrontGarden, Ground, Walls, Yard } from "./island.tsx";
import { Dot, Face, Line, type Point } from "./iso.tsx";
import { type PlaceName, type Rooms, roomsFor, YARD, YOU } from "./map.ts";
import { Memory } from "./memory.tsx";
import { type Replay, spansOf, useReplay } from "./replay.ts";
import { busiestRoom, type Scene, sceneAt } from "./scene.ts";
import { Bubble, Coins, Night, Signs } from "./signs.tsx";
import { skyAt } from "./sky.ts";
import { Desk, Robot, Scanner, WallBoards } from "./workers.tsx";

type Props = {
	core: Handshake | undefined;
	snapshot: Snapshot;
	// The colour of each project, the same whichever projects are shown.
	colours: ReadonlyMap<string, string>;
	now: number;
	onOpen: (key: string) => void;
	// More buttons, next to those of the camera.
	children?: React.ReactNode;
};

// The factory as an island. Rooms are steps, robots are agents, crates are issues.
export function World({ core, snapshot, ...others }: Props) {
	const { logs, failed } = useRecent(core, snapshot);

	return (
		<>
			{failed ? (
				<Notice isAlert>
					Mira can't read the last day's logs right now, so the island may miss some things.
				</Notice>
			) : null}
			<Island snapshot={snapshot} logs={logs} {...others} />
		</>
	);
}

// ponytail: the whole last day, about 300 kB, after each change. Send only what is new once that shows.
function useRecent(core: Handshake | undefined, snapshot: Snapshot) {
	const [logs, setLogs] = useState<Log[]>([]);
	const [failed, setFailed] = useState(false);

	// A new snapshot is when the logs may hold more.
	useEffect(() => {
		let stale = false;

		if (core === undefined) {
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
	}, [core, snapshot]);

	return { logs, failed };
}

export const WORLD = "world grid flex-1 grid-rows-[auto_minmax(340px,1fr)_auto] gap-3.5";
export const WORLD_TOP = "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1";
export const SCENE = "scene rounded-lg border border-line";

type IslandProps = Omit<Props, "core"> & { logs: Log[] };

export function Island({ snapshot, logs, colours, now, onOpen, children }: IslandProps) {
	const spans = spansOf(snapshot.tries, now);
	const replay = useReplay(spans, now);
	const moment = replay.moment ?? now;
	const isPast = replay.moment !== null;
	const asleep = asleepOf(use(SnoozesContext).snoozes, now);
	const tries = isPast
		? triesAt(logs, snapshot.tries, moment)
		: snapshot.tries.map((aTry) => (asleep.has(keyOf(aTry)) ? { ...aTry, needsYou: false } : aTry));
	const tasks = tasksOf(tries);
	// GitHub only says what is labelled now.
	const queue = isPast ? [] : snapshot.queue;
	// Of every try shown, so the walls stay where they are during a replay.
	const rooms = roomsFor(snapshot.tries);
	const scene = sceneAt(rooms, tries, queue, isPast ? logsAt(logs, moment) : logs, moment);

	return (
		<div className={WORLD} data-full="island" data-past={isPast}>
			<header className={WORLD_TOP}>
				<h1>{isPast ? pastTitle(replay, now) : headline(tasks)}</h1>
				<p className="text-soft">
					{isPast ? headline(tasks) : today(now)} · Costs and merges: last 24 hours
				</p>
			</header>
			<Stage
				scene={scene}
				moment={moment}
				replay={replay}
				colours={colours}
				busiest={busiestRoom(rooms, tries)}
				onOpen={onOpen}
				buttons={children}
			>
				<Memory replay={replay} spans={spans} colours={colours} now={now} />
			</Stage>
			<Doing tasks={tasks} moment={moment} onOpen={onOpen} />
		</div>
	);
}

function headline(tasks: Task[]): string {
	if (tasks.length === 0) {
		return "No task yet";
	}

	const running = tasks.filter(({ latest }) => isRunning(latest)).length;

	if (running === 0) {
		return "Nothing is running";
	}

	return running === 1 ? "1 task running" : `${running} tasks running`;
}

function today(now: number): string {
	const day = new Date(now).toLocaleDateString("en-GB", {
		weekday: "long",
		day: "numeric",
		month: "long",
	});

	return `${day}, ${clock(now)}`;
}

function pastTitle({ moment, isPlaying }: Replay, now: number): string {
	const at = momentText(new Date(moment ?? now).toISOString(), now);

	return isPlaying ? `Replaying ${at}` : `Back at ${at}`;
}

type StageProps = {
	scene: Scene;
	moment: number;
	replay: Replay;
	colours: ReadonlyMap<string, string>;
	busiest: PlaceName | null;
	onOpen: (key: string) => void;
	buttons: React.ReactNode;
	children: React.ReactNode;
};

function Stage({ scene, moment, replay, colours, busiest, onOpen, buttons, children }: StageProps) {
	const svg = useRef<SVGSVGElement>(null);
	const { place, look, isFollowing, follow } = usePlace(busiest);
	const sky = skyAt(moment);
	const isWorking = scene.workers.some((worker) => worker.mood === "work");

	useCamera(svg, scene.rooms, place);

	return (
		// It takes the focus of a click anywhere on it, so Escape works after one.
		<div
			className={SCENE}
			data-sky={sky.name}
			data-working={isWorking}
			tabIndex={-1}
			onKeyDown={(event) => (event.key === "Escape" ? look(null) : undefined)}
		>
			<span
				className="orb"
				aria-hidden="true"
				style={{ insetInlineStart: `${sky.left}%`, insetBlockStart: `${sky.top}%` }}
			/>
			<svg ref={svg} role="group" aria-label="The factory" viewBox={WHOLE_VIEW_BOX}>
				<Drawing
					scene={scene}
					colours={colours}
					isPast={replay.moment !== null}
					isHurried={replay.isPlaying}
					onLook={(next) => look(next === place ? null : next)}
					onOpen={onOpen}
				/>
			</svg>
			<div className="camera">
				{place === null ? null : (
					<button type="button" onClick={() => look(null)}>
						Whole factory
					</button>
				)}
				<button type="button" aria-pressed={isFollowing} onClick={follow}>
					Follow the work
				</button>
				{buttons}
			</div>
			{children}
		</div>
	);
}

// Long enough in a room to see what happens there.
const STAY_MS = 3_500;

// Where the camera looks: the place you chose, or the one with the latest work.
function usePlace(busiest: PlaceName | null) {
	const [place, setPlace] = useState<PlaceName | null>(null);
	const [isFollowing, setFollowing] = useState(false);
	const arrivedAt = useRef(0);

	useEffect(() => {
		if (!isFollowing || busiest === place) {
			return;
		}

		// A browser waits for days when asked for a time far in the past.
		const wait = Math.max(0, arrivedAt.current + STAY_MS - Date.now());
		const timer = setTimeout(() => {
			arrivedAt.current = Date.now();
			setPlace(busiest);
		}, wait);

		return () => clearTimeout(timer);
	}, [isFollowing, busiest, place]);

	return {
		place,
		isFollowing,
		look(next: PlaceName | null) {
			setFollowing(false);
			setPlace(next);
		},
		follow() {
			arrivedAt.current = 0;
			setFollowing(!isFollowing);
		},
	};
}

type DrawingProps = {
	scene: Scene;
	colours: ReadonlyMap<string, string>;
	isPast: boolean;
	isHurried: boolean;
	onLook: (place: PlaceName) => void;
	onOpen: (key: string) => void;
};

// Back to front.
function Drawing({ scene, colours, isPast, isHurried, onLook, onOpen }: DrawingProps) {
	const { rooms, crates, workers, boards, costs } = scene;
	const lit = new Set<PlaceName>(
		workers.filter(({ mood }) => mood !== "idle").map((worker) => worker.room),
	);

	return (
		<>
			<Lights />
			<Ground />
			<Floors rooms={rooms} lit={lit} onLook={onLook} />
			<Walls rooms={rooms} />
			<WallBoards boards={boards} />
			<Yard />
			<YourPlace isLit={crates.some((crate) => crate.place === "you")} onLook={onLook} />
			<BackGarden />
			{workers.map(({ bench, mood }) => (
				<Robot key={bench} bench={bench} mood={mood} />
			))}
			{workers.map(({ room, bench, mood, skills }) => (
				<Desk key={bench} room={room} bench={bench} mood={mood} skills={skills.join(" ")} />
			))}
			<Night rooms={rooms} lit={lit} />
			<Belts />
			{crates.map((crate) => (
				<Crate
					key={crate.key}
					crate={crate}
					colour={colours.get(crate.project) ?? "project-other"}
					isHurried={isHurried}
					onOpen={() => (crate.place === "queue" ? openIssue(crate) : onOpen(crate.key))}
				/>
			))}
			<Cab />
			{workers
				.filter(({ room }) => room === "review")
				.map(({ bench, mood }) => (
					<Scanner key={bench} bench={bench} isOn={mood === "work"} />
				))}
			{rooms.map(({ name, x, w }) => (
				<Coins key={name} x={x + w / 2} amount={costs[name]} />
			))}
			<FrontGarden />
			{workers
				.filter(({ says }) => says !== "")
				.map((worker) => (
					<Bubble key={worker.bench} worker={worker} />
				))}
			<Signs scene={scene} isPast={isPast} onLook={onLook} />
		</>
	);
}

// The shell opens a click on a real link in the browser, and it does not know the ones of SVG.
export function openIssue({ project, issue }: { project: string; issue: string }) {
	const link = document.createElement("a");

	link.href = `https://github.com/${project}/issues/${issue}`;
	link.rel = "noreferrer";
	document.body.append(link);
	link.click();
	link.remove();
}

function Lights() {
	return (
		<defs>
			{["pool", "halo"].map((name) => (
				<radialGradient key={name} id={name}>
					<stop offset="0" stopColor="#ffdc97" stopOpacity={name === "pool" ? 0.34 : 0.6} />
					<stop offset="1" stopColor="#ffdc97" stopOpacity="0" />
				</radialGradient>
			))}
		</defs>
	);
}

type FloorsProps = {
	rooms: Rooms;
	lit: ReadonlySet<PlaceName>;
	onLook: (place: PlaceName) => void;
};

// Clicking a floor looks closer, as its sign does. The sign is the one for the keyboard.
function Floors({ rooms, lit, onLook }: FloorsProps) {
	return rooms.map(({ name, x, w }) => (
		<g key={name} className="floor" data-lit={lit.has(name)} onClick={() => onLook(name)}>
			<Face
				kind="inlay"
				points={[
					[x + 4, 3, 0],
					[x + w - 4, 3, 0],
					[x + w - 4, 92, 0],
					[x + 4, 92, 0],
				]}
			/>
			<Dot kind="bulb" at={[x + w - 15, 0, 77]} r={3} />
		</g>
	));
}

function YourPlace({ isLit, onLook }: { isLit: boolean; onLook: (place: PlaceName) => void }) {
	const { x, y, w, d } = YOU;
	const corners: Point[] = [
		[x, y, YARD],
		[x + w, y, YARD],
		[x + w, y + d, YARD],
		[x, y + d, YARD],
	];

	return (
		<g className="floor" data-place="you" data-lit={isLit} onClick={() => onLook("you")}>
			<Face kind="inlay" points={corners} />
			<Line kind="kerb" points={[...corners, ...corners.slice(0, 1)]} />
		</g>
	);
}

type DoingProps = { tasks: Task[]; moment: number; onOpen: (key: string) => void };

// The same, in words.
export function Doing({ tasks, moment, onOpen }: DoingProps) {
	const doing = tasks.filter(({ latest }) => isRunning(latest));

	return doing.length === 0 ? null : (
		<ul className="rounded-lg border border-line bg-panel" aria-label="Running tasks">
			{doing.map((task) => {
				const { label, detail } = liveOf(task.latest, moment);

				return (
					<Row
						key={task.key}
						tone="work"
						label={stageName(task.latest.steps.at(-1)?.stage ?? "triage")}
						aside={<span>{spentOn(task)}</span>}
					>
						<TaskButton task={task} onOpen={onOpen} />
						<p className="min-w-0 truncate text-soft">
							<strong className="font-[550]">{label}</strong> {detail}
						</p>
					</Row>
				);
			})}
		</ul>
	);
}
