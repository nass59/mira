import { z } from "zod";

// What Mira asks GitHub about one project, in a single call.
// ponytail: the 100 newest open issues and pull requests, and the titles of the 100 closed issues that changed last.
// An older task shows its number; page through once a project has more.
export const PROJECT_QUERY = `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		open: issues(states: OPEN, first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes { number title labels(first: 30) { nodes { name } } }
		}
		closed: issues(states: CLOSED, first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) {
			nodes { number title }
		}
		pullRequests(states: OPEN, first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes { number }
		}
	}
}`;

const number = z.number().int().positive();
const nodes = <T extends z.ZodType>(node: T) => z.object({ nodes: z.array(node) });

const answerSchema = z.object({
	data: z.object({
		repository: z.object({
			open: nodes(
				z.object({
					number,
					title: z.string(),
					// Null when an issue has no labels field, which GitHub's schema allows.
					labels: nodes(z.object({ name: z.string() })).nullable(),
				}),
			),
			closed: nodes(z.object({ number, title: z.string() })),
			pullRequests: nodes(z.object({ number })),
		}),
	}),
});

export type Repository = {
	// Newest first, the order the factory takes them in.
	openIssues: { issue: string; title: string; labels: string[] }[];
	// By issue number, closed ones included.
	titles: ReadonlyMap<string, string>;
	openPullRequests: ReadonlySet<number>;
};

export function parseRepository(json: string): Repository {
	const { open, closed, pullRequests } = answerSchema.parse(JSON.parse(json)).data.repository;

	return {
		openIssues: open.nodes.map(({ number: issue, title, labels }) => ({
			issue: String(issue),
			title,
			labels: labels?.nodes.map((label) => label.name) ?? [],
		})),
		titles: new Map(
			[...open.nodes, ...closed.nodes].map((issue) => [String(issue.number), issue.title]),
		),
		openPullRequests: new Set(pullRequests.nodes.map((pullRequest) => pullRequest.number)),
	};
}
