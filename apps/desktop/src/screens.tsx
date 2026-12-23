import type { Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { useState } from "react";
import type { CoreStatus } from "./core-connection.ts";
import { History } from "./history.tsx";
import { Now } from "./now.tsx";
import { type Screen, Sidebar } from "./sidebar.tsx";
import { TaskStory } from "./task-story.tsx";

type Props = {
	// Undefined until the core runs.
	core?: Handshake | undefined;
	status: CoreStatus;
	snapshot: Snapshot | undefined;
	now: number;
};

export function Screens({ core, status, snapshot, now }: Props) {
	const [screen, setScreen] = useState<Screen>("now");
	const [project, setProject] = useState<string | null>(null);
	const [opened, setOpened] = useState<string | null>(null);
	const tasks = snapshot?.tasks ?? [];

	return (
		<div className="app">
			<Sidebar
				screen={screen}
				onScreen={setScreen}
				tasks={tasks}
				project={project}
				onProject={setProject}
				now={now}
			/>
			{/* A new screen starts at its top. */}
			<main key={screen}>
				<Notices status={status} problems={snapshot?.problems ?? []} />
				{snapshot === undefined ? (
					<h1>Reading the factory's logs…</h1>
				) : (
					<Shown
						screen={screen}
						snapshot={project === null ? snapshot : ofProject(snapshot, project)}
						now={now}
						onOpen={setOpened}
					/>
				)}
			</main>
			<TaskStory
				core={core}
				task={tasks.find((task) => task.id === opened)}
				now={now}
				onClose={() => setOpened(null)}
			/>
		</div>
	);
}

const ofProject = (snapshot: Snapshot, project: string): Snapshot => ({
	...snapshot,
	tasks: snapshot.tasks.filter((task) => task.project === project),
	queue: snapshot.queue.filter((issue) => issue.project === project),
	unread: snapshot.unread.filter((name) => name === project),
});

type ShownProps = {
	screen: Screen;
	snapshot: Snapshot;
	now: number;
	onOpen: (id: string) => void;
};

function Shown({ screen, snapshot, now, onOpen }: ShownProps) {
	return screen === "now" ? (
		<Now snapshot={snapshot} now={now} onOpen={onOpen} />
	) : (
		<History tasks={snapshot.tasks} now={now} onOpen={onOpen} />
	);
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
