import type { Task } from "@mira/contract/api";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { projectName, usd } from "./format.ts";
import { costOn, isRunning } from "./task-view.ts";

type Props = {
	tasks: Task[];
	project: string | null;
	onProject: (project: string | null) => void;
	now: number;
};

// Not a project's name: those are `owner/repo`.
const ALL = "all";

export function Sidebar({ tasks, project, onProject, now }: Props) {
	const projects = [...new Set(tasks.map((task) => task.project))].sort();
	const running = tasks.filter(isRunning);

	return (
		<aside className="sidebar">
			<p className="brand">Mira</p>
			<section>
				<h2 id="projects">Projects</h2>
				<Listbox
					aria-labelledby="projects"
					value={project ?? ALL}
					onValueChange={(value) =>
						onProject(typeof value === "string" && value !== ALL ? value : null)
					}
				>
					<ProjectItem value={ALL} label="All projects" running={running.length} />
					{projects.map((name) => (
						<ProjectItem
							key={name}
							value={name}
							label={projectName(name)}
							running={running.filter((task) => task.project === name).length}
						/>
					))}
				</Listbox>
			</section>
			<p className="spent">
				<span>Spent today</span> <strong>{usd(costOn(tasks, now))}</strong>
			</p>
		</aside>
	);
}

function ProjectItem({ value, label, running }: { value: string; label: string; running: number }) {
	return (
		<ListboxItem value={value} aria-label={running === 0 ? label : `${label}, ${running} running`}>
			<span className="cut">{label}</span>
			{running === 0 ? null : <span className="count">{running}</span>}
		</ListboxItem>
	);
}
