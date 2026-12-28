import type { OutsideWork } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { Changes } from "./changes.tsx";
import { duration, projectName } from "./format.ts";
import { IssueLink } from "./github-links.tsx";
import { ciOf, OUTSIDE, outsideAction, standingOf, waitsForYou } from "./outside-view.ts";
import { StateIcon } from "./state-icon.tsx";
import { Swatch } from "./swatch.tsx";
import { PageTop, TITLE } from "./task-story.tsx";
import { TONES } from "./tones.ts";

type Props = {
	core: Handshake | undefined;
	work: OutsideWork;
	// Its project's.
	colour: string | undefined;
	now: number;
};

export function OutsidePage({ core, work, colour = "project-other", now }: Props) {
	const { project, title, issues, since } = work;
	const { label, tone, icon } = standingOf(work);
	const ci = ciOf(work);

	return (
		<article className="mx-auto grid w-full max-w-[780px] grid-cols-1 gap-7">
			<PageTop project={project} action={outsideAction(work)}>
				<p className="flex items-center gap-2.25">
					<StateIcon of={icon} tone={tone} isSolid={waitsForYou(work)} />
					<strong className={`font-semibold ${TONES[tone]}`}>{label}</strong>
					<span className="text-soft">for {duration(now - Date.parse(since))}</span>
				</p>
				<h1 className={TITLE}>{title}</h1>
				<p className="flex flex-wrap gap-x-4 gap-y-0.5 text-soft">
					<span className="inline-flex items-center gap-1.5">
						<Swatch colour={colour} />
						{projectName(project)}
					</span>
					{issues.map((issue) => (
						<IssueLink key={issue} of={{ project, issue }} />
					))}
					<span>{OUTSIDE}</span>
				</p>
			</PageTop>
			<div className="grid gap-2">
				<p className={`font-semibold ${ci === null ? "" : TONES[ci.tone]}`}>
					{ci?.label ?? "No CI on this pull request"}
				</p>
				<p className="text-soft">
					You opened it without the factory, so Mira has no steps or cost for it.
				</p>
			</div>
			<Changes core={core} project={project} pullRequest={work.pullRequest} />
		</article>
	);
}
