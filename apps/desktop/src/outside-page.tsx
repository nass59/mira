import type { OutsideWork } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { useMemo } from "react";
import type { Announced } from "./alerts.ts";
import { Changes, REVIEW } from "./changes.tsx";
import { Checks } from "./checks.tsx";
import { Close } from "./close.tsx";
import { Description } from "./description.tsx";
import { duration, projectName } from "./format.ts";
import { IssueLink } from "./github-links.tsx";
import { OUTSIDE, outsideAction, outsideKey, standingOf, waitsForYou } from "./outside-view.ts";
import { waitOf } from "./merge.tsx";
import { Previews } from "./previews.tsx";
import { Reviews } from "./reviews.tsx";
import { SnoozeButton } from "./snooze.tsx";
import { outsideAskOf } from "./snoozes.ts";
import { StateIcon } from "./state-icon.tsx";
import { ProjectIcon } from "./project-icon.tsx";
import { PageTop, TITLE } from "./task-story.tsx";
import { TONES } from "./tones.ts";

type Props = {
	core: Handshake | undefined;
	work: OutsideWork;
	// Its project's.
	colour: string | undefined;
	now: number;
	// Goes on to what waits next, after a snooze.
	onNext?: (() => void) | undefined;
};

export function OutsidePage({ core, work, colour = "project-other", now, onNext }: Props) {
	const { project, pullRequest, title, issues, since, state } = work;
	const { label, tone, icon } = standingOf(work);
	// The clock ticks, and the changes below it may hold thousands of rows.
	const between = useMemo(
		() => (
			<>
				<Checks core={core} project={project} pullRequest={pullRequest} state={state} />
				<Description core={core} project={project} pullRequest={pullRequest} />
				<Reviews core={core} project={project} pullRequest={pullRequest} />
			</>
		),
		[core, project, pullRequest, state],
	);

	const close = useMemo(
		() => (
			<Close
				core={core}
				project={project}
				pullRequest={pullRequest}
				isOpen
				effect="Its branch stays, so you can open it again on GitHub."
			/>
		),
		[core, project, pullRequest],
	);

	return (
		<article className="mx-auto grid w-full max-w-[780px] grid-cols-1 gap-7">
			<PageTop
				project={project}
				action={outsideAction(work)}
				snooze={
					waitsForYou(work) ? (
						<SnoozeButton
							of={outsideKey(work)}
							ask={outsideAskOf(work)}
							now={now}
							onNext={onNext}
						/>
					) : null
				}
				previews={<Previews core={core} project={project} pullRequest={pullRequest} />}
			>
				<p className="flex items-center gap-2.25">
					<StateIcon of={icon} tone={tone} isSolid={waitsForYou(work)} />
					<strong className={`font-semibold ${TONES[tone]}`}>{label}</strong>
					<span className="text-soft">for {duration(now - Date.parse(since))}</span>
				</p>
				<h1 className={TITLE} dir="auto">
					{title}
				</h1>
				<p className="flex flex-wrap gap-x-4 gap-y-0.5 text-soft">
					<span className="inline-flex items-center gap-2 pl-1.75">
						<ProjectIcon project={project} colour={colour} />
						{projectName(project)}
					</span>
					{issues.map((issue) => (
						<IssueLink key={issue} of={{ project, issue }} />
					))}
					<span>{OUTSIDE}</span>
				</p>
			</PageTop>
			<p className="text-soft">
				You opened it without the factory, so Mira has no steps or cost for it.
			</p>
			<div className={REVIEW}>
				<Changes
					core={core}
					project={project}
					pullRequest={pullRequest}
					isReady={state === "review"}
					wait={waitOf(state)}
					close={close}
					between={between}
				/>
			</div>
		</article>
	);
}

type GoneProps = {
	of: Announced;
	colour: string | undefined;
	// Whether GitHub answered, so that it is known to have closed.
	isSure: boolean;
};

// One that a notification or ⌘K took you to, and that is no longer among your open pull requests.
export function GonePage({ of, colour = "project-other", isSure }: GoneProps) {
	const { key, project, title } = of;
	const number = key.slice(project.length + 1);

	return (
		<article className="mx-auto grid w-full max-w-[780px] grid-cols-1 gap-7">
			<PageTop
				project={project}
				action={{ label: `Open PR #${number}`, path: `pull/${number}`, isYours: false }}
			>
				<p>
					<strong className="font-semibold">
						{isSure ? "Merged or closed" : "Waiting for GitHub"}
					</strong>
				</p>
				<h1 className={TITLE} dir="auto">
					{title}
				</h1>
				<p className="flex flex-wrap gap-x-4 gap-y-0.5 text-soft">
					<span className="inline-flex items-center gap-2 pl-1.75">
						<ProjectIcon project={project} colour={colour} />
						{projectName(project)}
					</span>
					<span>{OUTSIDE}</span>
				</p>
			</PageTop>
			<p className="text-soft">
				{isSure
					? "It is no longer open, so it doesn't need you."
					: "Mira can't tell yet how it stands now."}
			</p>
		</article>
	);
}
