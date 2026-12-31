import type { OutsideWork, Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { type Task, tasksOf } from "@mira/core/tasks";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { Announced } from "./alerts.ts";
import { KeepDrafts } from "./answers.tsx";
import type { CoreStatus } from "./core-connection.ts";
import { CrashGuard } from "./crash-guard.tsx";
import { History } from "./history.tsx";
import { type AnnouncedWork, Home } from "./home.tsx";
import { isOnHome } from "./home-list.tsx";
import { Notice } from "./notice.tsx";
import { Opening } from "./opening.tsx";
import { outsideKey } from "./outside-view.ts";
import type { Preferences } from "./preferences.ts";
import { ProjectIconsContext, useProjectIcons } from "./project-icon.tsx";
import { ProjectPage } from "./project-page.tsx";
import type { Screen } from "./screen-icon.tsx";
import { SnoozesContext } from "./snooze.tsx";
import { asleepOf } from "./snoozes.ts";
import { Sidebar } from "./sidebar.tsx";
import { SingleKeysContext } from "./single-keys.tsx";
import { TaskStory } from "./task-story.tsx";
import { projectColours } from "./world/colours.ts";
import { World } from "./world/world.tsx";

type Props = {
	// Undefined until the core runs.
	core?: Handshake | undefined;
	status: CoreStatus;
	snapshot: Snapshot | undefined;
	// Whether GitHub may still correct the snapshot, so only its problems show.
	isOpening?: boolean;
	now: number;
	// What the last notification you clicked is about: a new object for each click.
	clicked?: Announced | undefined;
	preferences: Preferences;
	onRemember: (change: Partial<Preferences>) => void;
};

// One panel that scrolls. Home and World fill it instead, and Home brings its own two panels.
const MAIN = [
	"grid auto-rows-max content-start gap-3.5 overflow-y-auto rounded-2xl border border-line bg-page px-7 pt-6 pb-8",
	"*:w-full [&>:not([data-full])]:max-w-[1180px]",
	"has-[>[data-full]]:flex has-[>[data-full]]:flex-col has-[>[data-full=world]]:pb-4",
	"panes:gap-2 panes:overflow-hidden panes:rounded-none panes:border-0 panes:bg-transparent panes:p-0",
].join(" ");

// `task` is the key of the one to start on, `announced` what a notification or ⌘K took you to, and `visit` counts
// the times you went somewhere. `about` is the project whose page covers the screen.
type Place = { task?: string; announced?: Announced; about?: string; visit: number };

export function Screens({
	core,
	status,
	snapshot: latest,
	isOpening = false,
	now,
	clicked,
	preferences,
	onRemember,
}: Props) {
	const snapshot = isOpening ? undefined : latest;
	const { screen, project: chosen, hidden, snoozes, singleKeys } = preferences;
	const [{ task: start, announced, about: asked, visit }, setPlace] = useState<Place>({ visit: 0 });
	const [opened, setOpened] = useState<string | null>(null);
	const tries = snapshot?.tries ?? [];
	// Kept between ticks of the clock: an opened task reads its logs again when its object changes.
	const tasks = useMemo(() => tasksOf(snapshot?.tries ?? []), [snapshot]);
	const projects = snapshot?.projects ?? [];
	const colours = projectColours(projects);
	const icons = useProjectIcons(core, projects);
	const asleep = asleepOf(snoozes, now);
	const awake = (name: string) => snoozes.filter(({ key }) => key !== name);
	// One without a recent push leaves by itself, once the projects are known.
	const isKnown = snapshot === undefined || projects.some((name) => name === chosen);
	const project = isKnown ? chosen : null;
	const about = projects.find((name) => name === asked && !hidden.includes(name));

	function hide(name: string) {
		onRemember({ hidden: [...hidden, name], project: name === project ? null : project });
	}

	function setScreen(next: Screen) {
		if (next !== screen || about !== undefined) {
			onRemember({ screen: next });
			setPlace({ visit: visit + 1 });
		}
	}

	// A filter on the screens, so it goes back to the one below a project's page.
	function setProject(next: string | null) {
		onRemember({ project: next });

		if (about !== undefined) {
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
			// The snoozed ones are folded there.
			screen: isOnHome(task) && !asleep.has(task.key) ? "home" : "history",
			project: project === task.project ? project : null,
		});
		setPlace({ task: task.key, visit: visit + 1 });
	}

	// Home shows it even if it is in none of its lists.
	function goToAnnounced(about: Announced) {
		const isTask = tasks.some(({ key }) => key === about.key);
		const isHidden = hidden.includes(about.project);

		// A task of a hidden project is in no list, so it covers Home.
		setOpened(isTask && isHidden ? about.key : null);
		onRemember({ screen: "home", project: project === about.project ? project : null });
		setPlace({ task: about.key, announced: about, visit: visit + 1 });
	}

	const goToOutside = (work: OutsideWork) =>
		goToAnnounced({ key: outsideKey(work), project: work.project, title: work.title });

	const onClicked = useEffectEvent(goToAnnounced);

	useEffect(() => {
		if (clicked !== undefined) {
			onClicked(clicked);
		}
	}, [clicked]);

	useShortcut("mod+1", () => setScreen("home"));
	useShortcut("mod+2", () => setScreen("world"));
	useShortcut("mod+3", () => setScreen("history"));

	const openedTask = tasks.find((task) => task.key === opened);

	return (
		<KeepDrafts>
			<SingleKeysContext
				value={{ isOn: singleKeys, onChange: (isOn) => onRemember({ singleKeys: isOn }) }}
			>
				<ProjectIconsContext value={icons}>
					<SnoozesContext
						value={{
							snoozes,
							onSnooze: (snooze) => onRemember({ snoozes: [...awake(snooze.key), snooze] }),
							onWake: (key) => onRemember({ snoozes: awake(key) }),
						}}
					>
						{/* The window has no title bar of its own, so its empty edges move it. */}
						<div
							className="grid h-dvh grid-cols-[240px_minmax(0,1fr)] gap-2 py-2 pr-2"
							data-tauri-drag-region
						>
							<Sidebar
								screen={screen}
								onScreen={setScreen}
								onTask={goToTask}
								onOutside={goToOutside}
								tries={tries}
								tasks={tasks}
								projects={projects}
								hidden={hidden}
								asleep={asleep}
								onHide={hide}
								onShow={(name) => onRemember({ hidden: hidden.filter((other) => other !== name) })}
								snapshot={snapshot}
								project={project}
								onProject={setProject}
								about={about}
								onAbout={(name) => setPlace({ about: name, visit: visit + 1 })}
								colours={colours}
								now={now}
							/>
							{/* A new visit starts at the top. */}
							<main key={visit} className={MAIN}>
								<Notices status={status} problems={latest?.problems ?? []} />
								{snapshot === undefined ? (
									// Without a core, nothing is to come.
									status === "stopped" ? null : (
										<Opening screen={screen} />
									)
								) : (
									<CrashGuard heading={<h1>This screen hit a problem</h1>}>
										{about === undefined ? (
											<Shown
												screen={screen}
												start={start}
												announced={announced}
												core={core}
												colours={colours}
												tasks={tasks}
												snapshot={snapshot}
												project={project}
												hidden={hidden}
												now={now}
												onOpen={setOpened}
												onProject={setProject}
											/>
										) : (
											<ProjectPage
												core={core}
												project={about}
												colour={colours.get(about)}
												tasks={tasks}
												snapshot={snapshot}
												asleep={asleep}
												now={now}
												onTask={goToTask}
												onOutside={goToOutside}
											/>
										)}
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
					</SnoozesContext>
				</ProjectIconsContext>
			</SingleKeysContext>
		</KeepDrafts>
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
	announced: Announced | undefined;
	core: Handshake | undefined;
	colours: ReadonlyMap<string, string>;
	// These two are of all projects.
	tasks: Task[];
	snapshot: Snapshot;
	project: string | null;
	hidden: string[];
	now: number;
	onOpen: (key: string) => void;
	onProject: (project: string | null) => void;
};

function Shown({
	screen,
	project,
	hidden,
	start,
	announced,
	core,
	colours,
	now,
	onOpen,
	onProject,
	...all
}: ShownProps) {
	// Kept between ticks of the clock.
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
					announced={outsideAnnounced(announced, all)}
					core={core}
					tasks={tasks}
					snapshot={snapshot}
					colours={colours}
					now={now}
				/>
			);
		case "world":
			return (
				<World
					core={core}
					snapshot={all.snapshot}
					hidden={hidden}
					tasks={tasks}
					project={project}
					onProject={onProject}
					colours={colours}
					now={now}
					onOpen={onOpen}
				/>
			);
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

// Outside work is asked for by its notification or in ⌘K, so it shows even if its project is hidden or it was merged since.
function outsideAnnounced(
	announced: Announced | undefined,
	{ tasks, snapshot }: Pick<ShownProps, "tasks" | "snapshot">,
): AnnouncedWork | undefined {
	return announced === undefined || tasks.some(({ key }) => key === announced.key)
		? undefined
		: { ...announced, work: snapshot.outside.find((work) => outsideKey(work) === announced.key) };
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
