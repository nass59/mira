import type { Task } from "@mira/core/tasks";
import type { ReactNode } from "react";
import { projectName } from "./format.ts";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import { TaskButton } from "./task-button.tsx";
import { RESULTS, spentOn } from "./task-view.ts";
import { type Tone, TONES } from "./tones.ts";

type RowProps = { label: string; tone: Tone; aside: ReactNode; children: ReactNode };

export function Row({ label, tone, aside, children }: RowProps) {
	return (
		<li className="grid grid-cols-[108px_minmax(0,1fr)_max-content] items-baseline gap-3 border-line px-4 py-2.5 not-first:border-t">
			<span className={`text-sm font-semibold ${TONES[tone]}`}>{label}</span>
			<div className="min-w-0">{children}</div>
			{aside}
		</li>
	);
}

type Props = { task: Task; when: string; onOpen: (key: string) => void };

export function TaskRow({ task, when, onOpen }: Props) {
	const aside = (
		<div className="text-end">
			<p>{spentOn(task)}</p>
			<p className="text-sm text-soft">{when}</p>
		</div>
	);

	return (
		<Row {...RESULTS[task.latest.state]} aside={aside}>
			<TaskButton task={task} onOpen={onOpen} />
			<p className="flex min-w-0 gap-3 text-sm [&>a]:flex-none">
				<span className="min-w-0 truncate text-soft">{projectName(task.project)}</span>
				<IssueLink of={task} />
				<PullRequestLink of={task.latest} />
			</p>
		</Row>
	);
}
