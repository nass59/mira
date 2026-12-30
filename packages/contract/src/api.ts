import { z } from "zod";

// What the core tells the UI: facts from the logs. Ages, totals and "today" depend on the clock, so the UI adds them.
const at = z.iso.datetime();

const actionSchema = z.object({ at, tool: z.string(), summary: z.string() });

export const stepSchema = z.object({
	stage: z.string(),
	startedAt: at,
	endedAt: at.nullable(),
	// Null when the log does not say.
	model: z.string().nullable(),
	// Null while the step runs, and for a step whose cost was never logged.
	costUsd: z.number().nullable(),
	// The stage it led to, or "end". Null when it did not pass.
	next: z.string().nullable(),
	lastAction: actionSchema.nullable(),
	// The ones the agent opened.
	skills: z.array(z.string()),
	// The ones the factory gave it at the start, opened or not.
	givenSkills: z.array(z.string()),
});

// The stages a project's tasks can go through.
const blueprintSchema = z.object({
	// The log does not say it, so Mira guessed it from what the project's tries did.
	isGuess: z.boolean(),
	// Where a task starts by default. Null for a guess without any step to go by.
	start: z.string().nullable(),
	// In its own order, each with the stages it can go to, or "end".
	stages: z.array(z.object({ name: z.string(), to: z.array(z.string()) })),
});

// How an open pull request stands on GitHub.
export const pullRequestStates = [
	"draft",
	"conflict",
	"ci_failed",
	"changes_requested",
	"ci",
	"review",
] as const;

export const tryStates = [
	"working",
	"paused",
	// Its log has no end, and the factory process that ran it is gone.
	"interrupted",
	// Its pull request waits for CI.
	"ci",
	// CI failed on its pull request: for a draft, still after a rerun.
	"ci_failed",
	// Its pull request conflicts with the branch it goes into.
	"conflict",
	"changes_requested",
	"review",
	"done",
	"needs_info",
	// It ended with smaller issues in place of this one, and asks nothing.
	"split",
	"handed_back",
	"failed",
	"stopped",
	"merged",
	"closed",
] as const;

// How many a pull request changes.
const linesSchema = z.object({ added: z.number().int(), removed: z.number().int() });

// One Delivery of the factory: one try at one issue.
export const trySchema = z.object({
	id: z.string(),
	project: z.string(),
	issue: z.string(),
	// Null until GitHub gave it.
	title: z.string().nullable(),
	state: z.enum(tryStates),
	startedAt: at,
	endedAt: at.nullable(),
	pausedUntil: at.nullable(),
	// When its draft pull request became ready for review. Null for one opened ready.
	readyAt: at.nullable(),
	// When the factory gave up on its draft's CI. Null once CI runs again or the draft is ready.
	ciFailedAt: at.nullable(),
	// When its pull request was merged or closed.
	decidedAt: at.nullable(),
	pullRequest: z.number().nullable(),
	// Null unless GitHub says that its pull request is open, and yours: the factory signs with your name.
	lines: linesSchema.nullable(),
	// The smaller issues the factory made of this one, in the order to build them. Empty for one it did not split.
	splitInto: z.array(
		z.object({
			issue: z.string(),
			// Null until GitHub gave it.
			title: z.string().nullable(),
			// On GitHub, whoever closed it.
			isClosed: z.boolean(),
		}),
	),
	// It ended or was interrupted, and waits for something only you can do on GitHub.
	needsYou: z.boolean(),
	// What its project allowed in a day when it started. Null when the log does not say.
	dailyLimits: z.object({ usd: z.number(), tries: z.number() }).nullable(),
	// The one it runs. A project's newest is that of its latest try whose log says it, or else the guess.
	blueprint: blueprintSchema,
	steps: z.array(stepSchema),
});

// A labelled issue the factory has not started.
export const queuedIssueSchema = z.object({
	project: z.string(),
	issue: z.string(),
	title: z.string(),
});

