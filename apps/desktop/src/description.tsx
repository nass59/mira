import type { Handshake } from "@mira/contract/handshake";
import { PlainSummary, SUMMARY } from "./changes.tsx";
import { fetchDescription } from "./core-api.ts";
import { isBlank, Markdown } from "./markdown.tsx";
import { useGitHub } from "./use-github.ts";

type Props = { core: Handshake | undefined; project: string; pullRequest: number };

// What its author says it changes, and why. Another pull request starts afresh.
export const Description = (props: Props) => (
	<section aria-label="Description">
		<Asked key={`${props.project}#${props.pullRequest}`} {...props} />
	</section>
);

function Asked({ core, project, pullRequest }: Props) {
	const { answer, failed } = useGitHub(fetchDescription, core, project, pullRequest);

	// It stays while GitHub is silent, as you may be reading it.
	if (answer !== undefined && !isBlank(answer)) {
		return (
			<details open={!isLong(answer)}>
				<summary className={SUMMARY}>
					<h2 className="font-semibold">Description</h2>
				</summary>
				<div className="pt-1 pr-2 pb-3.5 pl-7 leading-[1.6]">
					<Markdown text={answer} />
				</div>
			</details>
		);
	}

	if (failed) {
		return <PlainSummary title="Description" text="Mira can't read it from GitHub right now." />;
	}

	return (
		<PlainSummary title="Description" text={answer === undefined ? "asking GitHub…" : "none"} />
	);
}

// About a screen, which would push the changes out of sight.
// ponytail: a guess from the text. Measure what is drawn if it folds the wrong ones.
export const isLong = (text: string) => text.length > 2_000 || text.split("\n").length > 30;
