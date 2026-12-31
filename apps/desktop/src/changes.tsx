import type { ChangedFile, Changes as AllChanges, NewChanges } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { memo, type ReactNode, useCallback, useState } from "react";
import { fetchChanges, fetchFile } from "./core-api.ts";
import { Diff } from "./diff.tsx";
import { count } from "./format.ts";
import { CantMerge, Merge, NO_CHECK } from "./merge.tsx";
import { Notice } from "./notice.tsx";
import { isReviewed, mark, markOf, review, reviewedFiles } from "./reading-marks.ts";
import { useGitHub } from "./use-github.ts";

type Props = {
	core: Handshake | undefined;
	project: string;
	pullRequest: number | null;
	// Whether it waits for your review, so that you may merge it.
	isReady: boolean;
	// Why you can't merge it yet. Null when it is ready, or not open.
	wait: string | null;
	// Goes beside the button that merges. As below, the same element each time.
	close?: ReactNode;
	// Goes between the buttons and the changes, with what else you check before you press one. Give it the same element each time, or all is drawn again.
	between?: ReactNode;
};

// What a pull request changes, and the button that merges what you see here. Kept between ticks of the clock, as it may hold thousands of rows.
export const Changes = memo(function Changes({ pullRequest, ...props }: Props) {
	// Another pull request starts afresh.
	return pullRequest === null ? null : (
		<Asked key={`${props.project}#${pullRequest}`} pullRequest={pullRequest} {...props} />
	);
});

type AskedProps = Props & { pullRequest: number };

