import type { Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { type Task, tasksOf } from "@mira/core/tasks";
import { useMemo, useState } from "react";
import type { CoreStatus } from "./core-connection.ts";
import { CrashGuard } from "./crash-guard.tsx";
import { History } from "./history.tsx";
import { Home } from "./home.tsx";
import { type Screen, Sidebar } from "./sidebar.tsx";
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

export function Screens({ core, status, snapshot, now }: Props) {
	const [screen, setScreen] = useState<Screen>("home");
	const [project, setProject] = useState<string | null>(null);
	const [opened, setOpened] = useState<string | null>(null);
	const tries = snapshot?.tries ?? [];
	// Kept between ticks of the clock: an opened task reads its logs again when its object changes.
	const tasks = useMemo(() => tasksOf(snapshot?.tries ?? []), [snapshot]);
	const colours = projectColours(tries);

	return (
		// The window has no title bar of its own, so its empty edges move it.
		<div className="app" data-tauri-drag-region>
			<Sidebar
				screen={screen}
				onScreen={setScreen}
				tries={tries}
				tasks={tasks}
				snapshot={snapshot}
				project={project}
				onProject={setProject}
				colours={colours}
				now={now}
			/>
			{/* A new screen starts at its top. */}
			<main key={screen}>
				<Notices status={status} problems={snapshot?.problems ?? []} />
				{snapshot === undefined ? (
					<h1>Reading the factory's logs…</h1>
				) : (
					<CrashGuard heading={<h1>This screen hit a problem</h1>}>
						<Shown
							screen={screen}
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
				task={tasks.find((task) => task.key === opened)}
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
	unread: snapshot.unread.filter((name) => name === project),
});

type ShownProps = {
	screen: Screen;
	core: Handshake | undefined;
	colours: ReadonlyMap<string, string>;
	tasks: Task[];
	snapshot: Snapshot;
	now: number;
	onOpen: (key: string) => void;
};

function Shown({ screen, core, colours, tasks, snapshot, now, onOpen }: ShownProps) {
	switch (screen) {
		case "home":
			return <Home core={core} tasks={tasks} snapshot={snapshot} colours={colours} now={now} />;
		case "world":
			return <World core={core} snapshot={snapshot} colours={colours} now={now} onOpen={onOpen} />;
		case "history":
			return <History tries={snapshot.tries} now={now} onOpen={onOpen} />;
	}
}

function Notices({ status, problems }: { status: CoreStatus; problems: string[] }) {
	return (
		<>
			{status === "disconnected" ? (
				<p className="notice" role="alert">
					Mira's core is not answering. This screen may be out of date.
				</p>
			) : null}
			{status === "stopped" ? (
				<p className="notice" role="alert">
					Mira's core keeps stopping, so this screen is out of date. Quit Mira and open it again.
				</p>
			) : null}
			{problems.map((problem) => (
				<p key={problem} className="notice">
					{problem}
				</p>
			))}
		</>
	);
}
