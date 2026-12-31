import type { OutsideWork } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandGroupLabel,
	CommandInput,
	CommandItem,
	CommandList,
} from "@ui-sdk/react/command";
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogShortcut,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/react/dialog";
import { useRef, useState } from "react";
import { scoreOf } from "./find-match.ts";
import { projectName } from "./format.ts";
import { OUTSIDE, outsideKey, standingOf } from "./outside-view.ts";
import { ProjectIcon } from "./project-icon.tsx";
import { type Screen, SCREEN_NAMES, ScreenIcon, SCREENS } from "./screen-icon.tsx";
import { StateIcon } from "./state-icon.tsx";
import { Swatch } from "./swatch.tsx";
import { titleOf } from "./task-button.tsx";
import { resultOf } from "./task-view.ts";

type Props = {
	// These two are of all projects, also the hidden ones.
	tasks: Task[];
	outside: OutsideWork[];
	// Without the hidden ones.
	projects: string[];
	colours: ReadonlyMap<string, string>;
	onScreen: (screen: Screen) => void;
	onProject: (project: string | null) => void;
	onTask: (task: Task) => void;
	onOutside: (work: OutsideWork) => void;
};

const WHAT = "Find a task, a pull request, a project or a screen";

// Finds tasks, outside work, projects and screens, from a button or with ⌘K.
export function Find({ onScreen, onProject, onTask, onOutside, ...found }: Props) {
	const [isOpen, setIsOpen] = useState(false);
	const before = useRef<Element | null>(null);

	function toggle(open: boolean) {
		if (open) {
			before.current = document.activeElement;
		}

		setIsOpen(open);
	}

	const thenClose =
		<T,>(go: (to: T) => void) =>
		(to: T) => {
			// What you chose gets the focus, not where you were.
			before.current = null;
			go(to);
			setIsOpen(false);
		};

	return (
		<Dialog open={isOpen} onOpenChange={toggle}>
			<DialogTrigger
				shortcut="mod+k"
				className="h-8.5 flex-none justify-start gap-2.75 rounded-md border-line bg-page px-2.5 font-normal text-soft hover:bg-hover hover:text-ink"
			>
				<Lens />
				Find
				<DialogShortcut className="ml-auto text-xs" />
			</DialogTrigger>
			<DialogBackdrop />
			<DialogContent
				className="top-[12vh] mt-0 w-[min(620px,calc(100%-2rem))] gap-0 overflow-hidden p-0"
				finalFocus={() => focusAfter(before.current)}
			>
				<DialogTitle className="sr-only">{WHAT}</DialogTitle>
				<Menu
					{...found}
					onScreen={thenClose(onScreen)}
					onProject={thenClose(onProject)}
					onTask={thenClose(onTask)}
					onOutside={thenClose(onOutside)}
					onEscape={() => setIsOpen(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}

// Back to where you were. After a choice, or when nothing had the focus: the opened row, or in a narrow window that
// shows no list, the opened task's main link.
export function focusAfter(before: Element | null): HTMLElement | null {
	if (before instanceof HTMLElement && before !== document.body && before.isConnected) {
		return before;
	}

	const opened = document.querySelectorAll<HTMLElement>(
		"main [data-row][aria-current], main [data-main-link]",
	);

	return [...opened].find((element) => element.checkVisibility()) ?? null;
}

const ITEM = "min-h-9 gap-2.75 rounded-sm px-2.5";
// A long project name gives way, not the numbers.
const ASIDE = "ml-auto flex max-w-1/2 flex-none gap-1 text-xs text-soft";

// ponytail: every task is a row; show only the best matches once there are more than a few hundred.
function Menu({
	tasks,
	outside,
	projects,
	colours,
	onScreen,
	onProject,
	onTask,
	onOutside,
	onEscape,
}: Props & { onEscape: () => void }) {
	const [query, setQuery] = useState("");
	// Newest first, and the best matches before the others: Command hides the rest, but keeps this order.
	const ranked = [...tasks]
		.reverse()
		.map((task) => ({ task, score: scoreOf(wordsOf(task), query) }))
		.sort((a, b) => b.score - a.score);

	return (
		<Command
			className="w-full border-0 bg-page"
			filter={scoreOf}
			query={query}
			onQueryChange={(next, { reason }) => {
				setQuery(next);

				// By itself, a first Esc only clears the text.
				if (reason === "escape-key") {
					onEscape();
				}
			}}
		>
			<div>
				<Lens />
				<CommandInput
					className="h-12 outline-none"
					aria-label={WHAT}
					placeholder="Title, issue or pull request number, project, screen"
				/>
			</div>
			<CommandEmpty className="text-soft not-empty:px-4.5 not-empty:py-5">
				Nothing found
			</CommandEmpty>
			<CommandList className="max-h-[min(440px,60vh)] p-2">
				<CommandGroup>
					<CommandGroupLabel>Screens</CommandGroupLabel>
					{SCREENS.map((name) => (
						<CommandItem
							key={name}
							className={ITEM}
							value={name}
							label={SCREEN_NAMES[name]}
							onSelect={() => onScreen(name)}
						>
							<span className="mx-1.25 text-soft">
								<ScreenIcon of={name} />
							</span>
							{SCREEN_NAMES[name]}
						</CommandItem>
					))}
				</CommandGroup>
				<CommandGroup>
					<CommandGroupLabel>Projects</CommandGroupLabel>
					{[null, ...projects].map((name) => {
						const label = name === null ? "All projects" : projectName(name);

						return (
							<CommandItem
								key={name}
								className={ITEM}
								value={name ?? "all"}
								label={label}
								onSelect={() => onProject(name)}
							>
								{name === null ? (
									<span className="mx-[8.5px]">
										<Swatch />
									</span>
								) : (
									<span className="mx-1.25">
										<ProjectIcon project={name} colour={colours.get(name)} />
									</span>
								)}
								{label}
							</CommandItem>
						);
					})}
				</CommandGroup>
				{/* Few, so before the tasks, which can be hundreds. */}
				{outside.length === 0 ? null : (
					<CommandGroup>
						<CommandGroupLabel>{OUTSIDE}</CommandGroupLabel>
						{outside.map((work) => (
							<OutsideItem key={outsideKey(work)} work={work} onOutside={onOutside} />
						))}
					</CommandGroup>
				)}
				<CommandGroup>
					<CommandGroupLabel>Tasks</CommandGroupLabel>
					{ranked.map(({ task }) => (
						<TaskItem key={task.key} task={task} onTask={onTask} />
					))}
				</CommandGroup>
			</CommandList>
		</Command>
	);
}

const wordsOf = ({ title, issue, project, tries }: Task) => ({
	label: titleOf({ title, issue }),
	keywords: [
		`#${issue}`,
		...tries.flatMap(({ pullRequest }) => (pullRequest === null ? [] : [`#${pullRequest}`])),
		projectName(project),
	],
});

function TaskItem({ task, onTask }: { task: Task; onTask: (task: Task) => void }) {
	const { key, project, issue, latest } = task;
	const { label, tone } = resultOf(latest);

	return (
		<CommandItem className={ITEM} value={key} {...wordsOf(task)} onSelect={() => onTask(task)}>
			<span className="flex-none">
				<StateIcon of={latest.state} tone={tone} />
			</span>
			<span className="min-w-0 truncate" dir="auto">
				{titleOf(task)}
			</span>{" "}
			<span className="sr-only">{label}</span>{" "}
			<span className={ASIDE}>
				<span className="truncate">{projectName(project)}</span>{" "}
				<span className="flex-none">
					#{issue}
					{latest.pullRequest === null ? null : `, PR #${latest.pullRequest}`}
				</span>
			</span>
		</CommandItem>
	);
}

type OutsideItemProps = { work: OutsideWork; onOutside: (work: OutsideWork) => void };

function OutsideItem({ work, onOutside }: OutsideItemProps) {
	const { project, pullRequest, title, issues } = work;
	const { label, tone, icon } = standingOf(work);
	const numbers = [...issues.map((issue) => `#${issue}`), `PR #${pullRequest}`];

	return (
		<CommandItem
			className={ITEM}
			value={outsideKey(work)}
			label={title}
			keywords={[`#${pullRequest}`, ...issues.map((issue) => `#${issue}`), projectName(project)]}
			onSelect={() => onOutside(work)}
		>
			<span className="flex-none">
				<StateIcon of={icon} tone={tone} />
			</span>
			<span className="min-w-0 truncate" dir="auto">
				{title}
			</span>{" "}
			<span className="sr-only">{label}</span>{" "}
			<span className={ASIDE}>
				<span className="truncate">{projectName(project)}</span>{" "}
				<span className="flex-none">{numbers.join(", ")}</span>
			</span>
		</CommandItem>
	);
}

function Lens() {
	return (
		<svg
			viewBox="0 0 16 16"
			className="size-4 flex-none fill-none stroke-current stroke-[1.6] [stroke-linecap:round]"
			aria-hidden="true"
		>
			<circle cx="7" cy="7" r="4.6" />
			<path d="m10.5 10.5 3.3 3.3" />
		</svg>
	);
}
