import type { Previews as AllPreviews } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { fetchPreviews } from "./core-api.ts";
import { useGitHub } from "./use-github.ts";

type Props = { core: Handshake | undefined; project: string; pullRequest: number | null };

// Where to try what a pull request does. Another pull request starts afresh.
export const Previews = ({ core, project, pullRequest }: Props) =>
	pullRequest === null ? null : (
		<Asked
			key={`${project}#${pullRequest}`}
			core={core}
			project={project}
			pullRequest={pullRequest}
		/>
	);

function Asked({ core, project, pullRequest }: Props & { pullRequest: number }) {
	const { answer: previews = [], failed } = useGitHub(fetchPreviews, core, project, pullRequest);

	if (previews.length === 0) {
		return null;
	}

	// There may be a newer commit by now, and these would be of an older one.
	if (failed) {
		return <p className="text-sm text-soft">Can't check the preview</p>;
	}

	return (
		<ul className="grid justify-items-end gap-1.5" aria-label="Previews">
			{previews.map((preview) => (
				<li key={preview.name}>
					<Preview of={preview} isOnly={previews.length === 1} />
				</li>
			))}
		</ul>
	);
}

const LABELS = { ready: "Open preview", building: "Building preview", failed: "Preview failed" };

function Preview({
	of: { name, state, url },
	isOnly,
}: {
	of: AllPreviews[number];
	isOnly: boolean;
}) {
	const label = isOnly ? LABELS[state] : `${LABELS[state]}: ${name}`;

	return url === null ? (
		<span className={`text-sm ${state === "failed" ? "text-bad" : "text-soft"}`}>{label}</span>
	) : (
		<a
			className="block rounded-full px-3.5 py-1.25 text-sm text-ink no-underline inset-ring inset-ring-line hover:bg-hover"
			href={url}
			rel="noreferrer"
		>
			{label} <span aria-hidden="true">↗</span>
		</a>
	);
}
