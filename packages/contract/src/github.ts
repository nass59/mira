import { z } from "zod";
import {
	type About,
	aboutSchema,
	type ChangedFile,
	type Checks,
	checksSchema,
	descriptionSchema,
	type MergeMethod,
	type MergeOffer,
	mergeMethods,
	type OutsideWork,
	type Previews,
	previewsSchema,
	type PullRequestState,
	type Reviews,
	reviewsSchema,
} from "./api.ts";

// What decides how an open pull request stands.
const STANDING = "isDraft mergeable reviewDecision headRefOid statusCheckRollup { state }";

export const OPEN_ISSUES_READ = 100;

// What Mira asks GitHub about one project, in a single call.
// ponytail: the 100 newest open issues and pull requests, and the titles of the 100 closed issues that changed last.
// An older task shows its number; page through once a project has more.
// Each branch is asked for by name, however old. One without a pull request gives an empty list, not an error.
export const projectQuery = (branches: string[]) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		open: issues(states: OPEN, first: ${OPEN_ISSUES_READ}, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes { number title viewerDidAuthor author { login } labels(first: 30) { nodes { name } } }
		}
		closed: issues(states: CLOSED, first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) {
			nodes { number title }
		}
		pullRequests(states: OPEN, first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes { number ${STANDING} }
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
// Only yours are asked their size: GitHub counts the lines on demand, and 100 of a busy project can take it over 10 s.
// ponytail: the 100 you pushed to last, and your 100 newest pull requests; page through once someone has more.
export const YOURS_QUERY = `query {
	viewer {
		login
		repositories(ownerAffiliations: OWNER, first: 100, orderBy: { field: PUSHED_AT, direction: DESC }) {
			nodes { nameWithOwner createdAt pushedAt }
		}
		pullRequests(states: OPEN, first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes {
				number title createdAt headRefName additions deletions ${STANDING}
				repository { nameWithOwner createdAt pushedAt owner { login } }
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

const standingSchema = z.object({
	isDraft: z.boolean(),
	// Unknown while GitHub works it out, after a push to either branch.
	mergeable: z.enum(["MERGEABLE", "CONFLICTING", "UNKNOWN"]),
	// Null when nobody reviewed it and the project asks for no review.
	reviewDecision: z.enum(["APPROVED", "CHANGES_REQUESTED", "REVIEW_REQUIRED"]).nullable(),
	headRefOid: z.string(),
	// Null for one without any check.
	statusCheckRollup: z
		.object({ state: z.enum(["SUCCESS", "FAILURE", "ERROR", "PENDING", "EXPECTED"]) })
		.nullable(),
});

const answerSchema = z.object({
	data: z.object({
		repository: z
			.object({
				open: nodes(
					z.object({
						number,
						title: z.string(),
						viewerDidAuthor: z.boolean(),
						// Null once the account is deleted.
						author: z.object({ login: z.string() }).nullable(),
						// Null when an issue has no labels field, which GitHub's schema allows.
						labels: nodes(z.object({ name: z.string() })).nullable(),
					}),
				),
				closed: nodes(z.object({ number, title: z.string() })),
				pullRequests: nodes(standingSchema.extend({ number })),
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

const pullRequestSchema = standingSchema.extend({
	number,
	title: z.string(),
	createdAt: z.iso.datetime(),
	headRefName: z.string(),
	additions: z.number().int(),
	deletions: z.number().int(),
	repository: ownedSchema.extend({ owner: z.object({ login: z.string() }) }),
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

// Whether the pull request at each head commit had a conflict when GitHub last knew. The parsers fill it.
// ponytail: grows by one small entry per commit seen, and two pull requests from one commit share it.
export type Conflicts = Map<string, boolean>;

export function parseYours(json: string, conflicts: Conflicts): Yours {
	const { login, repositories, pullRequests } = yoursSchema.parse(JSON.parse(json)).data.viewer;
	const inOwned = pullRequests.nodes.filter(({ repository }) => repository.owner.login === login);

	return {
		projects: [
			...repositories.nodes.map((owned) => ownedProject(owned, false)),
			...inOwned.map(({ repository }) => ownedProject(repository, true)),
		],
		pullRequests: pullRequests.nodes.map((found) => pullRequestOf(found, conflicts)),
	};
}

const CI_RESULTS = {
	SUCCESS: "passed",
	FAILURE: "failed",
	ERROR: "failed",
	PENDING: "running",
	EXPECTED: "running",
} as const;

type Standing = z.infer<typeof standingSchema>;

const ciOf = ({ statusCheckRollup }: Standing) =>
	statusCheckRollup === null ? null : CI_RESULTS[statusCheckRollup.state];

// What needs you most comes first.
function stateOf(found: Standing, conflicts: Conflicts): PullRequestState {
	const hasConflict = conflictOf(found, conflicts);
	const ci = ciOf(found);

	if (found.isDraft) {
		return "draft";
	}

	if (hasConflict) {
		return "conflict";
	}

	if (ci === "failed") {
		return "ci_failed";
	}

	if (found.reviewDecision === "CHANGES_REQUESTED") {
		return "changes_requested";
	}

	return ci === "running" ? "ci" : "review";
}

// While GitHub works it out, its last answer about the same commit stands. A new commit may have solved the conflict.
function conflictOf({ mergeable, headRefOid }: Standing, conflicts: Conflicts): boolean {
	if (mergeable !== "UNKNOWN") {
		conflicts.set(headRefOid, mergeable === "CONFLICTING");
	}

	return conflicts.get(headRefOid) ?? false;
}

function pullRequestOf(
	found: z.infer<typeof pullRequestSchema>,
	conflicts: Conflicts,
): PullRequest {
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
			ci: ciOf(found),
			state: stateOf(found, conflicts),
			lines: { added: found.additions, removed: found.deletions },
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
	// The author is null when it is you.
	openIssues: { issue: string; title: string; author: string | null; labels: string[] }[];
	// By issue number, closed ones included.
	titles: ReadonlyMap<string, string>;
	openPullRequests: ReadonlyMap<number, PullRequestState>;
	// By branch, for the ones asked about whose pull request was merged or closed.
	decisions: ReadonlyMap<string, Decision>;
	// When Mira asked for this answer, in milliseconds.
	askedAt: number;
	// GitHub did not answer since.
	isSilent: boolean;
};

export function parseRepository(
	json: string,
	conflicts: Conflicts,
): Omit<Repository, "askedAt" | "isSilent"> {
	const { repository } = answerSchema.parse(JSON.parse(json)).data;
	const { open, closed, pullRequests, ...branches } = repository;

	return {
		openIssues: open.nodes.map(({ number: issue, title, viewerDidAuthor, author, labels }) => ({
			issue: String(issue),
			title,
			// GitHub shows a deleted account under this name.
			author: viewerDidAuthor ? null : (author?.login ?? "ghost"),
			labels: labels?.nodes.map((label) => label.name) ?? [],
		})),
		titles: new Map(
			[...open.nodes, ...closed.nodes].map((issue) => [String(issue.number), issue.title]),
		),
		openPullRequests: new Map(
			pullRequests.nodes.map((found) => [found.number, stateOf(found, conflicts)]),
		),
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

const labelsSchema = z.array(z.object({ name: z.string() }));

// GitHub's REST answer once labels were added to an issue: all it has now.
export const parseLabels = (json: string): string[] =>
	labelsSchema.parse(JSON.parse(json)).map(({ name }) => name);

const sizeSchema = z.object({
	state: z.enum(["open", "closed"]),
	head: z.object({ sha: z.string() }),
	base: z.object({ sha: z.string() }),
	commits: z.number().int(),
	changed_files: z.number().int(),
	additions: z.number().int(),
	deletions: z.number().int(),
});

export type Size = {
	head: string;
	// The commit its changes start from, on the branch it goes into.
	base: string;
	// Neither merged nor closed.
	isOpen: boolean;
	commitCount: number;
	fileCount: number;
	added: number;
	removed: number;
};

// GitHub's REST answer about one pull request.
export function parseSize(json: string): Size {
	const found = sizeSchema.parse(JSON.parse(json));

	return {
		head: found.head.sha,
		base: found.base.sha,
		isOpen: found.state === "open",
		commitCount: found.commits,
		fileCount: found.changed_files,
		added: found.additions,
		removed: found.deletions,
	};
}

const filesSchema = z.array(
	z.object({
		filename: z.string(),
		// Git's id of its content.
		sha: z.string().nullable(),
		previous_filename: z.string().optional(),
		status: z.string(),
		additions: z.number().int(),
		deletions: z.number().int(),
		// Missing for a binary file, one too large, and one without a changed line.
		patch: z.string().optional(),
	}),
);

// One page of GitHub's REST answer about its files.
export const parseFiles = (json: string): ChangedFile[] =>
	changedFilesOf(filesSchema.parse(JSON.parse(json)));

const comparisonSchema = z.object({
	// "ahead" when the second commit holds the first one and more.
	status: z.enum(["ahead", "behind", "diverged", "identical"]),
	ahead_by: z.number().int(),
	// Only on the first page.
	files: filesSchema.optional(),
});

// What the second of two commits has and the first has not.
export type Comparison = { isAhead: boolean; aheadBy: number; files: ChangedFile[] };

// GitHub's REST answer about two commits.
export function parseComparison(json: string): Comparison {
	const { status, ahead_by: aheadBy, files = [] } = comparisonSchema.parse(JSON.parse(json));

	return { isAhead: status === "ahead", aheadBy, files: changedFilesOf(files) };
}

function changedFilesOf(files: z.infer<typeof filesSchema>): ChangedFile[] {
	return files.map((file) => ({
		path: file.filename,
		oldPath: file.status === "renamed" ? (file.previous_filename ?? null) : null,
		change: file.status === "added" || file.status === "removed" ? file.status : "changed",
		added: file.additions,
		removed: file.deletions,
		diff: file.patch ?? null,
		// Of a deleted file, GitHub gives what it held before, which depends on what it is compared with.
		contentId: file.status === "removed" ? "deleted" : file.sha,
	}));
}

// The deployments of its last commit only, so an older preview never shows.
export const previewsQuery = (pullRequest: number) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		pullRequest(number: ${pullRequest}) {
			state
			commits(last: 1) {
				nodes {
					commit {
						deployments(first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
							nodes { environment state latestStatus { environmentUrl } }
						}
					}
				}
			}
		}
	}
}`;

const deploymentSchema = z.object({
	environment: z.string().nullable(),
	state: z.string().nullable(),
	// Null until the deployment system says something.
	latestStatus: z.object({ environmentUrl: z.string().nullable() }).nullable(),
});

const deploymentsSchema = z.object({
	data: z.object({
		repository: z.object({
			pullRequest: z.object({
				state: z.enum(["OPEN", "MERGED", "CLOSED"]),
				commits: nodes(z.object({ commit: z.object({ deployments: nodes(deploymentSchema) }) })),
			}),
		}),
	}),
});

// Such as "Preview", "Preview – web", "web (Preview)" or "web-pr-12". Only the name tells: Vercel does not mark its
// production deployments as such. One that says neither is left out, as it may be production.
const PREVIEW = /(?<![a-z])(?:previews?|pr[\s#/_-]*\d+)(?![a-z])/i;
const PRODUCTION = /(?<![a-z])prod(?:uction)?(?![a-z])/i;

// What Vercel and Cloudflare put around the name of the app.
const AROUND_APP = /^preview\s+[–-]\s+|\s+\(preview\)$/i;

// A state that is not here, such as INACTIVE, is of a preview that was taken down.
const PREVIEW_STATES = new Map<string | null, Previews[number]["state"]>([
	[null, "building"],
	["PENDING", "building"],
	["QUEUED", "building"],
	["IN_PROGRESS", "building"],
	["WAITING", "building"],
	["ACTIVE", "ready"],
	["SUCCESS", "ready"],
	["ERROR", "failed"],
	["FAILURE", "failed"],
	["ABANDONED", "failed"],
]);

export function parsePreviews(json: string): Previews {
	const { state, commits } = deploymentsSchema.parse(JSON.parse(json)).data.repository.pullRequest;

	// Vercel deletes the preview some time after, and GitHub goes on calling it active.
	if (state !== "OPEN") {
		return [];
	}

	const newest = new Map<string, z.infer<typeof deploymentSchema>>();

	// Newest first. A newer one that is not ready hides the older one of the same app.
	for (const deployment of commits.nodes.flatMap(({ commit }) => commit.deployments.nodes)) {
		const { environment } = deployment;

		if (
			environment !== null &&
			PREVIEW.test(environment) &&
			!PRODUCTION.test(environment) &&
			!newest.has(environment)
		) {
			newest.set(environment, deployment);
		}
	}

	return [...newest]
		.flatMap(([environment, deployment]) => previewOf(environment, deployment))
		.sort((a, b) => a.name.localeCompare(b.name));
}

function previewOf(
	environment: string,
	{ state: said, latestStatus }: z.infer<typeof deploymentSchema>,
): Previews {
	const state = PREVIEW_STATES.get(said);

	if (state === undefined) {
		return [];
	}

	const name = environment.replace(AROUND_APP, "");

	if (state !== "ready") {
		return [{ name, state, url: null }];
	}

	// Without an address that Mira may open, there is nothing to offer.
	const url = previewsSchema.element.shape.url.safeParse(latestStatus?.environmentUrl ?? null).data;

	return url ? [{ name, state, url }] : [];
}

// Fetched only while its page is on screen.
export const ABOUT_QUERY = `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		description
		languages(first: 5, orderBy: { field: SIZE, direction: DESC }) {
			totalSize
			edges { size node { name } }
		}
		defaultBranchRef {
			target { ... on Commit { history(first: 5) { nodes { messageHeadline committedDate url } } } }
		}
	}
}`;

const aboutAnswerSchema = z.object({
	data: z.object({
		repository: z.object({
			description: z.string().nullable(),
			languages: z
				.object({
					totalSize: z.number(),
					edges: z.array(z.object({ size: z.number(), node: z.object({ name: z.string() }) })),
				})
				.nullable(),
			// Null for one without any commit.
			defaultBranchRef: z
				.object({
					target: z.object({
						history: nodes(
							z.object({
								messageHeadline: z.string(),
								committedDate: z.iso.datetime({ offset: true }),
								url: aboutSchema.shape.commits.element.shape.url,
							}),
						),
					}),
				})
				.nullable(),
		}),
	}),
});

export function parseAbout(json: string): Omit<About, "readme"> {
	const { description, languages, defaultBranchRef } = aboutAnswerSchema.parse(JSON.parse(json))
		.data.repository;

	return {
		description: description ?? "",
		languages:
			languages?.edges.map(({ size, node }) => ({
				name: node.name,
				share: size / languages.totalSize,
			})) ?? [],
		commits:
			defaultBranchRef?.target.history.nodes.map(({ messageHeadline, committedDate, url }) => ({
				title: messageHeadline,
				at: new Date(committedDate).toISOString(),
				url,
			})) ?? [],
	};
}

// ponytail: GitHub leaves out the text of one over 1 MB, which fails here; ask for it raw if someone has such a README.
const readmeSchema = z.object({
	path: z.string(),
	content: z.string(),
	encoding: z.literal("base64"),
});

// GitHub's REST answer about the README, wherever it is.
export function parseReadme(json: string): NonNullable<About["readme"]> {
	const { path, content } = readmeSchema.parse(JSON.parse(json));
	const bytes = Uint8Array.from(atob(content), (character) => character.charCodeAt(0));

	return {
		text: new TextDecoder().decode(bytes),
		path,
		isMarkdown: /\.(md|markdown|mdown|mkdn?)$/i.test(path),
	};
}

// Where a project's icon can be, the best place first. The first is the root.
const ICON_FOLDERS = [
	"",
	"public",
	"app",
	"src/app",
	"apps/web/public",
	"apps/web/app",
	"src-tauri/icons",
	"apps/desktop/src-tauri/icons",
];

// Not a logo: it is often a wide word, which nobody can read this small.
const ICON_NAMES = [
	"icon.svg",
	"icon.png",
	"favicon.svg",
	"favicon.png",
	"apple-touch-icon.png",
	"favicon.ico",
];

export const ICON_QUERY = `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		${ICON_FOLDERS.map(
			(folder, index) =>
				`folder${index}: object(expression: "HEAD:${folder}") { ... on Tree { entries { name oid size } } }`,
		).join("\n\t\t")}
	}
}`;

const iconFolderSchema = z
	.object({
		entries: z.array(
			z.object({ name: z.string(), oid: z.string().regex(/^[0-9a-f]+$/), size: z.number() }),
		),
	})
	.nullable();

const iconAnswerSchema = z.object({
	data: z.object({ repository: z.record(z.string(), iconFolderSchema) }),
});

// The id of the best one of at most `maxBytes`.
export function parseIconPlace(json: string, maxBytes: number): string | undefined {
	const folders = iconAnswerSchema.parse(JSON.parse(json)).data.repository;

	return ICON_FOLDERS.flatMap((_, index) => {
		const entries = folders[`folder${index}`]?.entries ?? [];

		return ICON_NAMES.flatMap((name) => entries.filter((entry) => entry.name === name));
	}).find(({ size }) => size > 0 && size <= maxBytes)?.oid;
}

const blobSchema = z.object({ content: z.string(), encoding: z.literal("base64") });

// GitHub's REST answer about a file's content, which it breaks into lines.
export const parseBlob = (json: string): string =>
	blobSchema.parse(JSON.parse(json)).content.replaceAll("\n", "");

// Fetched only for the one on screen.
export const descriptionQuery = (pullRequest: number) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		pullRequest(number: ${pullRequest}) { body }
	}
}`;

const descriptionAnswerSchema = z.object({
	data: z.object({
		repository: z.object({ pullRequest: z.object({ body: descriptionSchema }) }),
	}),
});

// Its Markdown. Empty when it has none.
export const parseDescription = (json: string): string =>
	descriptionAnswerSchema.parse(JSON.parse(json)).data.repository.pullRequest.body;

// ponytail: the 100 latest of each, resolved threads included; page through once a pull request has more.
export const reviewsQuery = (pullRequest: number) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		pullRequest(number: ${pullRequest}) {
			reviews(last: 100, states: [APPROVED, CHANGES_REQUESTED]) {
				totalCount
				nodes { state submittedAt url body author { __typename login } }
			}
			reviewThreads(last: 100) {
				totalCount
				nodes {
					isResolved isOutdated path line originalLine
					comments(first: 1) {
						totalCount
						nodes { state url body author { __typename login } }
					}
				}
			}
		}
	}
}`;

const totalCount = z.number().int();

const writtenSchema = z.object({
	url: reviewsSchema.shape.reviews.element.shape.url,
	body: z.string(),
	// Null once the account is deleted.
	author: z.object({ __typename: z.string(), login: z.string() }).nullable(),
});

const reviewsAnswerSchema = z.object({
	data: z.object({
		repository: z.object({
			pullRequest: z.object({
				// One that was dismissed has another state, so it is not among them.
				reviews: nodes(
					writtenSchema.extend({
						state: z.enum(["APPROVED", "CHANGES_REQUESTED"]),
						submittedAt: z.iso.datetime(),
					}),
				).extend({ totalCount }),
				reviewThreads: nodes(
					z.object({
						isResolved: z.boolean(),
						isOutdated: z.boolean(),
						path: z.string(),
						// Null once outdated, and for a whole file.
						line: z.number().int().nullable(),
						originalLine: z.number().int().nullable(),
						comments: nodes(
							writtenSchema.extend({ state: z.enum(["PENDING", "SUBMITTED"]) }),
						).extend({ totalCount }),
					}),
				).extend({ totalCount }),
			}),
		}),
	}),
});

export function parseReviews(json: string): Reviews {
	const { reviews, reviewThreads } = reviewsAnswerSchema.parse(JSON.parse(json)).data.repository
		.pullRequest;
	const approvals = reviews.nodes.filter(({ state }) => state === "APPROVED");

	// O(n²) in reviews, 100 at most.
	const asking = reviews.nodes.filter(
		({ state, author, submittedAt }) =>
			state === "CHANGES_REQUESTED" &&
			!approvals.some(
				(approval) =>
					author !== null &&
					approval.author?.login === author.login &&
					Date.parse(approval.submittedAt) > Date.parse(submittedAt),
			),
	);

	const threads = reviewThreads.nodes.flatMap(({ isResolved, comments, ...thread }) => {
		const first = comments.nodes[0];

		// GitHub also gives you the drafts of a review you did not send yet.
		if (isResolved || first === undefined || first.state === "PENDING") {
			return [];
		}

		return [
			{
				...writtenOf(first),
				path: thread.path,
				line: thread.line ?? thread.originalLine,
				isOutdated: thread.isOutdated,
				replyCount: comments.totalCount - 1,
			},
		];
	});

	return {
		reviews: peopleFirst(asking.map(writtenOf)),
		threads: peopleFirst(threads),
		isPartial: [reviews, reviewThreads].some((found) => found.totalCount > found.nodes.length),
	};
}

const writtenOf = ({ url, body, author }: z.infer<typeof writtenSchema>) => ({
	// GitHub shows a deleted account under this name.
	author: author?.login ?? "ghost",
	isBot: author?.__typename === "Bot",
	text: body,
	url,
});

const peopleFirst = <T extends { isBot: boolean }>(written: T[]): T[] =>
	[...written].sort((a, b) => Number(a.isBot) - Number(b.isBot));

// ponytail: the first 100 checks; page through once a project has more.
export const checksQuery = (pullRequest: number) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		pullRequest(number: ${pullRequest}) {
			commits(last: 1) {
				nodes {
					commit {
						statusCheckRollup {
							contexts(first: 100) {
								totalCount
								nodes {
									__typename
									... on CheckRun {
										name conclusion startedAt detailsUrl
										checkSuite { workflowRun { event workflow { name } } }
									}
									... on StatusContext { context state targetUrl }
								}
							}
						}
					}
				}
			}
		}
	}
}`;

const checkRunSchema = z.object({
	__typename: z.literal("CheckRun"),
	name: z.string(),
	// Null until it ends.
	conclusion: z.string().nullable(),
	startedAt: z.iso.datetime().nullable(),
	detailsUrl: z.string().nullable(),
	checkSuite: z
		.object({
			// Null for one that GitHub Actions does not run.
			workflowRun: z
				.object({ event: z.string(), workflow: z.object({ name: z.string() }) })
				.nullable(),
		})
		.nullable(),
});

// The older kind, which some services still send. GitHub keeps only the newest of each.
const statusSchema = z.object({
	__typename: z.literal("StatusContext"),
	context: z.string(),
	state: z.string(),
	targetUrl: z.string().nullable(),
});

const contextsSchema = nodes(
	z.discriminatedUnion("__typename", [checkRunSchema, statusSchema]),
).extend({ totalCount: z.number().int() });

const checksAnswerSchema = z.object({
	data: z.object({
		repository: z.object({
			pullRequest: z.object({
				commits: nodes(
					z.object({
						commit: z.object({
							// Null for one without any check.
							statusCheckRollup: z.object({ contexts: contextsSchema }).nullable(),
						}),
					}),
				),
			}),
		}),
	}),
});

type CheckRun = z.infer<typeof checkRunSchema>;
type Check = Checks["checks"][number];

const CHECK_ORDER: Check["state"][] = ["failed", "running", "passed", "skipped"];

export function parseChecks(json: string): Checks {
	const { commits } = checksAnswerSchema.parse(JSON.parse(json)).data.repository.pullRequest;
	const contexts = commits.nodes[0]?.commit.statusCheckRollup?.contexts;

	if (contexts === undefined) {
		return { total: 0, checks: [] };
	}

	const runs = contexts.nodes.filter((found) => found.__typename === "CheckRun");
	const statuses = contexts.nodes.filter((found) => found.__typename === "StatusContext");
	const newest = newestRuns(runs);

	const checks = [
		...newest.map((run) => ({
			name: nameOf(run),
			state: checkStateOf(run.conclusion),
			url: logOf(run.detailsUrl),
		})),
		...statuses.map(({ context, state, targetUrl }) => ({
			name: context,
			state: checkStateOf(state),
			url: logOf(targetUrl),
		})),
	].sort(
		(a, b) =>
			CHECK_ORDER.indexOf(a.state) - CHECK_ORDER.indexOf(b.state) || a.name.localeCompare(b.name),
	);

	return { total: contexts.totalCount - (runs.length - newest.length), checks };
}

// One that ran again counts once. The same check may run for a push and for the pull request, and those are two.
function newestRuns(runs: CheckRun[]): CheckRun[] {
	const newest = new Map<string, CheckRun>();

	for (const run of runs) {
		const key = JSON.stringify([nameOf(run), run.checkSuite?.workflowRun?.event]);
		const other = newest.get(key);

		if (other === undefined || startOf(run) >= startOf(other)) {
			newest.set(key, run);
		}
	}

	return [...newest.values()];
}

// One that has not started yet is the newest.
const startOf = ({ startedAt }: CheckRun) =>
	startedAt === null ? Number.POSITIVE_INFINITY : Date.parse(startedAt);

// As GitHub writes it, since many are only called "test".
function nameOf({ name, checkSuite }: CheckRun): string {
	const workflow = checkSuite?.workflowRun?.workflow.name;

	return workflow === undefined ? name : `${workflow} / ${name}`;
}

// The conclusion of a check run, or the state of a status. One that is not known here did not pass, so it shows.
function checkStateOf(said: string | null): Check["state"] {
	switch (said) {
		case null:
		case "PENDING":
		case "EXPECTED":
			return "running";
		case "SUCCESS":
			return "passed";
		case "SKIPPED":
		case "NEUTRAL":
			return "skipped";
		default:
			return "failed";
	}
}

const logOf = (url: string | null) =>
	checksSchema.shape.checks.element.shape.url.safeParse(url).data ?? null;

// How an issue stands right now, to act on it.
export const issueQuery = (issue: number) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		issue(number: ${issue}) {
			state
			labels(first: 100) { nodes { name } }
			comments(last: 50) { nodes { body } }
		}
	}
}`;