// The open issues of a project that the factory never started, newest first.
export const backlogSchema = z.object({
	project: z.string(),
	// Mira read only the newest open issues, so older ones may be missing.
	isCut: z.boolean(),
	issues: z.array(
		z.object({
			issue: z.string(),
			title: z.string(),
			// Null when it is you.
			author: z.string().nullable(),
			// An open one of yours or the factory's that closes it when merged.
			pullRequest: z.number().nullable(),
		}),
	),
});

// A pull request you opened without the factory, still open.
export const outsideWorkSchema = z.object({
	project: z.string(),
	pullRequest: z.number(),
	title: z.string(),
	// Those of the same project it closes when merged.
	issues: z.array(z.string()),
	// Null when it has no checks.
	ci: z.enum(["running", "passed", "failed"]).nullable(),
	state: z.enum(pullRequestStates),
	lines: linesSchema,
	// When it became ready for review, or was opened.
	since: at,
});

// How fresh the answers from GitHub are. An answer that it does not know a project counts as one.
export const githubStatusSchema = z.object({
	// When all projects, and the list of them, had their latest answer: the oldest of them. Null while one never had any.
	answeredAt: at.nullable(),
	// Since when one of them has no newer answer, or waits for its first.
	silentSince: at,
	// Projects GitHub never answered about, so what waits for you there is a guess from the logs.
	unanswered: z.array(z.string()),
	// Why the one silent the longest got no answer the last time.
	problem: z
		.object({
			kind: z.enum(["no_gh", "signed_out", "no_answer"]),
			text: z.string(),
			// Fixes it, or says more about it.
			command: z.string(),
		})
		.nullable(),
});

export const snapshotSchema = z.object({
	// Oldest first.
	tries: z.array(trySchema),
	queue: z.array(queuedIssueSchema),
	// One for each project the factory worked on, once GitHub answered about it.
	backlogs: z.array(backlogSchema),
	outside: z.array(outsideWorkSchema),
	// Those the factory worked on, oldest first, then the others you work on. The order gives them their colours.
	projects: z.array(z.string()),
	// Projects without an answer from GitHub: not asked yet, unreachable, or unknown there.
	unread: z.array(z.string()),
	github: githubStatusSchema,
	// Whether any factory process runs. Its markers do not say for which project.
	factoryOn: z.boolean(),
	// What Mira could not read in the logs, in words for the user.
	problems: z.array(z.string()),
});

// The long parts of one try, fetched only for the one on screen.
export const tryDetailSchema = z.object({
	// Why it was refused or broke off. Null when the steps tell it all.
	reason: z.string().nullable(),
	// How big and how risky triage says the issue is. Null when the log does not say.
	estimate: z
		.object({
			// These are null when triage did not give them.
			points: z.number().nullable(),
			pointsWhy: z.string().nullable(),
			risk: z.string().nullable(),
			riskWhy: z.string().nullable(),
		})
		.nullable(),
	// One per step of the try, in the same order.
	steps: z.array(
		z.object({
			failure: z.string().nullable(),
			// What the agent wrote at the end, in Markdown.
			report: z.string().nullable(),
			// The project's own checks, run by the factory after the step.
			checks: z.array(z.object({ name: z.string(), ok: z.boolean() })),
			actions: z.array(actionSchema),
		}),
	),
});

const changedFilesSchema = z.array(
	z.object({
		path: z.string(),
		// Null unless it was renamed.
		oldPath: z.string().nullable(),
		change: z.enum(["added", "removed", "changed"]),
		added: z.number(),
		removed: z.number(),
		// A unified diff without its file header. Null when GitHub gives none.
		diff: z.string().nullable(),
		// Stays the same until a commit changes the file. Null when GitHub gives none.
		contentId: z.string().nullable(),
	}),
);

// What is new since the commit you last read.
const newChangesSchema = z.object({
	// That commit.
	from: z.string(),
	// Those of the pull request only, not the ones it took in from the branch it goes into.
	commitCount: z.number(),
	// Whether it took in such commits. Files that only they changed are left out.
	hasOthers: z.boolean(),
	// Whether GitHub may have left out some files.
	isCut: z.boolean(),
	files: changedFilesSchema,
});

