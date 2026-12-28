import type { Try } from "@mira/contract/api";

const SLOTS = 4;

// A project keeps its colour as others arrive: they come oldest first. Beyond four, colours would look alike.
export function projectColours(tries: Try[]): ReadonlyMap<string, string> {
	const projects = [...new Set(tries.map((aTry) => aTry.project))];

	return new Map(
		projects.map((project, index) => [
			project,
			index < SLOTS ? `project-${index + 1}` : "project-other",
		]),
	);
}
