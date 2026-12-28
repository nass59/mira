import { z } from "zod";
import type { OutsideWork } from "./api.ts";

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

// The projects you own, and your open pull requests in any project, however old its last push.
// ponytail: the 100 you pushed to last, and your 100 newest pull requests; page through once someone has more.
export const YOURS_QUERY = `query {
	viewer {
		login
		repositories(ownerAffiliations: OWNER, first: 100, orderBy: { field: PUSHED_AT, direction: DESC }) {
			nodes { nameWithOwner createdAt pushedAt }
		}
		pullRequests(states: OPEN, first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes {
				number title isDraft createdAt headRefName
				repository { nameWithOwner createdAt pushedAt owner { login } }
				statusCheckRollup { state }
				closingIssuesReferences(first: 20) { nodes { number repository { nameWithOwner } } }
				timelineItems(itemTypes: READY_FOR_REVIEW_EVENT, last: 1) {
					nodes { ... on ReadyForReviewEvent { createdAt } }
				}
			}
		}
	}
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

const ownedSchema = z.object({
	nameWithOwner: z.string(),
	createdAt: z.iso.datetime(),
	// Null for one without any push.
	pushedAt: z.iso.datetime().nullable(),
});

const pullRequestSchema = z.object({
	number,
	title: z.string(),
	isDraft: z.boolean(),
	createdAt: z.iso.datetime(),
	headRefName: z.string(),
	repository: ownedSchema.extend({ owner: z.object({ login: z.string() }) }),
	// Null for one without any check.
	statusCheckRollup: z
		.object({ state: z.enum(["SUCCESS", "FAILURE", "ERROR", "PENDING", "EXPECTED"]) })
		.nullable(),
	closingIssuesReferences: nodes(
		z.object({ number, repository: z.object({ nameWithOwner: z.string() }) }),
	),
	timelineItems: nodes(z.object({ createdAt: z.iso.datetime() })),
});

const yoursSchema = z.object({
	data: z.object({
		viewer: z.object({
			login: z.string(),
			repositories: nodes(ownedSchema),
			pullRequests: nodes(pullRequestSchema),
		}),
	}),
});

export type OwnedProject = {
	project: string;
	createdAt: string;
	pushedAt: string | null;
	// An open one of yours.
	hasPullRequest: boolean;
};

// An open one of yours. The factory signs its own with your name too, so only the branch tells them apart.
export type PullRequest = { branch: string; work: OutsideWork };

export type Yours = {
	// One with a pull request may be in it twice.
	projects: OwnedProject[];
	// Newest first, in any project.
	pullRequests: PullRequest[];
};

export function parseYours(json: string): Yours {
	const { login, repositories, pullRequests } = yoursSchema.parse(JSON.parse(json)).data.viewer;
	const inOwned = pullRequests.nodes.filter(({ repository }) => repository.owner.login === login);

	return {
		projects: [
			...repositories.nodes.map((owned) => ownedProject(owned, false)),
			...inOwned.map(({ repository }) => ownedProject(repository, true)),
		],
		pullRequests: pullRequests.nodes.map(pullRequestOf),
	};
}

const CI_RESULTS = {
	SUCCESS: "passed",
	FAILURE: "failed",
	ERROR: "failed",
	PENDING: "running",
	EXPECTED: "running",
} as const;

function pullRequestOf(found: z.infer<typeof pullRequestSchema>): PullRequest {
	const project = found.repository.nameWithOwner;
	const readyAt = found.timelineItems.nodes[0]?.createdAt;

	return {
		branch: found.headRefName,
		work: {
			project,
			pullRequest: found.number,
			title: found.title,
			// One of another project has a number that means nothing here.
			issues: found.closingIssuesReferences.nodes
				.filter(({ repository }) => repository.nameWithOwner === project)
				.map((issue) => String(issue.number)),
			ci: found.statusCheckRollup === null ? null : CI_RESULTS[found.statusCheckRollup.state],
			isDraft: found.isDraft,
			since: found.isDraft ? found.createdAt : (readyAt ?? found.createdAt),
		},
	};
}

const ownedProject = (
	{ nameWithOwner, createdAt, pushedAt }: z.infer<typeof ownedSchema>,
	hasPullRequest: boolean,
): OwnedProject => ({ project: nameWithOwner, createdAt, pushedAt, hasPullRequest });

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