// What a pull request changes, fetched only for the one on screen.
export const changesSchema = z.object({
	// The commit these are the changes of.
	head: z.string(),
	// Neither merged nor closed.
	isOpen: z.boolean(),
	// Null when you read none, or the last one. Gone when the pull request no longer has it, as after a rebase.
	news: z.union([newChangesSchema, z.literal("gone")]).nullable(),
	commitCount: z.number(),
	// Of the whole pull request: GitHub lists 3,000 files at most.
	fileCount: z.number(),
	added: z.number(),
	removed: z.number(),
	files: changedFilesSchema,
});

// Git's id of a file's content, never its path.
export const contentIdSchema = z.string().regex(/^[0-9a-f]{40,64}$/);

// The whole text of a file, fetched only when you ask for more of it.
export const fileTextSchema = z.string();

// Where to try what a pull request does, fetched only for the one on screen. One per app.
export const previewsSchema = z.array(
	z.object({
		name: z.string(),
		state: z.enum(["building", "ready", "failed"]),
		// Null unless it is ready. The shell opens any https address, so nothing else may pass here.
		url: z.url({ protocol: /^https$/ }).nullable(),
	}),
);

// What runs on the last commit of a pull request, fetched only for the one on screen.
export const checksSchema = z.object({
	// More than it lists, when GitHub gives only the first ones.
	total: z.number().int(),
	// What needs you first.
	checks: z.array(
		z.object({
			name: z.string(),
			state: z.enum(["failed", "running", "passed", "skipped"]),
			// Its log. Null when it has none that Mira may open.
			url: z.url({ protocol: /^https$/ }).nullable(),
		}),
	),
});

// What its author wrote about a pull request, in Markdown, fetched only for the one on screen. Empty when there is none.
export const descriptionSchema = z.string();

const writtenSchema = z.object({
	author: z.string(),
	isBot: z.boolean(),
	// Markdown.
	text: z.string(),
	// Its place on GitHub.
	url: z.url({ protocol: /^https$/ }),
});

// What reviewers of a pull request still ask for, fetched only for the one on screen. People come before bots.
export const reviewsSchema = z.object({
	// Those that ask for changes. The text is empty when its comments say it all.
	reviews: z.array(writtenSchema),
	// Not resolved, each by its first comment.
	threads: z.array(
		writtenSchema.extend({
			path: z.string(),
			// Null for one about the whole file.
			line: z.number().int().nullable(),
			// The code changed since, so the line is of an older commit.
			isOutdated: z.boolean(),
			replyCount: z.number().int(),
		}),
	),
	// GitHub has older ones, which Mira did not read.
	isPartial: z.boolean(),
});

// What GitHub says about a project, fetched only while its page is on screen.
export const aboutSchema = z.object({
	// Empty when it has none.
	description: z.string(),
	// The most used first, each with its share of the code, from 0 to 1.
	languages: z.array(z.object({ name: z.string(), share: z.number() })),
	// The latest on its main branch, newest first.
	commits: z.array(
		z.object({
			title: z.string(),
			at,
			// Its place on GitHub.
			url: z.url({ protocol: /^https$/ }),
		}),
	),
	// Null when it has none.
	readme: z
		.object({
			text: z.string(),
			// Its place in the repository.
			path: z.string(),
			// Such as one in plain text.
			isMarkdown: z.boolean(),
		})
		.nullable(),
});

// A project's own image, ready to draw. Null when it has none.
export const iconSchema = z
	.string()
	.regex(/^data:image\/(png|svg\+xml|x-icon);base64,[\w+/=]+$/)
	.nullable();

