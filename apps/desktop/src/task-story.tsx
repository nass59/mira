import type { Try, TryDetail } from "@mira/contract/api";
import { isRunning, type Task } from "@mira/core/tasks";
import type { Handshake } from "@mira/contract/handshake";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { type ComponentProps, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Answer } from "./answer.tsx";
import { AskForChanges, requestKeyOf } from "./ask-for-changes.tsx";
import { Changes, REVIEW } from "./changes.tsx";
import { Checks, isOpen } from "./checks.tsx";
import { Close } from "./close.tsx";
import { fetchDetail } from "./core-api.ts";
import { CopyCommand } from "./copy-command.tsx";
import { CrashGuard } from "./crash-guard.tsx";
import { duration, projectName } from "./format.ts";
import { IssueLink, MainLink, PullRequestLink } from "./github-links.tsx";
import { NotesContext } from "./line-note.tsx";
import { Markdown } from "./markdown.tsx";
import { waitOf } from "./merge.tsx";
import { Notice } from "./notice.tsx";
import { Previews } from "./previews.tsx";
import { Reviews } from "./reviews.tsx";
import { SnoozeButton } from "./snooze.tsx";
import { askOf } from "./snoozes.ts";
import { PartOf, SplitInto } from "./split.tsx";
import { StateIcon } from "./state-icon.tsx";
import { ProjectIcon } from "./project-icon.tsx";
import { titleOf } from "./task-button.tsx";
import { CostCard, RiskCard } from "./task-cards.tsx";
import { type Details, Tries } from "./task-steps.tsx";
import {
	liveOf,
	mainActionOf,
	outcomeOf,
	resultOf,
	sinceOf,
	stageName,
	tellingStep,
} from "./task-view.ts";
import { TONES } from "./tones.ts";

type Props = {
	core: Handshake | undefined;
	task: Task | undefined;
	// Of all projects.
	tasks: Task[];
	// Its project's.
	colour: string | undefined;
	now: number;
	onOpen: (key: string) => void;
	onClose: () => void;
};

// Covers the screen rather than replacing it, so closing it leaves you at the same place.
export function TaskStory({ core, task, tasks, colour, now, onOpen, onClose }: Props) {
	const content = useRef<HTMLDivElement>(null);

	function openNext(key: string) {
		flushSync(() => onOpen(key));
		// What you pressed is gone with the task before.
		content.current?.querySelector<HTMLElement>("[data-main-link]")?.focus();
	}

	return (
		<Dialog open={task !== undefined} onOpenChange={(open) => (open ? undefined : onClose())}>
			<DialogContent
				ref={content}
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
							tasks={tasks}
							onOpen={openNext}
							colour={colour}
							now={now}
							heading={
								<DialogTitle className={TITLE} dir="auto">
									{titleOf(task)}
								</DialogTitle>
							}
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
	// Of its project at least.
	tasks: Task[];
	onOpen: (key: string) => void;
	// Its project's.
	colour: string | undefined;
	now: number;
	// Goes on to what waits next, after a snooze.
	onNext?: (() => void) | undefined;
	// Its title: a dialog needs its own kind.
	heading: ReactNode;
};

// A task and its logs. Give it the task's key: another one starts afresh.
export function TaskPage({
	core,
	task,
	tasks,
	onOpen,
	colour = "project-other",
	now,
	onNext,
	heading,
}: PageProps) {
	const [details, setDetails] = useState<Details>(new Map());
	const [failed, setFailed] = useState(false);
	const { project, latest } = task;
	const { state } = latest;
	const reviewed = isOpen(state) ? latest.pullRequest : null;
	// The clock ticks, and the changes below it may hold thousands of rows.
	const evidence = useMemo(
		() =>
			reviewed === null ? null : (
				<>
					<Checks core={core} project={project} pullRequest={reviewed} state={state} />
					<Reviews core={core} project={project} pullRequest={reviewed} />
				</>
			),
		[core, project, reviewed, state],
	);

	const { pullRequest, issue } = latest;
	// GitHub counts the lines of open ones only. A round at work would push to a closed one.
	const canClose = latest.lines !== null && !isRunning(latest);
	// The factory deletes the branch of a pull request closed without merging, so only GitHub can bring it back.
	const close = useMemo(
		() =>
			pullRequest === null ? null : (
				<Close
					core={core}
					project={project}
					pullRequest={pullRequest}
					isOpen={canClose}
					effect={`The factory counts the task as abandoned: it deletes the branch and does not start issue #${issue} again. To undo this, restore the branch on GitHub, then open the pull request again.`}
				/>
			),
		[core, project, pullRequest, issue, canClose],
	);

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
		<article className="mx-auto grid w-full max-w-[780px] grid-cols-1 gap-7">
			<PageTop
				project={task.project}
				action={mainActionOf(task)}
				snooze={
					task.latest.needsYou ? (
						<SnoozeButton of={task.key} ask={askOf(task.latest)} now={now} onNext={onNext} />
					) : null
				}
				previews={
					<Previews core={core} project={task.project} pullRequest={task.latest.pullRequest} />
				}
			>
				<Standing latest={task.latest} now={now} />
				{heading}
				<p className="flex flex-wrap gap-x-4 gap-y-0.5 text-soft">
					<span className="inline-flex items-center gap-2 pl-1.75">
						<ProjectIcon project={task.project} colour={colour} />
						{projectName(task.project)}
					</span>
					<OtherLink task={task} />
					<PartOf task={task} tasks={tasks} onOpen={onOpen} />
				</p>
			</PageTop>
			{failed ? <Notice isAlert>Mira can't read this task's log right now.</Notice> : null}
			<SplitInto task={task} tasks={tasks} now={now} onOpen={onOpen} />
			<Story
				task={task}
				details={details}
				colour={colour}
				now={now}
				answer={<Answer core={core} aTry={task.latest} />}
				changes={
					<NotesContext value={requestKeyOf(task.latest)}>
						<div className={REVIEW}>
							<Changes
								core={core}
								project={task.project}
								pullRequest={task.latest.pullRequest}
								isReady={task.latest.state === "review" && task.latest.needsYou}
								wait={waitOf(task.latest.state)}
								close={close}
								between={evidence}
							/>
							<AskForChanges core={core} aTry={task.latest} />
						</div>
					</NotesContext>
				}
			/>
		</article>
	);
}

