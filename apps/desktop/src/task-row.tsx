import type { Task } from "@mira/contract/api";
import { projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import { TaskButton } from "./task-button.tsx";
import { costText, RESULTS } from "./task-view.ts";

type Props = { task: Task; when: string; onOpen: (id: string) => void };

export function TaskRow({ task, when, onOpen }: Props) {
	const { label, tone } = RESULTS[task.state];

	return (
		<li>
			<span className="result" data-tone={tone}>
				{label}
			</span>
			<div className="what">
				<TaskButton task={task} onOpen={onOpen} />
				<p className="row-links">
					<span className="muted cut">{projectName(task.project)}</span>
					<IssueLink task={task} />
					<PullRequestLink task={task} />
				</p>
			</div>
			<div className="spent-on">
				<p>{costText(task)}</p>
				<p className="muted">{when}</p>
			</div>
		</li>
	);
}
