import type { Task } from "@mira/contract/api";

const SLOTS = 4;

// A project keeps its colour as others arrive: they come oldest first. Beyond four, colours would look alike.
export function projectColours(tasks: Task[]): ReadonlyMap<string, string> {
	const projects = [...new Set(tasks.map((task) => task.project))];

	return new Map(
		projects.map((project, index) => [
			project,
			index < SLOTS ? `project-${index + 1}` : "project-other",
		]),
	);
}
