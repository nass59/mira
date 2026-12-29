import type { Merge, Merged, MergeOffer } from "@mira/contract/api";
import { mergeQuery, type MergeStanding, parseMergeStanding } from "@mira/contract/github";
import { failureOf, questionAbout, withFields } from "./github.ts";

export type Merges = {
	offer: (project: string, pullRequest: number) => Promise<MergeOffer>;
	merge: (project: string, pullRequest: number, merge: Merge) => Promise<Merged>;
};

type Options = {
	// Runs `gh api` with these arguments, and resolves with GitHub's JSON answer.
	call: (args: string[]) => Promise<string>;
	// Called once GitHub has something new to say about the project.
	onMerged: (project: string) => void;
};

const NEW_COMMIT = "It got a new commit since you opened it.";

// Merges a pull request at the commit you saw, within its project's rules (ADR-0023).
export function openMerges({ call, onMerged }: Options): Merges {
	// The merges on their way, and those that were done: GitHub may take a moment to say so.
	const known = new Map<string, Promise<Merged>>();

	const read = async (project: string, pullRequest: number) =>
		parseMergeStanding(await call(questionAbout(project, mergeQuery(pullRequest))));

	const readAgain = (project: string, pullRequest: number) =>
		read(project, pullRequest).catch((error: unknown) => {
			report(error);

			return undefined;
		});

	async function send(
		project: string,
		pullRequest: number,
		{ head, method }: Merge,
	): Promise<Merged> {
		const now = await readAgain(project, pullRequest);

		if (now === undefined) {
			return notMerged("GitHub does not answer.");
		}

		if (now.isMerged) {
			return { outcome: "merged" };
		}

		const refusal = refusalOf(now, { head, method });

		if (refusal !== null) {
			return notMerged(refusal);
		}

		try {
			await call([
				...withFields(`repos/${project}/pulls/${pullRequest}/merge`, [
					`sha=${head}`,
					`merge_method=${method}`,
				]),
				"--method",
				"PUT",
			]);

			return { outcome: "merged" };
		} catch (error) {
			report(error);

			return outcomeOf(error, head, await readAgain(project, pullRequest));
		}
	}

	function merge(project: string, pullRequest: number, asked: Merge): Promise<Merged> {
		const key = `${project}#${pullRequest}`;
		const sent =
			known.get(key) ??
			send(project, pullRequest, asked).then((merged) => {
				if (merged.outcome === "merged") {
					onMerged(project);
				} else {
					known.delete(key);
				}

				return merged;
			});

		known.set(key, sent);

		return sent;
	}

	return { offer: async (...of) => (await read(...of)).offer, merge };
}

function refusalOf({ head, methods, offer }: MergeStanding, asked: Merge): string | null {
	if (head !== asked.head) {
		return NEW_COMMIT;
	}

	return (
		offer.blocker ??
		(methods.includes(asked.method) ? null : "Its project no longer allows this way to merge.")
	);
}

// What a failed call did, from its error and how the pull request stands after it.
function outcomeOf(error: unknown, head: string, after: MergeStanding | undefined): Merged {
	const { stderr } = failureOf(error);
	const refusal = /gh: ([\s\S]*?) \(HTTP 4\d\d\)/.exec(
		typeof stderr === "string" ? stderr : "",
	)?.[1];

	if (after?.isMerged === true) {
		return { outcome: "merged" };
	}

	// Without a refusal, such as after a timeout, GitHub may still be merging it.
	if (refusal === undefined) {
		return { outcome: "unconfirmed" };
	}

	return notMerged(
		after !== undefined && after.head !== head ? NEW_COMMIT : `GitHub says: ${refusal}`,
	);
}

const notMerged = (reason: string): Merged => ({ outcome: "not_merged", reason });

const report = (error: unknown) => console.error(error instanceof Error ? error.message : error);