export const TITLE =
	"min-w-0 text-2xl leading-[1.2] font-semibold tracking-[-0.02em] wrap-anywhere text-balance";

type PageTopProps = ComponentProps<typeof MainLink> & {
	children: ReactNode;
	// Beside the main link, which stays the one to press.
	snooze?: ReactNode;
	// Below it.
	previews?: ReactNode;
};

export function PageTop({ children, snooze, previews, ...link }: PageTopProps) {
	return (
		// Beside a narrow title the buttons would squeeze it, so there they go below it.
		<div className="@container">
			<header className="flex items-start justify-between gap-6 @max-[520px]:flex-col @max-[520px]:gap-4">
				<div className="grid min-w-0 gap-2">{children}</div>
				<div className="grid max-w-1/2 flex-none justify-items-end gap-2 text-end wrap-anywhere @max-[520px]:max-w-full @max-[520px]:justify-items-start @max-[520px]:text-start">
					<div className="flex flex-wrap items-center justify-end gap-2 @max-[520px]:justify-start">
						{snooze}
						<MainLink {...link} />
					</div>
					{previews}
				</div>
			</header>
		</div>
	);
}

function Standing({ latest, now }: { latest: Try; now: number }) {
	const { label, tone } = resultOf(latest);

	return (
		<p className="flex items-center gap-2.25">
			<StateIcon of={latest.state} tone={tone} isSolid={latest.needsYou} />
			<strong className={`font-semibold ${TONES[tone]}`}>{label}</strong>
			<span className="text-soft">{sinceText(latest, now)}</span>
		</p>
	);
}

function sinceText(latest: Try, now: number): string {
	const age = duration(now - sinceOf(latest));

	return latest.needsYou || isRunning(latest) ? `for ${age}` : `${age} ago`;
}

// The main link already leads to the issue or to the pull request.
function OtherLink({ task }: { task: Task }) {
	return mainActionOf(task).path.startsWith("pull/") ? (
		<IssueLink of={task} />
	) : (
		<PullRequestLink of={task.latest} />
	);
}

