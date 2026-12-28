import type { Task } from "@mira/core/tasks";
import { projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import { TaskButton } from "./task-button.tsx";
import { RESULTS, spentOn } from "./task-view.ts";

type Props = { task: Task; when: string; onOpen: (key: string) => void };

export function TaskRow({ task, when, onOpen }: Props) {
	const { label, tone } = RESULTS[task.latest.state];

	return (
		<li>
			<span className="result" data-tone={tone}>
				{label}
			</span>
			<div className="what">
				<TaskButton task={task} onOpen={onOpen} />
				<p className="row-links">
					<span className="muted cut">{projectName(task.project)}</span>
					<IssueLink of={task} />
					<PullRequestLink of={task.latest} />
				</p>
			</div>
			<div className="spent-on">
				<p>{spentOn(task)}</p>
				<p className="muted">{when}</p>
			</div>
		</li>
	);
}
