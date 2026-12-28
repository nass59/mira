import type { Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { type Task, tasksOf } from "@mira/core/tasks";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { useMemo, useState } from "react";
import type { CoreStatus } from "./core-connection.ts";
import { CrashGuard } from "./crash-guard.tsx";
import { History } from "./history.tsx";
import { Home } from "./home.tsx";
import { isOnHome } from "./home-list.tsx";
import { Notice } from "./notice.tsx";
import type { Screen } from "./screen-icon.tsx";
import { Sidebar } from "./sidebar.tsx";
import { TaskStory } from "./task-story.tsx";
import { projectColours } from "./world/colours.ts";
import { World } from "./world/world.tsx";

type Props = {
	// Undefined until the core runs.
	core?: Handshake | undefined;
	status: CoreStatus;
	snapshot: Snapshot | undefined;
	now: number;
};

// One panel that scrolls. Home and World fill it instead, and Home brings its own two panels.
const MAIN = [
	"grid auto-rows-max content-start gap-3.5 overflow-y-auto rounded-2xl border border-line bg-page px-7 pt-6 pb-8",
	"*:w-full [&>:not([data-full])]:max-w-[1180px]",
	"has-[>[data-full]]:flex has-[>[data-full]]:flex-col has-[>[data-full=island]]:pb-4",
	"panes:gap-2 panes:overflow-hidden panes:rounded-none panes:border-0 panes:bg-transparent panes:p-0",
].join(" ");

// `task` is the key of the one to start on, and `visit` counts the times you went somewhere.
type Place = { screen: Screen; task?: string; visit: number };

export function Screens({ core, status, snapshot, now }: Props) {
	const [{ screen, task: start, visit }, setPlace] = useState<Place>({ screen: "home", visit: 0 });
	const [chosen, setProject] = useState<string | null>(null);
	const [opened, setOpened] = useState<string | null>(null);
	const tries = snapshot?.tries ?? [];
	// Kept between ticks of the clock: an opened task reads its logs again when its object changes.
	const tasks = useMemo(() => tasksOf(snapshot?.tries ?? []), [snapshot]);
	const projects = snapshot?.projects ?? [];
	const colours = projectColours(projects);
	// One without a recent push leaves by itself.
	const project = chosen !== null && projects.includes(chosen) ? chosen : null;

	function setScreen(next: Screen) {
		setPlace((place) => (place.screen === next ? place : { screen: next, visit: place.visit + 1 }));
	}

	// Beside its list, whatever this screen and its filters showed.
	function goToTask(task: Task) {
		if (project !== null && project !== task.project) {
			setProject(null);
		}

		setPlace((place) => ({
			screen: isOnHome(task) ? "home" : "history",
			task: task.key,
			visit: place.visit + 1,
		}));
	}

	useShortcut("mod+1", () => setScreen("home"));
	useShortcut("mod+2", () => setScreen("world"));
	useShortcut("mod+3", () => setScreen("history"));

	const openedTask = tasks.find((task) => task.key === opened);

	return (
		// The window has no title bar of its own, so its empty edges move it.
		<div
			className="grid h-dvh grid-cols-[220px_minmax(0,1fr)] gap-2 py-2 pr-2"
			data-tauri-drag-region
		>
			<Sidebar
				screen={screen}
				onScreen={setScreen}
				onTask={goToTask}
				tries={tries}
				tasks={tasks}
				projects={projects}
				snapshot={snapshot}
				project={project}
				onProject={setProject}
				colours={colours}
				now={now}
			/>
			{/* A new visit starts at the top. */}
			<main key={visit} className={MAIN}>
				<Notices status={status} problems={snapshot?.problems ?? []} />
				{snapshot === undefined ? (
					<h1>Reading the factory's logs…</h1>
				) : (
					<CrashGuard heading={<h1>This screen hit a problem</h1>}>
						<Shown
							screen={screen}
							start={start}
							core={core}
							colours={colours}
							tasks={project === null ? tasks : tasks.filter((task) => task.project === project)}
							snapshot={project === null ? snapshot : ofProject(snapshot, project)}
							now={now}
							onOpen={setOpened}
						/>
					</CrashGuard>
				)}
			</main>
			<TaskStory
				core={core}
				task={openedTask}
				colour={openedTask && colours.get(openedTask.project)}
				now={now}
				onClose={() => setOpened(null)}
			/>
		</div>
	);
}

const ofProject = (snapshot: Snapshot, project: string): Snapshot => ({
	...snapshot,
	tries: snapshot.tries.filter((aTry) => aTry.project === project),
	queue: snapshot.queue.filter((issue) => issue.project === project),
	outside: snapshot.outside.filter((work) => work.project === project),
	projects: [project],
	unread: snapshot.unread.filter((name) => name === project),
});

type ShownProps = {
	screen: Screen;
	start: string | undefined;
	core: Handshake | undefined;
	colours: ReadonlyMap<string, string>;
	tasks: Task[];
	snapshot: Snapshot;
	now: number;
	onOpen: (key: string) => void;
};

function Shown({ screen, start, core, colours, tasks, snapshot, now, onOpen }: ShownProps) {
	switch (screen) {
		case "home":
			return (
				<Home
					start={start}
					core={core}
					tasks={tasks}
					snapshot={snapshot}
					colours={colours}
					now={now}
				/>
			);
		case "world":
			return <World core={core} snapshot={snapshot} colours={colours} now={now} onOpen={onOpen} />;
		case "history":
			return (
				<History
					start={start}
					core={core}
					tries={snapshot.tries}
					tasks={tasks}
					colours={colours}
					now={now}
				/>
			);
	}
}

function Notices({ status, problems }: { status: CoreStatus; problems: string[] }) {
	return (
		<>
			{status === "disconnected" ? (
				<Notice isAlert>Mira's core is not answering. This screen may be out of date.</Notice>
			) : null}
			{status === "stopped" ? (
				<Notice isAlert>
					Mira's core keeps stopping, so this screen is out of date. Quit Mira and open it again.
				</Notice>
			) : null}
			{problems.map((problem) => (
				<Notice key={problem}>{problem}</Notice>
			))}
		</>
	);
}
