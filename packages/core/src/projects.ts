import type { OwnedProject } from "@mira/contract/github";
import { DAY_MS } from "./moment.ts";

const ACTIVE_MS = 30 * DAY_MS;

// The projects to show: those the factory worked on, then the ones you own that are active. The order gives them their
// colours, so it must not change with a push: the oldest comes first.
export function projectsToShow(worked: string[], owned: OwnedProject[], now: number): string[] {
	const active = owned
		.filter(
			({ pushedAt, hasPullRequest }) =>
				hasPullRequest || (pushedAt !== null && now - Date.parse(pushedAt) <= ACTIVE_MS),
		)
		.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

	return [...new Set([...worked, ...active.map(({ project }) => project)])];
}
