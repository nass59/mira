import type { OutsideWork, QueuedIssue } from "@mira/contract/api";
import type { Icon } from "./state-icon.tsx";
import { type MainAction, RESULTS } from "./task-view.ts";
import type { Tone } from "./tones.ts";

// Never a task's key: GitHub numbers a project's issues and pull requests in one series.
export const outsideKey = ({ project, pullRequest }: OutsideWork) => `${project}#${pullRequest}`;

export const waitsForYou = ({ state }: OutsideWork) => state !== "draft" && state !== "ci";

// The newest pull request of yours that already works on an issue. The factory doesn't look for one.
export const workOn = (outside: OutsideWork[], { project, issue }: QueuedIssue) =>
	outside.find((work) => work.project === project && work.issues.includes(issue));

export const OUTSIDE = "Outside the factory";

export const standingOf = ({ state }: OutsideWork): { label: string; tone: Tone; icon: Icon } =>
	state === "draft"
		? { label: "Draft PR", tone: "work", icon: "ci" }
		: { ...RESULTS[state], icon: state };

export function ciOf({ ci }: OutsideWork): { label: string; tone: Tone } | null {
	switch (ci) {
		case "passed":
			return { label: "CI passed", tone: "ok" };
		case "failed":
			return { label: "CI failed", tone: "bad" };
		case "running":
			return { label: "CI is running", tone: "work" };
		case null:
			return null;
	}
}

export const outsideAction = (work: OutsideWork): MainAction => ({
	label: `${work.state === "review" ? "Review" : "Open"} PR #${work.pullRequest}`,
	path: `pull/${work.pullRequest}`,
	isYours: waitsForYou(work),
});
