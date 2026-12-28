import type { Action, Step, StepDetail, Try, TryDetail } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import type { Handshake } from "@mira/contract/handshake";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { useEffect, useState } from "react";
import { fetchDetail } from "./core-api.ts";
import { CostBars } from "./cost-bars.tsx";
import { CrashGuard } from "./crash-guard.tsx";
import { clock, duration, moment, usd } from "./format.ts";
import { Markdown } from "./markdown.tsx";
import { titleOf } from "./task-button.tsx";
import { TaskCard } from "./task-card.tsx";
import { costBy, costText, describe, outcomeOf, RESULTS, stageName } from "./task-view.ts";

type Props = {
	core: Handshake | undefined;
	task: Task | undefined;
	now: number;
	onClose: () => void;
};

// ponytail: only the latest try, until a task shows them all (#62).
// Covers the screen rather than replacing it, so closing it leaves you at the same place.
export function TaskStory({ core, task, now, onClose }: Props) {
	return (
		<Dialog open={task !== undefined} onOpenChange={(open) => (open ? undefined : onClose())}>
			<DialogContent className="story" initialFocus="content">
				<DialogClose className="back">← Back</DialogClose>
				{task === undefined ? null : (
					<CrashGuard
						key={task.latest.id}
						heading={<DialogTitle>This task hit a problem</DialogTitle>}
					>
						<LoadedStory core={core} aTry={task.latest} now={now} />
					</CrashGuard>
				)}
			</DialogContent>
		</Dialog>
	);
}

type LoadedProps = { core: Handshake | undefined; aTry: Try; now: number };

function LoadedStory({ core, aTry, now }: LoadedProps) {
	const [detail, setDetail] = useState<TryDetail>();
	const [failed, setFailed] = useState(false);

	// A new snapshot brings a new `aTry` object, which is when its log may hold more.
	useEffect(() => {
		let stale = false;

		if (core === undefined) {
			return;
		}

		fetchDetail(core, aTry.id).then(
			(next) => {
				if (!stale) {
					setDetail(next);
					setFailed(false);
				}
			},
			(error: unknown) => {
				console.error(error);

				if (!stale) {
					setFailed(true);
				}
			},
		);

		return () => {
			stale = true;
		};
	}, [core, aTry]);

	return (
		<>
			{failed ? (
				<p className="notice" role="alert">
					Mira can't read this task's log right now.
				</p>
			) : null}
			<Story
				aTry={aTry}
				detail={detail}
				now={now}
				heading={<DialogTitle>{titleOf(aTry)}</DialogTitle>}
			/>
		</>
	);
}

type StoryProps = {
	aTry: Try;
	// Undefined while it loads.
	detail: TryDetail | undefined;
	now: number;
	heading: React.ReactNode;
};

export function Story({ aTry, detail, now, heading }: StoryProps) {
	return (
		<div className="columns">
			<div className="open">
				<TaskCard aTry={aTry} spent={costText([aTry])} now={now} heading={heading} />
				{aTry.endedAt === null ? null : (
					<Result aTry={aTry} endedAt={moment(aTry.endedAt, now)} reason={detail?.reason ?? null} />
				)}
			</div>
			<Facts aTry={aTry} estimate={detail?.estimate ?? null} />
			<section aria-labelledby="happened">
				<h2 id="happened">What happened</h2>
				{aTry.steps.length === 0 ? <p className="panel empty">No step has started.</p> : null}
				<ol className="panel steps">
					{aTry.steps.map((step, index) => (
						// Steps are only ever added at the end.
						<StepRow key={step.startedAt} aTry={aTry} index={index} detail={detail} now={now} />
					))}
				</ol>
			</section>
		</div>
	);
}

type ResultProps = { aTry: Try; endedAt: string; reason: string | null };

function Result({ aTry, endedAt, reason }: ResultProps) {
	const { label, tone } = RESULTS[aTry.state];

	return (
		<p>
			<strong className="result" data-tone={tone}>
				{label}
			</strong>
			, ended {endedAt}
			{reason === null ? null : `: ${reason}`}
		</p>
	);
}

type StepRowProps = { aTry: Try; index: number; detail: TryDetail | undefined; now: number };