export type Icon = z.infer<typeof iconSchema>;
export type About = z.infer<typeof aboutSchema>;
export type Reviews = z.infer<typeof reviewsSchema>;
export type Checks = z.infer<typeof checksSchema>;
export type Previews = z.infer<typeof previewsSchema>;
export type Changes = z.infer<typeof changesSchema>;
export type NewChanges = z.infer<typeof newChangesSchema>;
export type ChangedFile = Changes["files"][number];
export type Action = z.infer<typeof actionSchema>;
export type TryDetail = z.infer<typeof tryDetailSchema>;
export type StepDetail = TryDetail["steps"][number];
export type Blueprint = z.infer<typeof blueprintSchema>;
export type Step = z.infer<typeof stepSchema>;
export type Try = z.infer<typeof trySchema>;
export type QueuedIssue = z.infer<typeof queuedIssueSchema>;
export type Backlog = z.infer<typeof backlogSchema>;
export type OutsideWork = z.infer<typeof outsideWorkSchema>;
export type PullRequestState = OutsideWork["state"];
export type Lines = z.infer<typeof linesSchema>;
export type GitHubStatus = z.infer<typeof githubStatusSchema>;
export type TryState = Try["state"];
export type Snapshot = z.infer<typeof snapshotSchema>;

// GitHub's own limit is 65,536 characters.
export const ANSWER_LIMIT = 60_000;

// What you write to the factory: an answer to its question on an issue, or the changes you want on its pull request.
export const answerSchema = z.object({
	// The same for each try to send it, so it is never posted twice.
	id: z.uuid(),
	text: z.string().trim().min(1).max(ANSWER_LIMIT),
});

export const sentSchema = z.object({
	outcome: z.enum([
		// The comment is there, and the factory can start.
		"sent",
		// Nothing was sent: the issue is closed or has no question any more, or the pull request can't take changes.
		"not_waiting",
		// GitHub did not say how it stands, so nothing was sent.
		"not_sent",
		// GitHub did not confirm the comment, which may have arrived. An issue's labels are as they were.
		"unconfirmed",
		// Only for an answer: the comment is there, but GitHub did not confirm the labels.
		"only_commented",
	]),
});

// As GitHub's API names them.
export const mergeMethods = ["merge", "squash", "rebase"] as const;

// Whether a pull request can be merged right now, fetched only for the one on screen.
export const mergeOfferSchema = z.object({
	// The branch it goes into.
	base: z.string(),
	// The one to use of those its project allows. Null when it allows none.
	method: z.enum(mergeMethods).nullable(),
	// Why it can't be merged, in words for the user. Null when it can.
	blocker: z.string().nullable(),
});

// Its whole id, never the name of a branch.
export const commitSchema = z.string().regex(/^[0-9a-f]{40,64}$/);

export const mergeSchema = z.object({
	// The commit you saw. GitHub merges nothing else.
	head: commitSchema,
	method: z.enum(mergeMethods),
});

export const mergedSchema = z.discriminatedUnion("outcome", [
	z.object({ outcome: z.literal("merged") }),
	// The reason is in words for the user.
	z.object({ outcome: z.literal("not_merged"), reason: z.string() }),
	// GitHub did not say, so it may be merged.
	z.object({ outcome: z.literal("unconfirmed") }),
]);

export const closedSchema = z.discriminatedUnion("outcome", [
	z.object({ outcome: z.literal("closed") }),
	// The reason is in words for the user.
	z.object({ outcome: z.literal("not_closed"), reason: z.string() }),
	// GitHub did not say, so it may be closed.
	z.object({ outcome: z.literal("unconfirmed") }),
]);

export const queuedSchema = z.discriminatedUnion("outcome", [
	z.object({ outcome: z.literal("queued") }),
	// The reason is in words for the user.
	z.object({ outcome: z.literal("not_queued"), reason: z.string() }),
	// GitHub did not say, so it may have the labels.
	z.object({ outcome: z.literal("unconfirmed") }),
]);

export type MergeMethod = (typeof mergeMethods)[number];
export type MergeOffer = z.infer<typeof mergeOfferSchema>;
export type Merge = z.infer<typeof mergeSchema>;
export type Merged = z.infer<typeof mergedSchema>;
export type Queued = z.infer<typeof queuedSchema>;
export type Closed = z.infer<typeof closedSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type Sent = z.infer<typeof sentSchema>;
