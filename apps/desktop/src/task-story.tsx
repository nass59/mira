import type { Action, Step, StepDetail, Try, TryDetail } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import type { Handshake } from "@mira/contract/handshake";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { fetchDetail } from "./core-api.ts";
import { CopyCommand } from "./copy-command.tsx";
import { CostBars } from "./cost-bars.tsx";
import { CrashGuard } from "./crash-guard.tsx";
import { clock, duration, moment, usd } from "./format.ts";
import { MainLink } from "./github-links.tsx";
import { Markdown } from "./markdown.tsx";
import { Notice } from "./notice.tsx";
import { titleOf } from "./task-button.tsx";
import { TaskCard } from "./task-card.tsx";
import {
	costBy,
	costText,
	describe,
	isChangeRound,
	outcomeOf,
	RESULTS,
	stageName,
} from "./task-view.ts";
import { TONES } from "./tones.ts";

const CHEVRON =
	"before:w-2 before:text-soft before:content-['›'] [details[open]>&]:before:rotate-90";

type Props = {
	core: Handshake | undefined;
	task: Task | undefined;
	now: number;
	onClose: () => void;
};

// Covers the screen rather than replacing it, so closing it leaves you at the same place.
export function TaskStory({ core, task, now, onClose }: Props) {
	return (
		<Dialog open={task !== undefined} onOpenChange={(open) => (open ? undefined : onClose())}>
			<DialogContent
				className="inset-y-2 right-2 left-57 m-0 h-auto max-h-none w-auto max-w-none rounded-2xl bg-page px-7 pt-5 pb-8 shadow-none backdrop:bg-transparent"
				initialFocus="content"
			>
				<DialogClose className="mb-3 w-max border-0 bg-transparent px-0 py-1 font-normal text-work">
					← Back
				</DialogClose>
				{task === undefined ? null : (
					<CrashGuard key={task.key} heading={<DialogTitle>This task hit a problem</DialogTitle>}>
						<TaskPage
							core={core}
							task={task}
							now={now}
							heading={<DialogTitle className={TITLE}>{titleOf(task)}</DialogTitle>}
						/>
					</CrashGuard>
				)}
			</DialogContent>
		</Dialog>
	);
}

type PageProps = {
	core: Handshake | undefined;
	task: Task;
	now: number;
	// Its title: a dialog needs its own kind.
	heading: ReactNode;
};

