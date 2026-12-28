import type { Try } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";

export const titleOf = ({ title, issue }: Pick<Try, "title" | "issue">) =>
	title ?? `Issue #${issue}`;

export function TaskButton({ task, onOpen }: { task: Task; onOpen: (key: string) => void }) {
	return (
		<button type="button" className="open-task" onClick={() => onOpen(task.key)}>
			{titleOf(task)}
		</button>
	);
}
