import { z } from "zod";

// What Mira asks GitHub about one project, in a single call.
// ponytail: the 100 newest open issues and pull requests, and the titles of the 100 closed issues that changed last.
// An older task shows its number; page through once a project has more.
// Each branch is asked for by name, however old. One without a pull request gives an empty list, not an error.
export const projectQuery = (branches: string[]) => `query ($owner: String!, $name: String!) {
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
		${branches.map(branchField).join("\n\t\t")}
	}
}`;

// JSON's strings are GraphQL's too. Its newest pull request is the one that counts.
const branchField = (branch: string, index: number) =>
	`branch${index}: pullRequests(headRefName: ${JSON.stringify(branch)}, first: 1, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes { number headRefName state closedAt }
		}`;

const number = z.number().int().positive();
const nodes = <T extends z.ZodType>(node: T) => z.object({ nodes: z.array(node) });

const branchSchema = nodes(
	z.object({
		number,
		headRefName: z.string(),
		state: z.enum(["OPEN", "MERGED", "CLOSED"]),
		closedAt: z.iso.datetime().nullable(),
	}),
);

const answerSchema = z.object({
	data: z.object({
		repository: z
			.object({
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
			})
			// `branch0`, `branch1` and so on.
			.catchall(branchSchema),
	}),
});

export type Decision = { decision: "approved" | "abandoned"; at: string; number: number };

export type Repository = {
	// Newest first, the order the factory takes them in.
	openIssues: { issue: string; title: string; labels: string[] }[];
	// By issue number, closed ones included.
	titles: ReadonlyMap<string, string>;
	openPullRequests: ReadonlySet<number>;
	// By branch, for the ones asked about whose pull request was merged or closed.
	decisions: ReadonlyMap<string, Decision>;
};

export function parseRepository(json: string): Repository {
	const { repository } = answerSchema.parse(JSON.parse(json)).data;
	const { open, closed, pullRequests, ...branches } = repository;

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
		decisions: new Map(
			Object.values(branches).flatMap(({ nodes: found }) => found.flatMap(decisionOf)),
		),
	};
}

function decisionOf({
	number: pullRequest,
	headRefName,
	state,
	closedAt,
}: z.infer<typeof branchSchema>["nodes"][number]): [string, Decision][] {
	if (state === "OPEN" || closedAt === null) {
		return [];
	}

	const decision = state === "MERGED" ? "approved" : "abandoned";

	return [[headRefName, { decision, at: closedAt, number: pullRequest }]];
}
