import type { Task } from "@mira/contract/api";

export const titleOf = ({ title, issue }: Task) => title ?? `Issue #${issue}`;

export function TaskButton({ task, onOpen }: { task: Task; onOpen: (id: string) => void }) {
	return (
		<button type="button" className="open-task" onClick={() => onOpen(task.id)}>
			{titleOf(task)}
		</button>
	);
}