function StepRow({ aTry, index, detail, now }: StepRowProps) {
	const step = aTry.steps[index];

	if (step === undefined) {
		return null;
	}

	const { text, tone } = outcomeOf(step, aTry);
	const more = detail?.steps[index];
	const end = Date.parse(step.endedAt ?? aTry.endedAt ?? "") || now;

	return (
		<li>
			<details>
				<summary>
					<span className="muted">{clock(step.startedAt)}</span>
					<strong>{stageName(step.stage)}</strong>
					<span className="result cut" data-tone={tone}>
						{more?.failure ? `${text}: ${more.failure}` : text}
					</span>
					<span className="muted">{duration(end - Date.parse(step.startedAt))}</span>
					<span>{step.costUsd === null ? "–" : usd(step.costUsd)}</span>
				</summary>
				<StepSetup step={step} />
				{more === undefined ? (
					<p className="muted">Reading the log…</p>
				) : (
					<StepStory step={more} ended={step.endedAt !== null} />
				)}
			</details>
		</li>
	);
}

// Nothing for a log from before the factory wrote it.
function StepSetup({ step: { model, givenSkills } }: { step: Step }) {
	const skills = givenSkills.length === 0 ? "" : `, starting with ${givenSkills.join(", ")}`;

	return model === null ? null : (
		<p className="muted">
			Ran on {model}
			{skills}
		</p>
	);
}

function StepStory({ step, ended }: { step: StepDetail; ended: boolean }) {
	const failed = step.checks.filter((check) => !check.ok);
	const passed = step.checks.filter((check) => check.ok);

	return (
		<>
			{failed.length === 0 ? null : (
				<p className="result" data-tone="bad">
					Checks failed: {failed.map((check) => check.name).join(", ")}
				</p>
			)}
			{passed.length === 0 ? null : (
				<p className="muted">Checks passed: {passed.map((check) => check.name).join(", ")}</p>
			)}
			{step.report === null ? null : <Markdown text={step.report} />}
			{step.report === null && ended ? <p className="muted">No report.</p> : null}
			<Actions actions={step.actions} />
		</>
	);
}

function Actions({ actions }: { actions: Action[] }) {
	if (actions.length === 0) {
		return <p className="muted">No action recorded.</p>;
	}

	return (
		<details>
			<summary>{actions.length === 1 ? "1 action" : `${actions.length} actions`}</summary>
			<ol className="actions">
				{actions.map((action, index) => (
					// Two actions can share a time, and none ever moves.
					<ActionRow key={index} action={action} />
				))}
			</ol>
		</details>
	);
}

function ActionRow({ action }: { action: Action }) {
	const { label, detail } = describe(action);

	return (
		<li>
			<span className="muted">{clock(action.at)}</span>
			<span>{label}</span>
			<code>{detail}</code>
		</li>
	);
}

type FactsProps = { aTry: Try; estimate: TryDetail["estimate"] };

function Facts({ aTry, estimate }: FactsProps) {
	const skills = [...new Set(aTry.steps.flatMap((step) => step.skills))];

	return (
		<div className="needs facts">
			<section aria-labelledby="cost">
				<h2 id="cost">
					Cost <span className="muted">{costText([aTry])}</span>
				</h2>
				<CostBars costs={costBy([aTry], (step) => step.stage)} nameOf={stageName} />
			</section>
			<section aria-labelledby="skills">
				<h2 id="skills">Skills the agent opened</h2>
				<p className={skills.length === 0 ? "muted" : undefined}>
					{skills.join(", ") || "None recorded."}
				</p>
			</section>
			{/* Last, so nothing above moves when the log is read. */}
			{estimate === null ? null : (
				<>
					<EstimateFact name="Points" value={estimate.points} why={estimate.pointsWhy} />
					<EstimateFact name="Risk" value={estimate.risk} why={estimate.riskWhy} />
				</>
			)}
		</div>
	);
}

type EstimateFactProps = { name: string; value: number | string | null; why: string | null };

function EstimateFact({ name, value, why }: EstimateFactProps) {
	return (
		<section aria-labelledby={name}>
			<h2 id={name}>
				{name} <span className="muted">{value ?? "not given"}</span>
			</h2>
			{why === null ? null : <p>{why}</p>}
		</section>
	);
}
