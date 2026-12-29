import type { Reviews as AllReviews } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { PlainSummary, SUMMARY } from "./changes.tsx";
import { fetchReviews } from "./core-api.ts";
import { isLong } from "./description.tsx";
import { isBlank, Markdown } from "./markdown.tsx";
import { useGitHub } from "./use-github.ts";

type Props = { core: Handshake | undefined; project: string; pullRequest: number };

// What reviewers of an open pull request still ask for. Another pull request starts afresh.
export const Reviews = (props: Props) => (
	<section aria-label="Reviews">
		<Asked key={`${props.project}#${props.pullRequest}`} {...props} />
	</section>
);

function Asked({ core, project, pullRequest }: Props) {
	const { answer, failed } = useGitHub(fetchReviews, core, project, pullRequest);

	if (answer === undefined) {
		return <PlainSummary title="Reviews" text={failed ? UNREADABLE : "asking GitHub…"} />;
	}

	const { reviews, threads, isPartial } = answer;
	const isEmpty = reviews.length + threads.length === 0;

	return (
		<>
			<PlainSummary title="Reviews" text={failed ? UNREADABLE : countsOf(answer)} />
			{/* They stay while GitHub is silent, as you may be reading them. */}
			{failed && !isEmpty ? <p className="pr-2 pl-7 text-soft">These may be out of date.</p> : null}
			{isEmpty ? null : (
				<ul>
					{reviews.map((review) => (
						<Item key={review.url} of={review} place="Asks for changes" />
					))}
					{threads.map((thread) => (
						<Item key={thread.url} of={thread} place={placeOf(thread)} notes={notesOf(thread)} />
					))}
				</ul>
			)}
			{isPartial ? (
				<p className="py-1.75 pr-2 pl-7 text-soft">
					Mira reads only the latest 100 reviews and comments.{" "}
					<a href={`https://github.com/${project}/pull/${pullRequest}`} rel="noreferrer">
						See them all on GitHub
					</a>
				</p>
			) : null}
		</>
	);
}

const UNREADABLE = "Mira can't read them from GitHub right now.";

type Review = AllReviews["reviews"][number];
type Thread = AllReviews["threads"][number];

// Such as "1 asks for changes, 3 unresolved comments".
function countsOf({ reviews, threads, isPartial }: AllReviews): string {
	const counts = [
		reviews.length === 0
			? []
			: `${reviews.length} ${reviews.length === 1 ? "asks" : "ask"} for changes`,
		threads.length === 0
			? []
			: `${threads.length} unresolved ${threads.length === 1 ? "comment" : "comments"}`,
	].flat();

	if (counts.length > 0) {
		return counts.join(", ");
	}

	return isPartial ? "nothing left to answer in the latest ones" : "nothing left to answer";
}

const placeOf = ({ path, line }: Thread) => (line === null ? path : `${path}:${line}`);

const notesOf = ({ isOutdated, replyCount }: Thread) =>
	[
		isOutdated ? "Outdated" : [],
		replyCount === 0 ? [] : `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`,
	].flat();

type ItemProps = { of: Review; place: string; notes?: string[] };

const Item = ({ of: { author, isBot, text, url }, place, notes = [] }: ItemProps) => (
	<li className="py-1.75 pr-2 pl-7">
		<p className="flex flex-wrap items-baseline gap-x-3">
			<a className="min-w-0 wrap-anywhere" href={url} rel="noreferrer">
				{place} <span aria-hidden="true">↗</span>
			</a>
			<span className="text-soft">{[author, ...(isBot ? ["Bot"] : []), ...notes].join(" · ")}</span>
		</p>
		<Text of={text} />
	</li>
);

function Text({ of: text }: { of: string }) {
	if (isBlank(text)) {
		return <p className="text-soft">No text</p>;
	}

	const shown = (
		<div className="pt-1 leading-[1.6]">
			<Markdown text={text} />
		</div>
	);

	return isLong(text) ? (
		<details>
			<summary className={SUMMARY}>Long text</summary>
			{shown}
		</details>
	) : (
		shown
	);
}
