import type { ChangedFile, Changes as AllChanges, NewChanges } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { memo, type ReactNode, useCallback, useState } from "react";
import { fetchChanges } from "./core-api.ts";
import { type DiffLine, type Hunk, hunksOf } from "./diff-lines.ts";
import { Merge } from "./merge.tsx";
import { Notice } from "./notice.tsx";
import { mark, markOf } from "./reading-marks.ts";
import { useGitHub } from "./use-github.ts";

type Props = {
	core: Handshake | undefined;
	project: string;
	pullRequest: number | null;
	// Whether it waits for your review, so that you may merge it.
	isReady: boolean;
};

// What a pull request changes, and the button that merges what you see here. Kept between ticks of the clock, as it may hold thousands of rows.
export const Changes = memo(function Changes({ pullRequest, ...props }: Props) {
	// Another pull request starts afresh.
	return pullRequest === null ? null : (
		<Asked key={`${props.project}#${pullRequest}`} pullRequest={pullRequest} {...props} />
	);
});

type AskedProps = Props & { pullRequest: number };

function Asked({ core, project, pullRequest, isReady }: AskedProps) {
	const { changes, failed, onRead } = useChanges(core, project, pullRequest);
	const url = `https://github.com/${project}/pull/${pullRequest}/files`;

	return (
		<>
			{changes === undefined ? null : (
				<Merge
					core={core}
					project={project}
					pullRequest={pullRequest}
					head={changes.head}
					commitCount={changes.commitCount}
					isReady={isReady}
				/>
			)}
			<section aria-label="Changes">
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
					<Shown changes={changes} url={url} onRead={onRead} />
				)}
			</section>
		</>
	);
}

// What is new is counted from the commit you had read when you came, so it stays while you read it.
function useChanges(core: Handshake | undefined, project: string, pullRequest: number) {
	const key = `${project}#${pullRequest}`;
	const [since, setSince] = useState(() => markOf(key));
	const [read, setRead] = useState(since);
	const fetch = useCallback(
		(...of: [Handshake, string, number]) => fetchChanges(...of, since),
		[since],
	);
	const { answer: changes, failed } = useGitHub(fetch, core, project, pullRequest);

	// A new commit came after what you read here.
	if (changes !== undefined && read !== since && read !== changes.head) {
		setSince(read);
	}

	function onRead() {
		if (changes?.isOpen === true && read !== changes.head) {
			mark(key, changes.head);
			setRead(changes.head);
		}
	}

	return { changes, failed, onRead };
}

type ShownProps = { changes: AllChanges; url: string; onRead: () => void };

// What is new since you last looked, or everything. A commit that comes while you read moves nothing: the choice shows.
function Shown({ changes, url, onRead }: ShownProps) {
	const { news, head } = changes;
	const isCompared = news !== null && news !== "gone";
	const [view, setView] = useState<"new" | "all">(isCompared ? "new" : "all");

	return (
		<>
			{news === "gone" ? (
				<p className="pb-1.5 text-soft">
					The last commit you read is no longer in this pull request, as after a rebase. So these
					are all its changes.
				</p>
			) : null}
			{isCompared ? (
				<SegmentedControl
					aria-label="Changes to show"
					className="mb-2 flex w-max max-w-full"
					value={view}
					onValueChange={(value) => setView(value === "all" ? "all" : "new")}
				>
					<SegmentedControlIndicator />
					<SegmentedControlItem value="new">Since you last looked</SegmentedControlItem>
					<SegmentedControlItem value="all">All changes</SegmentedControlItem>
				</SegmentedControl>
			) : null}
			{isCompared && view === "new" ? (
				<Files
					view="new"
					{...sizeOf(news)}
					news={news}
					url={`${url}/${news.from}..${head}`}
					onRead={onRead}
				/>
			) : (
				<Files view="all" {...changes} news={null} url={url} onRead={onRead} />
			)}
		</>
	);
}

function sizeOf({ files }: NewChanges) {
	const sum = (key: "added" | "removed") => files.reduce((total, file) => total + file[key], 0);

	return { files, fileCount: files.length, added: sum("added"), removed: sum("removed") };
}

const newCommits = ({ commitCount }: NewChanges) =>
	commitCount === 1 ? "1 new commit, " : `${commitCount} new commits, `;

export const SUMMARY =
	"flex items-baseline gap-3 rounded-md px-2 py-1.75 before:w-2 before:flex-none before:text-soft before:content-['›'] hover:bg-hover [details[open]>&]:before:rotate-90";

type FilesProps = Pick<AllChanges, "fileCount" | "added" | "removed" | "files"> & {
	view: "new" | "all";
	// Null when these are all the changes.
	news: NewChanges | null;
	url: string;
	// Called when a file's diff opens.
	onRead: () => void;
};

// Folded, so hundreds of files don't push away what happened.
function Files({ view, news, fileCount, added, removed, files, url, onRead }: FilesProps) {
	return (
		<Fold
			summary={
				<>
					<h2 className="font-semibold">Changes</h2>
					<span className="text-soft">
						{news === null ? null : newCommits(news)}
						{fileCount === 1 ? "1 file" : `${fileCount} files`}
					</span>
					<Counts added={added} removed={removed} />
				</>
			}
		>
			{news?.hasOthers === true ? (
				<p className="px-2 py-1.75 text-soft">
					It also took in commits from another branch. Files that only they changed are left out.
				</p>
			) : null}
			{news?.isCut === true ? (
				<p className="px-2 py-1.75 text-soft">
					GitHub compares only 300 files, so some may be missing. <GitHubLink url={url} />
				</p>
			) : null}
			{/* The same file has another diff in the other view, so it starts closed there. */}
			<ul key={view}>
				{files.map((file) => (
					// The browser skips the ones out of view.
					<li
						key={file.path}
						className="[contain-intrinsic-size:auto_34px] [content-visibility:auto]"
					>
						<File file={file} url={url} onRead={onRead} />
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

type FoldProps = { summary: ReactNode; children: ReactNode; onOpen?: (() => void) | undefined };

// Draws what it holds only once it is open.
function Fold({ summary, children, onOpen }: FoldProps) {
	const [isOpen, setIsOpen] = useState(false);

	function toggle(open: boolean) {
		setIsOpen(open);

		if (open) {
			onOpen?.();
		}
	}

	return (
		<details onToggle={(event) => toggle(event.currentTarget.open)}>
			<summary className={SUMMARY}>{summary}</summary>
			{isOpen ? children : null}
		</details>
	);
}

const LABELS = { added: "New", removed: "Deleted", changed: null };

type FileProps = { file: ChangedFile; url: string; onRead: () => void };

function File({ file, url, onRead }: FileProps) {
	const { path, oldPath, change, added, removed, diff } = file;
	const label = oldPath === null ? LABELS[change] : "Renamed";

	return (
		<Fold
			onOpen={diff === null ? undefined : onRead}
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
