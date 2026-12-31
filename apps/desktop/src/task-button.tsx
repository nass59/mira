import type { Try } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";

export const titleOf = ({ title, issue }: Pick<Try, "title" | "issue">) =>
	title ?? `Issue #${issue}`;

export function TaskButton({ task, onOpen }: { task: Task; onOpen: (key: string) => void }) {
	return (
		<button
			type="button"
			className="block max-w-full truncate text-start hover:underline hover:underline-offset-2"
			dir="auto"
			onClick={() => onOpen(task.key)}
		>
			{titleOf(task)}
		</button>
	);
}
