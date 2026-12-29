import type { ChangedFile, Changes } from "@mira/contract/api";
import { parseComparison, parseFiles, parseSize, type Size } from "@mira/contract/github";
import { failureOf } from "./github.ts";

// `since` is the commit you last read, or null.
export type ChangesOf = (
	project: string,
	pullRequest: number,
	since: string | null,
) => Promise<Changes>;

type Call = (path: string) => Promise<string>;

// GitHub's own limits.
const PAGE = 100;
const MAX_FILES = 3_000;
const MAX_COMPARED_FILES = 300;

// `call` resolves with GitHub's JSON answer for a path of its REST API. Only the last answers are kept, in memory: the
// window asks again and again about the pull request on screen, and its files change only with a new commit.
export function openChanges(call: Call): ChangesOf {
	const filesOnce = keepLast<ChangedFile[]>();
	const comparedOnce = keepLast<Compared>();

	return async (project, pullRequest, since) => {
		const path = `repos/${project}/pulls/${pullRequest}`;
		const { base, ...size } = parseSize(await call(path));
		const { head, fileCount, added, removed } = size;
		const isNew = since !== null && since !== head;

		// Together, so that Mira never waits for more than two answers in a row.
		const [files, compared] = await Promise.all([
			// The size too: the same commit changes less once the branch it goes into has a part of it.
			filesOnce([path, head, fileCount, added, removed], () => filesOf(call, path, fileCount)),
			isNew
				? comparedOnce([project, base, since, head], () =>
						compare(call, project, base, since, head),
					)
				: null,
		]);

		return { ...size, files, news: since === null ? null : newsOf(compared, since, size, files) };
	};
}

// Asks again only for another key. A failure is not kept.
function keepLast<T>() {
	let last: { key: string; value: T } | undefined;

	return async (parts: unknown[], ask: () => Promise<T>): Promise<T> => {
		const key = JSON.stringify(parts);

		if (last?.key === key) {
			return last.value;
		}

		const value = await ask();

		last = { key, value };

		return value;
	};
}

// At most 30 calls at once, and a single one for most pull requests.
async function filesOf(call: Call, path: string, fileCount: number): Promise<ChangedFile[]> {
	const pages = Math.ceil(Math.min(fileCount, MAX_FILES) / PAGE);
	const answers = await Promise.all(
		Array.from({ length: pages }, (_, index) =>
			call(`${path}/files?per_page=${PAGE}&page=${index + 1}`),
		),
	);

	return answers.flatMap(parseFiles);
}

// `readCount` is how many commits of the pull request you read, and `aheadBy` how many its branch got since.
type Compared = { readCount: number; aheadBy: number; files: ChangedFile[] } | "gone";

async function compare(
	call: Call,
	project: string,
	base: string,
	since: string,
	head: string,
): Promise<Compared> {
	const path = `repos/${project}/compare`;

	try {
		const [latest, read] = await Promise.all([
			call(`${path}/${since}...${head}`),
			// Only for its count: GitHub gives the files on the first page alone.
			call(`${path}/${base}...${since}?per_page=1&page=2`),
		]);
		const { isAhead, aheadBy, files } = parseComparison(latest);

		return isAhead ? { readCount: parseComparison(read).aheadBy, aheadBy, files } : "gone";
	} catch (error) {
		const { stderr } = failureOf(error);

		// GitHub deletes a commit some time after no branch has it.
		if (typeof stderr === "string" && stderr.includes("HTTP 404")) {
			return "gone";
		}

		throw error;
	}
}

// O(n) in files of the pull request, 3,000 at most.
function newsOf(
	compared: Compared | null,
	from: string,
	size: Omit<Size, "base">,
	all: ChangedFile[],
): Changes["news"] {
	if (compared === null || compared === "gone") {
		return compared;
	}

	const { readCount, aheadBy, files } = compared;
	const commitCount = size.commitCount - readCount;
	const hasOthers = commitCount < aheadBy;
	const paths = new Set(all.map(({ path }) => path));

	return {
		from,
		commitCount,
		hasOthers,
		isCut: files.length >= MAX_COMPARED_FILES,
		// Otherwise a file missing from `all` was put back as it was, which is news.
		files: hasOthers ? files.filter(({ path }) => paths.has(path)) : files,
	};
}
