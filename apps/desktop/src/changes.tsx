import type { ChangedFile, Changes as AllChanges } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { memo, type ReactNode, useEffect, useState } from "react";
import { fetchChanges } from "./core-api.ts";
import { type DiffLine, type Hunk, hunksOf } from "./diff-lines.ts";
import { Notice } from "./notice.tsx";

type Props = { core: Handshake | undefined; project: string; pullRequest: number | null };

// What a pull request changes. Kept between ticks of the clock, as it may hold thousands of rows.
export const Changes = memo(function Changes({ core, project, pullRequest }: Props) {
	return pullRequest === null ? null : (
		<section aria-label="Changes">
			{/* Another pull request starts afresh. */}
			<Asked
				key={`${project}#${pullRequest}`}
				core={core}
				project={project}
				pullRequest={pullRequest}
			/>
		</section>
	);
});

// Arrow keys pass many tasks on the way to one, and each would ask GitHub.
const SETTLE_MS = 250;
const REFRESH_MS = 30_000;

type AskedProps = Props & { pullRequest: number };

function Asked({ core, project, pullRequest }: AskedProps) {
	const { changes, failed } = useChanges(core, project, pullRequest);
	const url = `https://github.com/${project}/pull/${pullRequest}/files`;

	return (
		<>
			{failed ? (
				<Notice isAlert>
					{changes === undefined
						? "Mira can't get these changes from GitHub right now."
						: "GitHub does not answer, so these changes may be out of date."}
				</Notice>
			) : null}
			{changes === undefined ? (
				<p className="py-2.5 text-soft">
					Changes: {failed ? <GitHubLink url={url} /> : "asking GitHub…"}
				</p>
			) : (
				<Files changes={changes} url={url} />
			)}
		</>
	);
}

function useChanges(core: Handshake | undefined, project: string, pullRequest: number) {
	const [changes, setChanges] = useState<AllChanges>();
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let stale = false;
		let timer: ReturnType<typeof setTimeout>;

		if (core === undefined) {
			return;
		}

		// One at a time, and none while Mira is hidden.
		async function ask(to: Handshake) {
			try {
				if (!document.hidden) {
					const next = await fetchChanges(to, project, pullRequest);

					if (!stale) {
						// The same answer draws nothing again.
						setChanges((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
						setFailed(false);
					}
				}
			} catch (error) {
				console.error(error);

				if (!stale) {
					setFailed(true);
				}
			}

			if (!stale) {
				timer = setTimeout(() => void ask(to), REFRESH_MS);
			}
		}

		timer = setTimeout(() => void ask(core), SETTLE_MS);

		return () => {
			stale = true;
			clearTimeout(timer);
		};
	}, [core, project, pullRequest]);

	return { changes, failed };
}

const SUMMARY =
	"flex items-baseline gap-3 rounded-md px-2 py-1.75 before:w-2 before:flex-none before:text-soft before:content-['›'] hover:bg-hover [details[open]>&]:before:rotate-90";

// Folded, so hundreds of files don't push away what happened.
function Files({ changes, url }: { changes: AllChanges; url: string }) {
	const { fileCount, added, removed, files } = changes;

	return (
		<Fold
			summary={
				<>
					<h2 className="font-semibold">Changes</h2>
					<span className="text-soft">{fileCount === 1 ? "1 file" : `${fileCount} files`}</span>
					<Counts added={added} removed={removed} />
				</>
			}
		>
			<ul>
				{files.map((file) => (
					// The browser skips the ones out of view.
					<li
						key={file.path}
						className="[contain-intrinsic-size:auto_34px] [content-visibility:auto]"
					>
						<File file={file} url={url} />
					</li>
				))}
			</ul>
			{files.length < fileCount ? (
				<p className="px-2 py-1.75 text-soft">
					GitHub lists only {files.length} of the {fileCount} files. <GitHubLink url={url} />
				</p>
			) : null}
		</Fold>
	);
}

// Draws what it holds only once it is open.
function Fold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
	const [isOpen, setIsOpen] = useState(false);

	return (
		<details onToggle={(event) => setIsOpen(event.currentTarget.open)}>
			<summary className={SUMMARY}>{summary}</summary>
			{isOpen ? children : null}
		</details>
	);
}

const LABELS = { added: "New", removed: "Deleted", changed: null };

function File({ file, url }: { file: ChangedFile; url: string }) {
	const { path, oldPath, change, added, removed, diff } = file;
	const label = oldPath === null ? LABELS[change] : "Renamed";

	return (
		<Fold
			summary={
				<>
					<code className="min-w-0">{path}</code>
					{label === null ? null : <span className="flex-none text-xs text-soft">{label}</span>}
					<Counts added={added} removed={removed} />
				</>
			}
		>
			<div className="pb-3.5 pl-7">
				{oldPath === null ? null : (
					<p className="pb-1.5 text-soft">
						Was <code>{oldPath}</code>
					</p>
				)}
				{diff === null ? (
					<p className="text-soft">
						{whyNoDiff(file)} <GitHubLink url={url} />
					</p>
				) : (
					<Diff hunks={hunksOf(diff)} />
				)}
			</div>
		</Fold>
	);
}

// GitHub doesn't say why, but it counts the lines of a text file whose diff is too large.
function whyNoDiff({ added, removed, oldPath }: ChangedFile): string {
	if (added + removed > 0) {
		return "This file's diff is too large for GitHub to give.";
	}

	return oldPath === null
		? "No lines to show: this file is binary or empty, or only its permissions changed."
		: "No changed lines to show.";
}

function Counts({ added, removed }: { added: number; removed: number }) {
	return (
		<span className="ml-auto flex flex-none gap-2 text-xs">
			<span className="text-ok">+{added}</span>
			<span className="text-bad">−{removed}</span>
		</span>
	);
}

const GitHubLink = ({ url }: { url: string }) => (
	<a href={url} rel="noreferrer">
		See the files on GitHub
	</a>
);

const LINES: Record<DiffLine["kind"], { mark: string; name: string | null; look: string }> = {
	added: { mark: "+", name: "Added: ", look: "bg-ok-wash" },
	removed: { mark: "−", name: "Removed: ", look: "bg-bad-wash" },
	same: { mark: "", name: null, look: "" },
	note: { mark: "", name: null, look: "text-soft italic" },
};

function Diff({ hunks }: { hunks: Hunk[] }) {
	return (
		<div className="overflow-hidden rounded-sm border border-line font-mono text-xs">
			{hunks.map(({ header, lines }) => (
				<div key={header}>
					<p className="bg-panel px-2 py-1 wrap-anywhere text-soft">{header}</p>
					{lines.map((line, index) => (
						// The lines of a diff never move.
						<Line key={index} line={line} />
					))}
				</div>
			))}
		</div>
	);
}

function Line({ line: { kind, number, text } }: { line: DiffLine }) {
	const { mark, name, look } = LINES[kind];

	return (
		<div className={`grid grid-cols-[5ch_1ch_minmax(0,1fr)] gap-2 px-2 ${look}`}>
			<span className="text-end text-soft select-none">{number}</span>
			<span className="select-none" aria-hidden="true">
				{mark}
			</span>
			<span className="wrap-anywhere whitespace-pre-wrap">
				{name === null ? null : <span className="sr-only select-none">{name}</span>}
				{text}
			</span>
		</div>
	);
}