// A task and its logs. Give it the task's key: another one starts afresh.
export function TaskPage({ core, task, now, heading }: PageProps) {
	const [details, setDetails] = useState<Details>(new Map());
	const [failed, setFailed] = useState(false);

	// A new snapshot brings a new `task` object, which is when its logs may hold more.
	// ponytail: reads every try again each time. Keep the ended ones once a task has dozens.
	useEffect(() => {
		let stale = false;

		if (core === undefined) {
			return;
		}

		Promise.all(task.tries.map(async ({ id }) => [id, await fetchDetail(core, id)] as const)).then(
			(next) => {
				if (!stale) {
					setDetails(new Map(next));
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
	}, [core, task]);

	return (
		<>
			<PageTop heading={heading} of={task} />
			{task.latest.state === "interrupted" ? <StartAgain /> : null}
			{failed ? <Notice isAlert>Mira can't read this task's log right now.</Notice> : null}
			<Story task={task} details={details} now={now} />
		</>
	);
}

export const TITLE =
	"min-w-0 text-2xl leading-[1.2] font-semibold tracking-[-0.02em] wrap-anywhere text-balance";

type PageTopProps = { heading: ReactNode; of: ComponentProps<typeof MainLink>["of"] };

export function PageTop({ heading, of }: PageTopProps) {
	return (
		<header className="mb-1.5 flex items-start justify-between gap-6 in-[[role=dialog]]:mb-3.5 in-[[role=dialog]]:max-w-[1180px]">
			{heading}
			<MainLink of={of} />
		</header>
	);
}

function StartAgain() {
	return (
		<div>
			<p>Start the factory again to go on:</p>
			<CopyCommand command="factory dev" />
		</div>
	);
}

// By try. One is missing while it loads.
type Details = ReadonlyMap<string, TryDetail>;

type StoryProps = { task: Task; details: Details; now: number };

export function Story({ task, details, now }: StoryProps) {
	const { tries, latest } = task;
	// A try that skips triage says nothing about size or risk, so the last one that did counts.
	const estimate = tries.flatMap(({ id }) => details.get(id)?.estimate ?? []).at(-1);

	return (
		<div className="grid grid-cols-1 gap-x-7 split:grid-cols-[minmax(0,1fr)_288px] split:grid-rows-[max-content_1fr] in-[[role=dialog]]:max-w-[1180px]">
			<div className="grid content-start gap-3.5">
				<TaskCard task={task} now={now} />
				<Result aTry={latest} detail={details.get(latest.id)} now={now} />
			</div>
			<Facts tries={tries} estimate={estimate ?? null} />
			<section aria-labelledby="happened">
				<h2 id="happened" className="mt-3.5 mb-2.5">
					What happened
				</h2>
				{tries.length === 1 ? (
					<Steps aTry={latest} detail={details.get(latest.id)} now={now} />
				) : (
					<Tries task={task} details={details} now={now} />
				)}
			</section>
		</div>
	);
}

function Tries({ task: { tries, latest }, details, now }: StoryProps) {
	return (
		<ol>
			{tries.map((aTry, index) => {
				const { label, tone } = RESULTS[aTry.state];
				const detail = details.get(aTry.id);

				return (
					<li key={aTry.id} className="not-first:mt-2">
						{/* The browser keeps what you fold or unfold, until a new try starts. */}
						<details open={aTry === latest}>
							<summary
								className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-1.5 ${CHEVRON}`}
							>
								<strong>Try {index + 1}</strong>
								<span className="text-soft">{moment(aTry.startedAt, now)}</span>
								<span className={`text-sm font-semibold ${TONES[tone]}`}>{label}</span>
								{isChangeRound(aTry, tries.slice(0, index)) ? (
									<span className="text-soft">Change round on PR #{aTry.pullRequest}</span>
								) : null}
								<span className="ml-auto">{costText([aTry])}</span>
							</summary>
							{/* The latest one's is under the card. */}
							{aTry === latest ? null : (
								<div className="mr-4 mb-2 ml-9">
									<Result aTry={aTry} detail={detail} now={now} />
								</div>
							)}
							<Steps aTry={aTry} detail={detail} now={now} />
						</details>
					</li>
				);
			})}
		</ol>
	);
}

type TryProps = { aTry: Try; detail: TryDetail | undefined; now: number };

function Steps({ aTry, detail, now }: TryProps) {
	return aTry.steps.length === 0 ? (
		<p className="rounded-lg border border-line bg-panel px-5 py-7 text-center text-soft">
			No step has started.
		</p>
	) : (
		<ol className="rounded-lg border border-line bg-panel">
			{aTry.steps.map((step, index) => (
				// Steps are only ever added at the end.
				<StepRow key={step.startedAt} aTry={aTry} index={index} detail={detail} now={now} />
			))}
		</ol>
	);
}

function Result({ aTry, detail, now }: TryProps) {
	if (aTry.endedAt === null) {
		return null;
	}

	const { label, tone } = RESULTS[aTry.state];

	return (
		<p>
			<strong className={`text-sm font-semibold ${TONES[tone]}`}>{label}</strong>, ended{" "}
			{moment(aTry.endedAt, now)}
			{detail?.reason ? `: ${detail.reason}` : null}
		</p>
	);
}

function StepRow({ aTry, index, detail, now }: TryProps & { index: number }) {
	const step = aTry.steps[index];

	if (step === undefined) {
		return null;
	}

	const { text, tone } = outcomeOf(step, aTry);
	const more = detail?.steps[index];
	const end = Date.parse(step.endedAt ?? aTry.endedAt ?? "") || now;

	return (
		<li className="border-line not-first:border-t">
			<details>
				<summary
					className={`grid grid-cols-[8px_44px_100px_minmax(0,1fr)_max-content_52px] items-baseline gap-3 px-4 py-2.5 ${CHEVRON}`}
				>
					<span className="text-soft">{clock(step.startedAt)}</span>
					<strong>{stageName(step.stage)}</strong>
					<span className={`min-w-0 truncate text-sm font-semibold ${TONES[tone]}`}>
						{more?.failure ? `${text}: ${more.failure}` : text}
					</span>
					<span className="text-soft">{duration(end - Date.parse(step.startedAt))}</span>
					<span className="text-end">{step.costUsd === null ? "–" : usd(step.costUsd)}</span>
				</summary>
				<div className="mr-4 ml-9 *:mb-3">
					<StepSetup step={step} />
					{more === undefined ? (
						<p className="text-soft">Reading the log…</p>
					) : (
						<StepStory step={more} ended={step.endedAt !== null} />
					)}
				</div>
			</details>
		</li>
	);
}

// Nothing for a log from before the factory wrote it.
function StepSetup({ step: { model, givenSkills } }: { step: Step }) {
	const skills = givenSkills.length === 0 ? "" : `, starting with ${givenSkills.join(", ")}`;

	return model === null ? null : (
		<p className="text-soft">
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
				<p className="text-sm font-semibold text-bad">
					Checks failed: {failed.map((check) => check.name).join(", ")}
				</p>
			)}
			{passed.length === 0 ? null : (
				<p className="text-soft">Checks passed: {passed.map((check) => check.name).join(", ")}</p>
			)}
			{step.report === null ? null : <Markdown text={step.report} />}
			{step.report === null && ended ? <p className="text-soft">No report.</p> : null}
			<Actions actions={step.actions} />
		</>
	);
}

function Actions({ actions }: { actions: Action[] }) {
	if (actions.length === 0) {
		return <p className="text-soft">No action recorded.</p>;
	}

	return (
		<details>
			<summary>{actions.length === 1 ? "1 action" : `${actions.length} actions`}</summary>
			<ol className="mt-2 max-h-80 overflow-y-auto">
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
		<li className="grid grid-cols-[44px_120px_minmax(0,1fr)] gap-3 py-0.75 text-sm">
			<span className="text-soft">{clock(action.at)}</span>
			<span>{label}</span>
			<code className="justify-self-start">{detail}</code>
		</li>
	);
}

type FactsProps = { tries: Try[]; estimate: TryDetail["estimate"] };

function Facts({ tries, estimate }: FactsProps) {
	const skills = [...new Set(tries.flatMap(({ steps }) => steps.flatMap((step) => step.skills)))];

	return (
		<div className="order-1 split:order-none split:col-start-2 split:row-span-2 split:row-start-1 split:[&>:first-child>h2]:mt-0">
			<section aria-labelledby="cost">
				<h2 id="cost" className="mt-3.5 mb-2.5">
					Cost <span className="text-soft">{costText(tries)}</span>
				</h2>
				<CostBars costs={costBy(tries, (step) => step.stage)} nameOf={stageName} />
			</section>
			<section aria-labelledby="skills">
				<h2 id="skills" className="mt-3.5 mb-2.5">
					Skills the agent opened
				</h2>
				<p className={skills.length === 0 ? "text-soft" : undefined}>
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
			<h2 id={name} className="mt-3.5 mb-2.5">
				{name} <span className="text-soft">{value ?? "not given"}</span>
			</h2>
			{why === null ? null : <p>{why}</p>}
		</section>
	);
}