type StoryProps = {
	task: Task;
	details: Details;
	colour: string;
	now: number;
	// Where you answer its question.
	answer?: ReactNode;
	// What its pull request changes, and where you ask for more.
	changes?: ReactNode;
};

// What you need to decide comes first, then how it got there.
export function Story({ task, details, colour, now, answer, changes }: StoryProps) {
	const { tries, latest } = task;
	// A try that skips triage says nothing about size or risk, so the last one that did counts.
	const estimate = tries.flatMap(({ id }) => details.get(id)?.estimate ?? []).at(-1);
	const skills = [...new Set(tries.flatMap(({ steps }) => steps.flatMap((step) => step.skills)))];

	return (
		<>
			{isRunning(latest) ? (
				<Live aTry={latest} now={now} />
			) : (
				<Lead aTry={latest} detail={details.get(latest.id)} />
			)}
			{answer}
			{changes}
			<section aria-labelledby="happened">
				<h2 id="happened" className="mb-2.5 font-normal text-soft">
					What happened
				</h2>
				<Tries task={task} details={details} now={now} />
			</section>
			<div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-2.5">
				<CostCard tries={tries} colour={colour} />
				{estimate === undefined ? null : <RiskCard estimate={estimate} />}
			</div>
			<p className="text-sm text-soft">
				Skills the agent opened: {skills.join(", ") || "none recorded"}
			</p>
		</>
	);
}

function Live({ aTry, now }: { aTry: Try; now: number }) {
	const { tone, label, detail, age } = liveOf(aTry, now);
	const step = aTry.steps.at(-1);

	return (
		<section
			className={`rounded-lg px-4.5 py-3.5 ${tone === "warn" ? "bg-warn-wash" : "bg-work-wash"}`}
			aria-label="Now"
		>
			<p className="flex items-baseline gap-2.5">
				<strong className={`flex-none ${TONES[tone]}`}>{label}</strong>{" "}
				{detail === "" ? null : (
					<span className="min-w-0 truncate font-mono text-xs">{detail}</span>
				)}{" "}
				<span className="ml-auto flex-none text-xs text-soft">{age}</span>
			</p>
			{step === undefined ? null : (
				<p className="mt-1 text-sm text-soft">
					{stageName(step.stage)}
					{step.model === null ? null : ` on ${step.model}`}
				</p>
			)}
		</section>
	);
}

type LeadProps = { aTry: Try; detail: TryDetail | undefined };

// Why it stopped, and the report that explains it.
function Lead({ aTry, detail }: LeadProps) {
	const isInterrupted = aTry.state === "interrupted";

	return (
		<section className="grid grid-cols-1 gap-2 text-md leading-[1.6]" aria-label="Why it stopped">
			{isInterrupted ? (
				<>
					<h2 className={LEAD}>The factory stopped during this task</h2>
					<div className="text-base">
						<p>Start the factory again to go on:</p>
						<CopyCommand command="factory dev" />
					</div>
				</>
			) : null}
			{detail === undefined ? (
				<p className="text-soft">Reading the log…</p>
			) : (
				<>
					{isInterrupted ? null : <h2 className={LEAD}>{leadText(aTry, detail)}</h2>}
					<Report aTry={aTry} detail={detail} />
				</>
			)}
		</section>
	);
}

const LEAD = "text-lg font-semibold tracking-[-0.01em] wrap-anywhere";

function Report({ aTry, detail }: { aTry: Try; detail: TryDetail }) {
	if (aTry.steps.length === 0) {
		return null;
	}

	const report = detail.steps[tellingStep(aTry)]?.report ?? null;

	return report === null ? <p className="text-soft">No report.</p> : <Markdown text={report} />;
}

function leadText(aTry: Try, { reason, steps }: TryDetail): string {
	if (reason !== null) {
		return reason.charAt(0).toUpperCase() + reason.slice(1);
	}

	if (aTry.state === "ci_failed") {
		return `CI failed on PR #${aTry.pullRequest}`;
	}

	const index = tellingStep(aTry);
	const step = aTry.steps[index];

	if (step === undefined) {
		return "It ended before its first step";
	}

	const { text } = outcomeOf(step, aTry);
	const failure = steps[index]?.failure;

	return failure
		? `${stageName(step.stage)} failed: ${failure}`
		: `${stageName(step.stage)}: ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}
