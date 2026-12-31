import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { projectName } from "./format.ts";
import { ProjectIcon } from "./project-icon.tsx";
import { Swatch } from "./swatch.tsx";

type Props = {
	// All of them, by name.
	projects: string[];
	hidden: string[];
	onHide: (project: string) => void;
	onShow: (project: string) => void;
	project: string | null;
	onProject: (project: string | null) => void;
	// The one whose page is on screen.
	about: string | undefined;
	onAbout: (project: string) => void;
	waitingIn: (project: string) => number;
	colours: ReadonlyMap<string, string>;
};

// Not a project's name: those are `owner/repo`.
const ALL = "all";

// Only the screen has a filled row, so it is clear where you are. The project is a filter on it.
export const ITEM =
	"flex min-h-8.5 items-center gap-2.75 rounded-md px-2.5 py-1 text-start font-medium text-soft -outline-offset-2 hover:bg-hover hover:text-ink";

const ON_ROW =
	"grid w-6.5 place-items-center rounded-md text-soft -outline-offset-2 hover:text-ink aria-[current]:text-ink";

export function Projects({
	projects,
	hidden,
	onHide,
	onShow,
	project,
	onProject,
	about,
	onAbout,
	waitingIn,
	colours,
}: Props) {
	const section = useRef<HTMLElement>(null);
	const shown = projects.filter((name) => !hidden.includes(name));
	const away = projects.filter((name) => hidden.includes(name));

	// The button you pressed is gone after it, so the focus goes on to what is still there.
	function thenFocus(change: () => void, selector: string) {
		flushSync(change);
		section.current?.querySelector<HTMLElement>(selector)?.focus();
	}

	return (
		// In a short window the projects scroll, so today and the status stay in view. In a very short one there is no room
		// for that, so the whole sidebar scrolls instead.
		<section
			ref={section}
			className="min-h-24 flex-initial overflow-y-auto [@media(max-height:499px)]:flex-none"
		>
			<h2 id="projects" className="px-2.5 pb-1.5 text-sm font-medium text-soft">
				Projects
			</h2>
			<div className="relative">
				<Listbox
					aria-labelledby="projects"
					className="grid w-auto grid-cols-1 auto-rows-fr gap-0.5 border-0 bg-transparent p-0"
					value={project ?? ALL}
					onValueChange={(value) =>
						onProject(typeof value === "string" && value !== ALL ? value : null)
					}
				>
					<ProjectItem value={ALL} label="All projects" />
					{shown.map((name) => (
						<ProjectItem
							key={name}
							value={name}
							label={projectName(name)}
							colour={colours.get(name)}
							waiting={waitingIn(name)}
						/>
					))}
				</Listbox>
				{/* A listbox may only hold options, so these lie over its rows. An empty one is over All projects. */}
				<ul className="absolute inset-y-0 right-0 grid auto-rows-fr gap-0.5 before:content-['']">
					{shown.map((name) => (
						<li key={name} className="flex">
							<button
								type="button"
								className={ON_ROW}
								aria-label={`About ${projectName(name)}`}
								aria-current={name === about ? "page" : undefined}
								title={`About ${projectName(name)}`}
								onClick={() => onAbout(name)}
							>
								<Page />
							</button>
							<button
								type="button"
								className={ON_ROW}
								aria-label={`Hide ${projectName(name)}`}
								title={`Hide ${projectName(name)}`}
								onClick={() => thenFocus(() => onHide(name), "summary")}
							>
								<CrossedEye />
							</button>
						</li>
					))}
				</ul>
			</div>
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
									<ProjectIcon project={name} colour={colours.get(name)} />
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

function Page() {
	return (
		<svg
			viewBox="0 0 16 16"
			className="size-4 fill-none stroke-current stroke-[1.4] [stroke-linecap:round] [stroke-linejoin:round]"
			aria-hidden="true"
		>
			<rect x="3" y="1.8" width="10" height="12.4" rx="1.6" />
			<path d="M5.6 5.2h4.8M5.6 8h4.8M5.6 10.8h2.6" />
		</svg>
	);
}

function CrossedEye() {
	return (
		<svg
			viewBox="0 0 16 16"
			className="size-4 fill-none stroke-current stroke-[1.4] [stroke-linecap:round] [stroke-linejoin:round]"
			aria-hidden="true"
		>
			<path d="M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8Z" />
			<circle cx="8" cy="8" r="1.9" />
			<path d="m3 13.2 10-10.4" />
		</svg>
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
			className={`${ITEM} not-first:pr-14 data-selected:font-[650] data-selected:text-ink`}
			aria-label={waiting === 0 ? label : `${label}, ${waiting} waiting`}
		>
			{value === ALL ? (
				<span className="mx-[3.5px] flex-none">
					<Swatch />
				</span>
			) : (
				<ProjectIcon project={value} colour={colour} />
			)}
			<span className="min-w-0 truncate">{label}</span>
			{waiting === 0 ? null : <span className="ml-auto text-xs font-normal">{waiting}</span>}
		</ListboxItem>
	);
}