const issueSchema = z.object({
	data: z.object({
		repository: z.object({
			issue: z.object({
				state: z.enum(["OPEN", "CLOSED"]),
				labels: nodes(z.object({ name: z.string() })),
				comments: nodes(z.object({ body: z.string() })),
			}),
		}),
	}),
});

export function parseIssue(json: string) {
	const { state, labels, comments } = issueSchema.parse(JSON.parse(json)).data.repository.issue;

	return {
		isOpen: state === "OPEN",
		labels: labels.nodes.map(({ name }) => name),
		// The latest ones, oldest first.
		comments: comments.nodes.map(({ body }) => body),
	};
}

// How a pull request stands right now, to ask the factory for changes on it.
export const revisableQuery = (pullRequest: number) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		pullRequest(number: ${pullRequest}) {
			state
			headRefName
			comments(last: 50) { nodes { body } }
		}
	}
}`;

const revisableSchema = z.object({
	data: z.object({
		repository: z.object({
			pullRequest: z.object({
				state: z.enum(["OPEN", "MERGED", "CLOSED"]),
				headRefName: z.string(),
				comments: nodes(z.object({ body: z.string() })),
			}),
		}),
	}),
});

export function parseRevisable(json: string) {
	const { state, headRefName, comments } = revisableSchema.parse(JSON.parse(json)).data.repository
		.pullRequest;

	return {
		// The factory looks for requests only on its own branches, which all start with this.
		isRevisable: state === "OPEN" && headRefName.startsWith("factory/"),
		// The latest ones, oldest first.
		comments: comments.nodes.map(({ body }) => body),
	};
}

// How a pull request stands right now, and what its project allows, to merge it.
export const mergeQuery = (pullRequest: number) => `query ($owner: String!, $name: String!) {
	repository(owner: $owner, name: $name) {
		viewerPermission
		viewerDefaultMergeMethod
		mergeCommitAllowed
		squashMergeAllowed
		rebaseMergeAllowed
		pullRequest(number: ${pullRequest}) {
			state
			isDraft
			headRefOid
			baseRefName
			reviewDecision
			mergeStateStatus
			isMergeQueueEnabled
			baseRef {
				refUpdateRule { requiresLinearHistory }
				rules(first: 100) {
					nodes { type parameters { ... on PullRequestParameters { allowedMergeMethods } } }
				}
			}
		}
	}
}`;

const METHODS = { MERGE: "merge", SQUASH: "squash", REBASE: "rebase" } as const;

const methodSchema = z
	.enum(["MERGE", "SQUASH", "REBASE"])
	.transform((method): MergeMethod => METHODS[method]);

const ruleSchema = z.object({
	type: z.string(),
	// Only a rule about pull requests names methods.
	parameters: z.object({ allowedMergeMethods: z.array(methodSchema).nullish() }).nullable(),
});

const mergeStandingSchema = z.object({
	data: z.object({
		repository: z.object({
			viewerPermission: z.string().nullable(),
			viewerDefaultMergeMethod: methodSchema,
			mergeCommitAllowed: z.boolean(),
			squashMergeAllowed: z.boolean(),
			rebaseMergeAllowed: z.boolean(),
			pullRequest: z.object({
				state: z.enum(["OPEN", "MERGED", "CLOSED"]),
				isDraft: z.boolean(),
				headRefOid: z.string(),
				baseRefName: z.string(),
				reviewDecision: standingSchema.shape.reviewDecision,
				mergeStateStatus: z.string(),
				isMergeQueueEnabled: z.boolean(),
				// Null once the branch is deleted.
				baseRef: z
					.object({
						refUpdateRule: z.object({ requiresLinearHistory: z.boolean() }).nullable(),
						rules: nodes(ruleSchema).nullable(),
					})
					.nullable(),
			}),
		}),
	}),
});

type MergeRepository = z.infer<typeof mergeStandingSchema>["data"]["repository"];

export type MergeStanding = {
	isMerged: boolean;
	head: string;
	methods: MergeMethod[];
	offer: MergeOffer;
};

export function parseMergeStanding(json: string): MergeStanding {
	const { repository } = mergeStandingSchema.parse(JSON.parse(json)).data;
	const { state, headRefOid, baseRefName } = repository.pullRequest;
	const methods = methodsOf(repository);
	const usual = repository.viewerDefaultMergeMethod;
	const method = methods.includes(usual) ? usual : (methods[0] ?? null);

	return {
		isMerged: state === "MERGED",
		head: headRefOid,
		methods,
		offer: {
			base: baseRefName,
			method,
			blocker:
				blockerOf(repository) ??
				(method === null ? "The project's rules leave no way to merge it from here." : null),
		},
	};
}

// The project's settings, less what the rules of the branch forbid.
function methodsOf(repository: MergeRepository): MergeMethod[] {
	const { baseRef } = repository.pullRequest;
	const rules = baseRef?.rules?.nodes ?? [];
	const isLinear =
		baseRef?.refUpdateRule?.requiresLinearHistory === true ||
		rules.some(({ type }) => type === "REQUIRED_LINEAR_HISTORY");
	const allowed: Record<MergeMethod, boolean> = {
		merge: repository.mergeCommitAllowed && !isLinear,
		squash: repository.squashMergeAllowed,
		rebase: repository.rebaseMergeAllowed,
	};

	return mergeMethods.filter(
		(method) =>
			allowed[method] &&
			rules.every(({ parameters }) => parameters?.allowedMergeMethods?.includes(method) ?? true),
	);
}

const CAN_MERGE = new Set(["ADMIN", "MAINTAIN", "WRITE"]);

// GitHub lets an admin's call pass the project's rules without a word, so Mira must refuse by itself. A state that is
// not known here refuses too.
function blockerOf({ viewerPermission, pullRequest }: MergeRepository): string | null {
	const { state, isDraft, baseRefName, reviewDecision, isMergeQueueEnabled } = pullRequest;

	if (state !== "OPEN") {
		return state === "MERGED" ? "It is already merged." : "It is closed.";
	}

	if (!CAN_MERGE.has(viewerPermission ?? "")) {
		return "You are not allowed to merge in this project.";
	}

	if (isDraft) {
		return "It is still a draft.";
	}

	if (isMergeQueueEnabled) {
		return "Its project merges through a queue, which you join on GitHub.";
	}

	if (reviewDecision === "CHANGES_REQUESTED") {
		return "A review asked for changes.";
	}

	switch (pullRequest.mergeStateStatus) {
		case "CLEAN":
		case "HAS_HOOKS":
			return null;
		case "DIRTY":
			return `It conflicts with ${baseRefName}.`;
		case "BEHIND":
			return `The project wants it up to date with ${baseRefName} first.`;
		case "UNSTABLE":
			return "Not all its checks passed.";
		case "BLOCKED":
			return "The project's rules block it, such as a missing review or check. GitHub says which.";
		default:
			return "GitHub is still working out whether it can be merged.";
	}
}

// GitHub's REST answer to closing a pull request. One that was merged is closed too.
const closedAnswerSchema = z.object({ state: z.literal("closed"), merged: z.boolean() });

export const parseClosed = (json: string) => ({
	isMerged: closedAnswerSchema.parse(JSON.parse(json)).merged,
});
