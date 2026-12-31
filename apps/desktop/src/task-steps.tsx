import type { Action, Step, StepDetail, Try, TryDetail } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import { clock, duration, moment, usd } from "./format.ts";
import { Markdown } from "./markdown.tsx";
import { Glyph } from "./state-icon.tsx";
import {
	costText,
	describe,
	isChangeRound,
	type Outcome,
	outcomeOf,
	resultOf,
	stageName,
	timeOf,
	toComeOf,
} from "./task-view.ts";
import { TONES } from "./tones.ts";

// By try. One is missing while it loads.
export type Details = ReadonlyMap<string, TryDetail>;

type TriesProps = { task: Task; details: Details; now: number };

export function Tries({ task: { tries, latest }, details, now }: TriesProps) {
	if (tries.length === 1) {
		return <Steps aTry={latest} detail={details.get(latest.id)} now={now} isLatest />;
	}

	return (
		<ol>
			{tries.map((aTry, index) => {
				const { label, tone } = resultOf(aTry);

				return (
					<li key={aTry.id} className="border-line not-first:border-t">
						{/* The browser keeps what you fold or unfold, until a new try starts. */}
						<details open={aTry === latest}>
							<summary className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md px-2 py-2.5 before:w-2 before:text-soft before:content-['›'] hover:bg-hover [details[open]>&]:before:rotate-90">
								<strong className="font-semibold">Try {index + 1}</strong>
								<span className={TONES[tone]}>{label}</span>
								{isChangeRound(aTry, tries.slice(0, index)) ? (
									<span className="text-soft">Change round on PR #{aTry.pullRequest}</span>
								) : null}
								<span className="ml-auto flex gap-3.5 text-xs text-soft">
									<span>{costText([aTry])}</span>
									<span>{moment(aTry.startedAt, now)}</span>
								</span>
							</summary>
							<div className="pb-3">
								<Steps
									aTry={aTry}
									detail={details.get(aTry.id)}
									now={now}
									isLatest={aTry === latest}
								/>
							</div>
						</details>
					</li>
				);
			})}
		</ol>
	);
}

type TryProps = { aTry: Try; detail: TryDetail | undefined; now: number };

function Steps({ aTry, detail, now, isLatest }: TryProps & { isLatest: boolean }) {
	return (
		<>
			<Track aTry={aTry} now={now} />
			{/* The latest one's reason is at the top of the task. */}
			<When aTry={aTry} now={now} reason={isLatest ? null : (detail?.reason ?? null)} />
			{aTry.steps.length === 0 ? (
				<p className="px-2 py-1.75 text-soft">No step has started.</p>
			) : (
				<ol>
					{aTry.steps.map((step, index) => (
						// Steps are only ever added at the end.
						<StepRow
							key={step.startedAt}
							aTry={aTry}
							step={step}
							more={detail?.steps[index]}
							now={now}
						/>
					))}
					{toComeOf(aTry).map((stage) => (
						<li key={stage} className={`${ROW} text-soft`}>
							<Glyph of="queued" />
							<span>{stageName(stage)}</span>
							<span>Not started</span>
						</li>
					))}
				</ol>
			)}
		</>
	);
}

function When({ aTry, now, reason }: { aTry: Try; now: number; reason: string | null }) {
	return (
		<p className="px-2 pb-1 text-sm text-soft">
			Started {moment(aTry.startedAt, now)}
			{aTry.endedAt === null ? null : `, ended ${moment(aTry.endedAt, now)}`}
			{reason === null ? null : `: ${reason}`}
		</p>
	);
}

const FILLS: Record<Outcome["tone"], string> = {
	work: "bg-work",
	warn: "bg-you",
	ok: "bg-ok-fill",
	bad: "bg-bad",
	back: "bg-back",
};

// Nobody knows how long a step to come will take, so each gets the width of a short one.
const TO_COME_MS = 2 * 60_000;

// Where the time went. The rows below say the same in words.
function Track({ aTry, now }: { aTry: Try; now: number }) {
	const toCome = toComeOf(aTry);

	return aTry.steps.length === 0 ? null : (
		<div className="mt-0.5 mb-2.5 flex h-3 gap-0.75" aria-hidden="true">
			{aTry.steps.map((step) => {
				const time = timeOf(step, aTry, now);

				return (
					<span
						key={step.startedAt}
						className={`min-w-2 basis-0 rounded-[4px] ${FILLS[outcomeOf(step, aTry).tone]}`}
						title={`${stageName(step.stage)}, ${duration(time)}`}
						// The width is data, not state.
						style={{ flexGrow: Math.max(1, time) }}
					/>
				);
			})}
			{toCome.map((stage) => (
				<span
					key={stage}
					className="min-w-2 basis-0 rounded-[4px] bg-hatch inset-ring inset-ring-line"
					title={`${stageName(stage)}, not started`}
					style={{ flexGrow: TO_COME_MS }}
				/>
			))}
		</div>
	);
}

const ROW =
	"grid grid-cols-[16px_92px_minmax(0,1fr)_max-content_max-content] items-center gap-3 rounded-md px-2 py-1.75";

type StepRowProps = { aTry: Try; step: Step; more: StepDetail | undefined; now: number };

function StepRow({ aTry, step, more, now }: StepRowProps) {
	const { text, tone, icon } = outcomeOf(step, aTry);

	return (
		<li>
			<details>
				<summary className={`${ROW} hover:bg-hover`}>
					<span className={TONES[tone]}>
						<Glyph of={icon} />
					</span>
					<strong className="truncate font-[550]">{stageName(step.stage)}</strong>
					<span className={`min-w-0 truncate ${tone === "ok" ? "text-soft" : TONES[tone]}`}>
						{more?.failure ? `${text}: ${more.failure}` : text}
					</span>
					<span className="text-xs text-soft">{duration(timeOf(step, aTry, now))}</span>
					<span className="min-w-9.5 text-end text-xs text-soft">
						{step.costUsd === null ? "–" : usd(step.costUsd)}
					</span>
				</summary>
				<div className="grid grid-cols-1 gap-2 pt-0.5 pr-2 pb-3.5 pl-9 leading-[1.6]">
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

// A log from before the factory wrote them has no model or skills.
function StepSetup({ step: { startedAt, model, givenSkills } }: { step: Step }) {
	const skills = givenSkills.length === 0 ? "" : `, starting with ${givenSkills.join(", ")}`;

	return (
		<p className="text-soft">
			Started {clock(startedAt)}
			{model === null ? null : `, ran on ${model}${skills}`}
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
