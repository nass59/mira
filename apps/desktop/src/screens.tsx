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
import type { Preferences } from "./preferences.ts";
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
	preferences: Preferences;
	onRemember: (change: Partial<Preferences>) => void;
};

// One panel that scrolls. Home and World fill it instead, and Home brings its own two panels.
const MAIN = [
	"grid auto-rows-max content-start gap-3.5 overflow-y-auto rounded-2xl border border-line bg-page px-7 pt-6 pb-8",
	"*:w-full [&>:not([data-full])]:max-w-[1180px]",
	"has-[>[data-full]]:flex has-[>[data-full]]:flex-col has-[>[data-full=island]]:pb-4",
	"panes:gap-2 panes:overflow-hidden panes:rounded-none panes:border-0 panes:bg-transparent panes:p-0",
].join(" ");

// `task` is the key of the one to start on, and `visit` counts the times you went somewhere.
type Place = { task?: string; visit: number };

export function Screens({ core, status, snapshot, now, preferences, onRemember }: Props) {
	const { screen, project: chosen, hidden } = preferences;
	const [{ task: start, visit }, setPlace] = useState<Place>({ visit: 0 });
	const [opened, setOpened] = useState<string | null>(null);
	const tries = snapshot?.tries ?? [];
	// Kept between ticks of the clock: an opened task reads its logs again when its object changes.
	const tasks = useMemo(() => tasksOf(snapshot?.tries ?? []), [snapshot]);
	const projects = snapshot?.projects ?? [];
	const colours = projectColours(projects);
	// One without a recent push leaves by itself.
	const project = chosen !== null && projects.includes(chosen) ? chosen : null;

	function hide(name: string) {
		onRemember({ hidden: [...hidden, name], project: name === project ? null : project });
	}

	function setScreen(next: Screen) {
		if (next !== screen) {
			onRemember({ screen: next });
			setPlace({ visit: visit + 1 });
		}
	}

	// Beside its list, whatever this screen and its filters showed.
	function goToTask(task: Task) {
		// No list has it, so it covers the screen you are on.
		if (hidden.includes(task.project)) {
			setOpened(task.key);

			return;
		}

		onRemember({
			screen: isOnHome(task) ? "home" : "history",
			project: project === task.project ? project : null,
		});
		setPlace({ task: task.key, visit: visit + 1 });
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
				hidden={hidden}
				onHide={hide}
				onShow={(name) => onRemember({ hidden: hidden.filter((other) => other !== name) })}
				snapshot={snapshot}
				project={project}
				onProject={(next) => onRemember({ project: next })}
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
							tasks={tasks}
							snapshot={snapshot}
							project={project}
							hidden={hidden}
							now={now}
							onOpen={setOpened}
						/>
					</CrashGuard>
				)}
			</main>
			<TaskStory
				core={core}
				task={openedTask}
				tasks={tasks}
				onOpen={setOpened}
				colour={openedTask && colours.get(openedTask.project)}
				now={now}
				onClose={() => setOpened(null)}
			/>
		</div>
	);
}

// The chosen project, or else all but the hidden ones.
const isShownWith = (project: string | null, hidden: string[]) => (name: string) =>
	project === null ? !hidden.includes(name) : name === project;

const onlyOf = (snapshot: Snapshot, isShown: (project: string) => boolean): Snapshot => ({
	...snapshot,
	tries: snapshot.tries.filter((aTry) => isShown(aTry.project)),
	queue: snapshot.queue.filter((issue) => isShown(issue.project)),
	outside: snapshot.outside.filter((work) => isShown(work.project)),
	projects: snapshot.projects.filter(isShown),
	unread: snapshot.unread.filter(isShown),
});

type ShownProps = {
	screen: Screen;
	start: string | undefined;
	core: Handshake | undefined;
	colours: ReadonlyMap<string, string>;
	// These two are of all projects.
	tasks: Task[];
	snapshot: Snapshot;
	project: string | null;
	hidden: string[];
	now: number;
	onOpen: (key: string) => void;
};

function Shown({ screen, project, hidden, start, core, colours, now, onOpen, ...all }: ShownProps) {
	// Kept between ticks of the clock: World reads the last day's logs again when this object changes.
	const snapshot = useMemo(
		() =>
			project === null && hidden.length === 0
				? all.snapshot
				: onlyOf(all.snapshot, isShownWith(project, hidden)),
		[all.snapshot, project, hidden],
	);
	const tasks = all.tasks.filter((task) => isShownWith(project, hidden)(task.project));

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
