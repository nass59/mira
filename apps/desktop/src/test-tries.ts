import type { Blueprint, GitHubStatus, OutsideWork, Step, Try } from "@mira/contract/api";

// Minutes after the try's start.
export const at = (minute: number) => new Date(Date.UTC(2026, 0, 15, 10, minute)).toISOString();

// GitHub's last answer came at that minute.
export const githubAt = (minute: number, more: Partial<GitHubStatus> = {}): GitHubStatus => ({
	answeredAt: at(minute),
	silentSince: at(minute),
	unanswered: [],
	problem: null,
	...more,
});

export const step = (stage: string, from: number, more: Partial<Step> = {}): Step => ({
	stage,
	startedAt: at(from),
	endedAt: null,
	costUsd: null,
	next: null,
	lastAction: null,
	model: null,
	skills: [],
	givenSkills: [],
	...more,
});

export const passed = (stage: string, from: number, to: number, costUsd: number, next: string) =>
	step(stage, from, { endedAt: at(to), costUsd, next });

// The factory's usual stages.
const usual: Blueprint = {
	isGuess: false,
	start: "triage",
	stages: [
		{ name: "triage", to: ["implement", "architect", "end"] },
		{ name: "architect", to: ["implement", "end"] },
		{ name: "implement", to: ["review"] },
		{ name: "review", to: ["implement", "pr"] },
		{ name: "pr", to: ["end"] },
	],
};

// Work goes from implement to qa, which can send it back, and review can too. Only some goes through docs.
export const withQa: Blueprint = {
	isGuess: false,
	start: "plan",
	stages: [
		{ name: "plan", to: ["docs", "implement", "end"] },
		{ name: "docs", to: ["review"] },
		{ name: "implement", to: ["qa"] },
		{ name: "qa", to: ["implement", "review"] },
		{ name: "review", to: ["qa", "fix", "pr"] },
		{ name: "pr", to: ["end"] },
		{ name: "fix", to: ["review"] },
	],
};

export const aTry = (more: Partial<Try> = {}): Try => ({
	id: "try-a",
	project: "acme/shop",
	issue: "7",
	title: null,
	state: "working",
	startedAt: at(0),
	endedAt: null,
	pausedUntil: null,
	readyAt: null,
	ciFailedAt: null,
	decidedAt: null,
	pullRequest: null,
	lines: null,
	splitInto: [],
	needsYou: false,
	dailyLimits: null,
	blueprint: usual,
	steps: [],
	...more,
});

export const outsideWork = (more: Partial<OutsideWork> = {}): OutsideWork => ({
	project: "acme/shop",
	pullRequest: 44,
	title: "Add shortcuts",
	issues: ["41"],
	ci: "passed",
	state: "review",
	lines: { added: 113, removed: 150 },
	since: at(10),
	...more,
});

export const projectsOf = (tries: Try[]) => [...new Set(tries.map(({ project }) => project))];
