import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { projectName } from "./format.ts";
import { Swatch } from "./swatch.tsx";

type Props = {
	// All of them, by name.
	projects: string[];
	hidden: string[];
	onHide: (project: string) => void;
	onShow: (project: string) => void;
	project: string | null;
	onProject: (project: string | null) => void;
	waitingIn: (project: string) => number;
	colours: ReadonlyMap<string, string>;
};

// Not a project's name: those are `owner/repo`.
const ALL = "all";

// Only the screen has a filled row, so it is clear where you are. The project is a filter on it.
export const ITEM =
	"flex min-h-8.5 items-center gap-2.75 rounded-md px-2.5 py-1 text-start font-medium text-soft -outline-offset-2 hover:bg-hover hover:text-ink";

export function Projects({
	projects,
	hidden,
	onHide,
	onShow,
	project,
	onProject,
	waitingIn,
	colours,
}: Props) {
	const section = useRef<HTMLElement>(null);
	const away = projects.filter((name) => hidden.includes(name));

	// The button you pressed is gone after it, so the focus goes on to what is still there.
	function thenFocus(change: () => void, selector: string) {
		flushSync(change);
		section.current?.querySelector<HTMLElement>(selector)?.focus();
	}

	return (
		// In a short window the projects scroll, so today and the status stay in view.
		<section ref={section} className="min-h-15 flex-initial overflow-y-auto">
			<div className="flex items-baseline justify-between px-2.5 pb-1.5 text-sm font-medium text-soft">
				<h2 id="projects" className="text-sm font-medium">
					Projects
				</h2>
				{project === null ? null : (
					<button
						type="button"
						className="rounded-sm px-1 -outline-offset-2 hover:text-ink"
						aria-label={`Hide ${projectName(project)}`}
						onClick={() => thenFocus(() => onHide(project), "summary")}
					>
						Hide
					</button>
				)}
			</div>
			<Listbox
				aria-labelledby="projects"
				className="grid w-auto gap-0.5 border-0 bg-transparent p-0"
				value={project ?? ALL}
				onValueChange={(value) =>
					onProject(typeof value === "string" && value !== ALL ? value : null)
				}
			>
				<ProjectItem value={ALL} label="All projects" />
				{projects
					.filter((name) => !hidden.includes(name))
					.map((name) => (
						<ProjectItem
							key={name}
							value={name}
							label={projectName(name)}
							colour={colours.get(name)}
							waiting={waitingIn(name)}
						/>
					))}
			</Listbox>
			{away.length === 0 ? null : (
				<details className="mt-1.5">
					<summary className="flex gap-2.75 rounded-md px-2.5 py-1.75 text-sm font-medium text-soft -outline-offset-2 before:w-4 before:text-center before:content-['›'] hover:bg-hover [details[open]>&]:before:rotate-90">
						Hidden <WaitingThere count={away.reduce((sum, name) => sum + waitingIn(name), 0)} />
					</summary>
					<ul>
						{away.map((name) => (
							<li key={name}>
								<button
									type="button"
									className={`${ITEM} w-full`}
									onClick={() => thenFocus(() => onShow(name), '[aria-selected="true"]')}
								>
									<span className="mx-[3.5px] flex-none">
										<Swatch colour={colours.get(name)} />
									</span>
									<span className="min-w-0 truncate">{projectName(name)}</span>{" "}
									<WaitingThere count={waitingIn(name)} />{" "}
									<span className="ml-auto text-xs font-normal">Show</span>
								</button>
							</li>
						))}
					</ul>
				</details>
			)}
		</section>
	);
}

function WaitingThere({ count }: { count: number }) {
	return count === 0 ? null : (
		<span className="flex-none text-xs leading-[inherit] font-normal">{count} waiting</span>
	);
}

type ProjectItemProps = {
	value: string;
	label: string;
	colour?: string | undefined;
	waiting?: number;
};

function ProjectItem({ value, label, colour, waiting = 0 }: ProjectItemProps) {
	return (
		<ListboxItem
			value={value}
			className={`${ITEM} data-selected:font-[650] data-selected:text-ink`}
			aria-label={waiting === 0 ? label : `${label}, ${waiting} waiting`}
		>
			<span className="mx-[3.5px] flex-none">
				<Swatch colour={colour} />
			</span>
			<span className="min-w-0 truncate">{label}</span>
			{waiting === 0 ? null : <span className="ml-auto text-xs font-normal">{waiting}</span>}
		</ListboxItem>
	);
}
