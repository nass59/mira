import type { Checks as AllChecks, PullRequestState, TryState } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import type { ReactNode } from "react";
import { SUMMARY } from "./changes.tsx";
import { fetchChecks } from "./core-api.ts";
import { Glyph, type Icon } from "./state-icon.tsx";
import { TONES } from "./tones.ts";
import { useGitHub } from "./use-github.ts";

type Props = {
	core: Handshake | undefined;
	project: string;
	pullRequest: number | null;
	state: TryState | PullRequestState;
};

const OPEN: ReadonlySet<Props["state"]> = new Set<PullRequestState>([
	"draft",
	"conflict",
	"ci_failed",
	"changes_requested",
	"ci",
	"review",
]);

// What runs on an open pull request, and the log of what failed. Another pull request starts afresh.
export const Checks = ({ core, project, pullRequest, state }: Props) =>
	pullRequest === null || !OPEN.has(state) ? null : (
		<section aria-label="Checks">
			<Asked
				key={`${project}#${pullRequest}`}
				core={core}
				project={project}
				pullRequest={pullRequest}
				state={state}
			/>
		</section>
	);

function Asked({ core, project, pullRequest, state }: Props & { pullRequest: number }) {
	const { answer, failed } = useGitHub(fetchChecks, core, project, pullRequest);

	// An older answer may be of an older commit.
	if (failed) {
		return <Line text="Mira can't read them from GitHub right now." />;
	}

	if (answer === undefined) {
		return (
			<>
				<Line text="asking GitHub…" />
				{/* Most often one check failed or runs, and the others are folded below it. */}
				{state === "ci_failed" || state === "ci" ? <div className="h-17" /> : null}
			</>
		);
	}

	return answer.checks.length === 0 ? (
		<Line text="none on its last commit" />
	) : (
		<Listed of={answer} url={`https://github.com/${project}/pull/${pullRequest}/checks`} />
	);
}

// As tall as the summary that replaces it.
const Line = ({ text }: { text: ReactNode }) => (
	<p className="flex gap-3 py-1.75 pr-2 pl-7">
		<span className="font-semibold">Checks</span>
		<span className="text-soft">{text}</span>
	</p>
);

type Check = AllChecks["checks"][number];

function Listed({ of: { total, checks }, url }: { of: AllChecks; url: string }) {
	const isOver = ({ state }: Check) => state === "passed" || state === "skipped";
	const over = checks.filter(isOver);
	const left = checks.filter((check) => !isOver(check));
	const result = <Result of={checks} total={total} />;

	return (
		<>
			{left.length === 0 ? null : <Line text={result} />}
			<Rows of={left} />
			{over.length === 0 ? null : (
				<details>
					<summary className={SUMMARY}>
						{left.length === 0 ? <h2 className="font-semibold">Checks</h2> : null}
						<span className="text-soft">{left.length === 0 ? result : countsOf(over)}</span>
					</summary>
					<Rows of={over} />
				</details>
			)}
			{checks.length < total ? (
				<p className="py-1.75 pr-2 pl-7 text-soft">
					Mira lists only {checks.length} of the {total} checks.{" "}
					<a href={url} rel="noreferrer">
						See them all on GitHub
					</a>
				</p>
			) : null}
		</>
	);
}

const STATES = {
	failed: { label: "Failed", tone: TONES.bad },
	running: { label: "Running", tone: TONES.work },
	passed: { label: "Passed", tone: TONES.ok },
	skipped: { label: "Skipped", tone: "text-soft" },
};

// Such as "1/2 passed, 1 failed", in the colour of the worst one. One that was skipped had nothing to pass.
function Result({ of: checks, total }: { of: Check[]; total: number }) {
	const passed = checks.filter(({ state }) => state === "passed").length;
	const others = countsOf(checks.filter(({ state }) => state !== "passed"));
	const toPass = total - checks.filter(({ state }) => state === "skipped").length;
	const look = lookOf(checks, passed === toPass);

	return (
		<>
			<span className={`inline-flex items-center gap-1.5 align-top ${look.tone}`}>
				{look.icon === null ? null : <Glyph of={look.icon} />}
				{passed}/{toPass} passed
			</span>
			{others === "" ? null : `, ${others}`}
		</>
	);
}

function lookOf(checks: Check[], isAll: boolean): { icon: Icon | null; tone: string } {
	if (checks.some(({ state }) => state === "failed")) {
		return { icon: "ci_failed", tone: TONES.bad };
	}

	if (checks.some(({ state }) => state === "running")) {
		return { icon: "ci", tone: TONES.work };
	}

	// Not green when Mira lists only some of them, as it can't tell about the others.
	return isAll ? { icon: "done", tone: TONES.ok } : { icon: null, tone: "text-soft" };
}

// Such as "1 failed, 5 passed".
function countsOf(checks: Check[]): string {
	return (["failed", "running", "passed", "skipped"] as const)
		.map((state) => ({ state, count: checks.filter((check) => check.state === state).length }))
		.filter(({ count }) => count > 0)
		.map(({ state, count }) => `${count} ${state}`)
		.join(", ");
}

const Rows = ({ of }: { of: Check[] }) =>
	of.length === 0 ? null : (
		<ul>
			{of.map(({ name, state, url }, index) => (
				// Two may have the same name, one for a push and one for the pull request.
				<li key={`${name} ${index}`} className="flex items-baseline gap-3 py-1.75 pr-2 pl-7">
					<span className={`w-16 flex-none ${STATES[state].tone}`}>{STATES[state].label}</span>
					<span className="min-w-0 wrap-anywhere">
						{url === null ? (
							name
						) : (
							<a href={url} rel="noreferrer">
								{name} <span aria-hidden="true">↗</span>
							</a>
						)}
					</span>
				</li>
			))}
		</ul>
	);