function Asked({ core, project, pullRequest, isReady, wait, close, between }: AskedProps) {
	const { changes, failed, hasMark, onRead } = useChanges(core, project, pullRequest);
	const url = `https://github.com/${project}/pull/${pullRequest}/files`;

	async function readFile(contentId: string) {
		if (core === undefined) {
			throw new Error("The core is not running");
		}

		return fetchFile(core, project, contentId);
	}

	return (
		<>
			<div className="mb-2 flex flex-wrap items-start gap-2.5 empty:hidden">
				{changes === undefined ? null : (
					<Merge
						core={core}
						project={project}
						pullRequest={pullRequest}
						head={changes.head}
						commitCount={changes.commitCount}
						isReady={isReady}
						wait={wait}
					/>
				)}
				{changes === undefined && (isReady || wait !== null) ? (
					<CantMerge why={wait ?? (failed ? NO_CHECK : null)} />
				) : null}
				{close}
			</div>
			{between}
			<section aria-label="Changes">
				{failed ? (
					<Notice isAlert>
						{changes === undefined
							? "Mira can't get these changes from GitHub right now."
							: "GitHub does not answer, so these changes may be out of date."}
					</Notice>
				) : null}
				<Shown
					of={`${project}#${pullRequest}`}
					changes={changes}
					failed={failed}
					hasMark={hasMark}
					url={url}
					onRead={onRead}
					readFile={readFile}
				/>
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

	return { changes, failed, hasMark: since !== null, onRead };
}

type View = "new" | "all";

// Gives the whole text of a file by the id of its content.
type ReadFile = (contentId: string) => Promise<string>;

type ShownProps = {
	// The pull request, as "owner/repo#12".
	of: string;
	// Undefined until GitHub answers.
	changes: AllChanges | undefined;
	failed: boolean;
	// Whether you read a commit of it before, so there may be something new.
	hasMark: boolean;
	url: string;
	onRead: () => void;
	readFile: ReadFile;
};

// What is new since you last looked, or everything. A commit that comes while you read keeps the view you are in.
function Shown({ of, changes, failed, hasMark, url, onRead, readFile }: ShownProps) {
	const [view, setView] = useState<View>();
	const answer = changes?.news ?? null;
	const news = answer === "gone" ? null : answer;

	// Only the first answer chooses.
	if (changes !== undefined && view === undefined) {
		setView(news === null ? "all" : "new");
	}

	return (
		<>
			{answer === "gone" ? (
				<p className="mb-2 flex min-h-7.5 items-center text-soft">
					The commit you last read is gone, as after a rebase. These are all the changes.
				</p>
			) : null}
			{answer !== "gone" && (hasMark || news !== null) ? (
				<Choice
					view={news === null ? "all" : (view ?? "all")}
					hasNews={news !== null}
					onView={setView}
				/>
			) : null}
			{changes === undefined ? (
				<PlainSummary title="Changes" text={failed ? <GitHubLink url={url} /> : "asking GitHub…"} />
			) : (
				<Files
					of={of}
					isOpen={changes.isOpen}
					{...(news !== null && view === "new"
						? {
								view,
								...sizeOf(news),
								news,
								url: `${url}/${news.from}..${changes.head}`,
							}
						: { view: "all", ...changes, news: null, url })}
					onRead={onRead}
					readFile={readFile}
				/>
			)}
		</>
	);
}

type ChoiceProps = { view: View; hasNews: boolean; onView: (view: View) => void };

// Shows before GitHub answers, and when nothing is new, so nothing below it moves.
function Choice({ view, hasNews, onView }: ChoiceProps) {
	return (
		<SegmentedControl
			aria-label="Changes to show"
			className="mb-2 flex w-max max-w-full"
			value={view}
			onValueChange={(value) => onView(value === "all" ? "all" : "new")}
		>
			<SegmentedControlIndicator />
			<SegmentedControlItem value="new" disabled={!hasNews}>
				Since you last looked
			</SegmentedControlItem>
			<SegmentedControlItem value="all">All changes</SegmentedControlItem>
		</SegmentedControl>
	);
}

function sizeOf({ files }: NewChanges) {
	const sum = (key: "added" | "removed") => files.reduce((total, file) => total + file[key], 0);

	return { files, fileCount: files.length, added: sum("added"), removed: sum("removed") };
}

const newCommits = ({ commitCount }: NewChanges) =>
	commitCount === 1 ? "1 new commit, " : `${commitCount} new commits, `;

// One pull request: the buttons that decide, then a row for each thing to look at first. Closer than two sections.
export const REVIEW = "grid grid-cols-1 gap-1.5 empty:hidden";

export const SUMMARY =
	"flex items-baseline gap-3 rounded-md px-2 py-1.75 before:w-2 before:flex-none before:text-soft before:content-['›'] hover:bg-hover [details[open]>&]:before:rotate-90";

// Where there is nothing to unfold. As tall as the summary that may replace it.
export const PlainSummary = ({ title, text }: { title: string; text: ReactNode }) => (
	<p className="flex gap-3 py-1.75 pr-2 pl-7">
		<span className="font-semibold">{title}</span>
		<span className="text-soft">{text}</span>
	</p>
);

type FilesProps = Pick<AllChanges, "isOpen" | "fileCount" | "added" | "removed" | "files"> & {
	of: string;
	view: "new" | "all";
	// Null when these are all the changes.
	news: NewChanges | null;
	url: string;
	// Called when a file's diff opens.
	onRead: () => void;
	readFile: ReadFile;
};

// Folded, so hundreds of files don't push away what happened.
function Files(props: FilesProps) {
	const { of, isOpen, view, news, fileCount, added, removed, files, url, onRead, readFile } = props;
	const [isUnfolded, setIsUnfolded] = useState(false);
	const [marks, setMarks] = useState(reviewedFiles);
	const reviewedCount = isOpen ? files.filter((file) => isReviewed(marks, of, file)).length : 0;

	return (
		<Fold
			isOpen={isUnfolded}
			onToggle={setIsUnfolded}
			summary={
				<>
					<h2 className="font-semibold">Changes</h2>
					<span className="text-soft">
						{news === null ? null : newCommits(news)}
						{reviewedCount === 0 ? null : `${reviewedCount} of `}
						{fileCount === 1 ? "1 file" : `${fileCount} files`}
						{reviewedCount === 0 ? null : " reviewed"}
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
						className="relative [contain-intrinsic-size:auto_34px] [content-visibility:auto]"
					>
						<File
							file={file}
							url={url}
							onRead={onRead}
							readFile={readFile}
							isReviewed={isReviewed(marks, of, file)}
							// Once it is merged or closed, there is nothing left to review.
							onReview={
								isOpen && file.contentId !== null
									? (isDone) => setMarks(review(of, file, isDone))
									: null
							}
						/>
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

type FoldProps = {
	isOpen: boolean;
	onToggle: (isOpen: boolean) => void;
	summary: ReactNode;
	children: ReactNode;
};

// Draws what it holds only once it is open.
function Fold({ isOpen, onToggle, summary, children }: FoldProps) {
	return (
		<details open={isOpen} onToggle={(event) => onToggle(event.currentTarget.open)}>
			<summary className={SUMMARY}>{summary}</summary>
			{isOpen ? children : null}
		</details>
	);
}

const LABELS = { added: "New", removed: "Deleted", changed: null };

type FileProps = {
	file: ChangedFile;
	url: string;
	onRead: () => void;
	readFile: ReadFile;
	isReviewed: boolean;
	// Null when it can't be marked.
	onReview: ((isReviewed: boolean) => void) | null;
};

function File({ file, url, onRead, readFile, isReviewed, onReview }: FileProps) {
	const { path, oldPath, change, added, removed, diff, contentId } = file;
	const label = oldPath === null ? LABELS[change] : "Renamed";
	const [isOpen, setIsOpen] = useState(false);

	function toggle(open: boolean) {
		setIsOpen(open);

		if (open && diff !== null) {
			onRead();
		}
	}

	function check(isDone: boolean) {
		onReview?.(isDone);

		if (isDone) {
			setIsOpen(false);
		}
	}

	return (
		<>
			<Fold
				isOpen={isOpen}
				onToggle={toggle}
				summary={
					<>
						<code className="min-w-0">{path}</code>
						{label === null ? null : <span className="flex-none text-xs text-soft">{label}</span>}
						<Counts added={added} removed={removed} />
						{onReview === null ? null : <span className="w-21 flex-none" />}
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
						<Diff
							diff={diff}
							path={path}
							readFile={contentId === null ? null : () => readFile(contentId)}
						/>
					)}
				</div>
			</Fold>
			{onReview === null ? null : (
				// Over the room left in the summary, as a control inside one can't be reached by a screen reader.
				<label className="absolute top-0 right-0 flex h-8.5 cursor-pointer items-center gap-1.5 px-2 text-xs text-soft">
					{/* The browser's own: with ui-sdk's, a list of 2,900 files opens in 190 ms instead of 80. */}
					<input
						type="checkbox"
						aria-label={`Reviewed ${path}`}
						className="cursor-pointer accent-work"
						checked={isReviewed}
						onChange={(event) => check(event.currentTarget.checked)}
					/>
					Reviewed
				</label>
			)}
		</>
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
			<span className="text-ok">+{count(added)}</span>
			<span className="text-bad">−{count(removed)}</span>
		</span>
	);
}

const GitHubLink = ({ url }: { url: string }) => (
	<a href={url} rel="noreferrer">
		See the files on GitHub
	</a>
);
