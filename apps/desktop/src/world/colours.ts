const SLOTS = 4;

// A project keeps its colour as others arrive: those the factory worked on come oldest first. Beyond four, colours would look alike.
export function projectColours(projects: string[]): ReadonlyMap<string, string> {
	return new Map(
		projects.map((project, index) => [
			project,
			index < SLOTS ? `project-${index + 1}` : "project-other",
		]),
	);
}
