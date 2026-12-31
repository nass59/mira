import type { About, OutsideWork, Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { totalCost } from "@mira/core/costs";
import { DAYS_SHOWN } from "@mira/core/periods";
import { resultsOf } from "@mira/core/results";
import type { Task } from "@mira/core/tasks";
import { type ReactNode, useMemo } from "react";
import { Bar } from "./bar.tsx";
import { fetchAbout } from "./core-api.ts";
import { recentOf } from "./cost-days.ts";
import { duration, projectName } from "./format.ts";
import { groupsOf } from "./home-list.tsx";
import { OutsideRow, WaitingRow } from "./list-rows.tsx";
import { isBlank, Markdown } from "./markdown.tsx";
import { OpenIssues } from "./open-issues.tsx";
import { ProjectIcon } from "./project-icon.tsx";
import { freshnessOf } from "./status-line.tsx";
import { Card } from "./task-cards.tsx";
import { PageTop, TITLE } from "./task-story.tsx";
import { amountText } from "./task-view.ts";
import { useGitHub } from "./use-github.ts";

type Props = {
	core: Handshake | undefined;
	project: string;
	colour: string | undefined;
	// These are of all projects.
	tasks: Task[];
	snapshot: Snapshot;
	// The keys of what is snoozed.
	asleep: ReadonlySet<string>;
	now: number;
	onTask: (task: Task) => void;
	onOutside: (work: OutsideWork) => void;
};

// What a project is, from GitHub, and how it goes, from Mira. GitHub is asked only while this is on screen.
export function ProjectPage({
	core,
	project,
	colour = "project-other",
	tasks: allTasks,
	snapshot,
	asleep,
	now,
	onTask,
	onOutside,
}: Props) {
	const { answer: about, failed } = useGitHub(fetchAbout, core, project);
	const tasks = allTasks.filter((task) => task.project === project);
	// The clock ticks, and a README can be long.
	const readme = useMemo(
		() => (about === undefined ? null : <Readme project={project} readme={about.readme} />),
		[project, about],
	);

	return (
		// The panel sets the width of what is right inside it.
		<div>
			<article className="mx-auto grid w-full max-w-[780px] grid-cols-1 gap-7">
				<PageTop project={project} action={{ label: "Open on GitHub", path: "", isYours: false }}>
					<p className="flex items-center gap-2 pl-1.75 text-soft">
						<ProjectIcon project={project} colour={colour} />
						{project}
					</p>
					<h1 className={TITLE}>{projectName(project)}</h1>
					<p className="text-soft">{descriptionOf(about, failed)}</p>
				</PageTop>
				<Figures tasks={tasks} now={now} />
				<Waiting
					tasks={tasks}
					outside={snapshot.outside.filter((work) => work.project === project)}
					isSure={
						freshnessOf(snapshot.github, now) === "fresh" && !snapshot.unread.includes(project)
					}
					colour={colour}
					asleep={asleep}
					now={now}
					onTask={onTask}
					onOutside={onOutside}
				/>
				<OpenIssues core={core} project={project} snapshot={snapshot} />
				{about === undefined ? null : (
					<>
						<Languages languages={about.languages} />
						<Commits commits={about.commits} now={now} />
						{readme}
					</>
				)}
			</article>
		</div>
	);
}

function descriptionOf(about: About | undefined, failed: boolean): ReactNode {
	if (about !== undefined) {
		return about.description || "No description on GitHub";
	}

	return failed ? "Mira can't read this project from GitHub right now." : <Bar className="w-80" />;
}

function Section({ name, children }: { name: string; children: ReactNode }) {
	return (
		<section aria-label={name} className="grid grid-cols-1 gap-2">
			<h2>{name}</h2>
			{children}
		</section>
	);
}

// The same numbers as in History.
function Figures({ tasks, now }: { tasks: Task[]; now: number }) {
	if (tasks.length === 0) {
		return <p className="text-soft">The factory has not worked on this project.</p>;
	}

	const spent = totalCost(
		recentOf(
			tasks.flatMap(({ tries }) => tries),
			now,
		),
	);
	const merged = resultsOf(tasks, now).current.costPerMerged.counted.length;

	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5">
			<Card name={`Spent in the last ${DAYS_SHOWN} days`} figure={amountText(spent)} />
			<Card
				name={`Merged in the last ${DAYS_SHOWN} days`}
				figure={merged === 1 ? "1 task" : `${merged} tasks`}
			/>
		</div>
	);
}

type WaitingProps = Pick<Props, "tasks" | "colour" | "asleep" | "now" | "onTask" | "onOutside"> & {
	outside: OutsideWork[];
	// Whether GitHub said lately how things stand.
	isSure: boolean;
};

function Waiting({ tasks, outside, isSure, colour, asleep, now, onTask, onOutside }: WaitingProps) {
	const { waiting, snoozed } = groupsOf(tasks, [], outside, asleep);
	const nothing = isSure ? "Nothing waits for you here." : "Mira can't tell without GitHub.";

	return (
		<Section name="Waiting for you">
			{waiting.length === 0 ? <p className="text-soft">{nothing}</p> : null}
			<ul className="-mx-2.5">
				{waiting.map(({ key, task, work }) => {
					const row = { colour, now, row: key, isOpened: false };

					return task === undefined ? (
						<OutsideRow key={key} work={work} onOpen={() => onOutside(work)} {...row} />
					) : (
						<WaitingRow key={key} task={task} onOpen={() => onTask(task)} {...row} />
					);
				})}
			</ul>
			{snoozed.length === 0 ? null : <p className="text-soft">{snoozed.length} snoozed</p>}
		</Section>
	);
}

function Languages({ languages }: Pick<About, "languages">) {
	const shown = languages
		.map(({ name, share }) => ({ name, percent: Math.round(share * 100) }))
		.filter(({ percent }) => percent > 0);

	return shown.length === 0 ? null : (
		<Section name="Languages">
			<ul className="flex flex-wrap gap-x-4.5 gap-y-1">
				{shown.map(({ name, percent }) => (
					<li key={name}>
						{name} <span className="text-soft">{percent}%</span>
					</li>
				))}
			</ul>
		</Section>
	);
}

function Commits({ commits, now }: Pick<About, "commits"> & { now: number }) {
	return (
		<Section name="Latest commits">
			{commits.length === 0 ? <p className="text-soft">No commit yet</p> : null}
			<ul className="grid gap-1.5">
				{commits.map(({ title, at, url }) => (
					<li key={url} className="flex justify-between gap-4">
						<a href={url} rel="noreferrer" className="min-w-0 wrap-anywhere">
							{title}
						</a>{" "}
						<span className="flex-none text-soft">{duration(now - Date.parse(at))} ago</span>
					</li>
				))}
			</ul>
		</Section>
	);
}

function Readme({ project, readme }: { project: string } & Pick<About, "readme">) {
	return (
		<Section name="README">
			{readme === null || isBlank(readme.text) ? (
				<p className="text-soft">This project has no README.</p>
			) : (
				<ReadmeText project={project} {...readme} />
			)}
		</Section>
	);
}

type ReadmeTextProps = { project: string } & NonNullable<About["readme"]>;

const ReadmeText = ({ project, text, path, isMarkdown }: ReadmeTextProps) =>
	isMarkdown ? (
		<div className="leading-[1.6]">
			<Markdown text={text} source={`https://github.com/${project}/blob/HEAD/${path}`} />
		</div>
	) : (
		<pre className="font-mono text-sm wrap-anywhere whitespace-pre-wrap">{text}</pre>
	);
