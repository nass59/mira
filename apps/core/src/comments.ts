// Runs `gh api` with these arguments, and resolves with GitHub's JSON answer.
export type Call = (args: string[]) => Promise<string>;

type Written = { id: string; text: string };

// Posts what you wrote on an issue or a pull request, once for each id, however often it is sent (ADR-0023).
export function openComments(call: Call, kind: "answer" | "revise") {
	// GitHub may take a moment to list a comment it accepted.
	const posted = new Set<string>();
	let last: Promise<unknown> = Promise.resolve();

	// GitHub does not show it. It tells a comment that arrived from one that did not, when the call itself could not.
	const markOf = (id: string) => `<!-- mira:${kind}:${id} -->`;

	return {
		// `comments` are the latest ones there.
		isPosted: ({ id }: Written, comments: string[]) =>
			posted.has(id) || comments.some((body) => body.includes(markOf(id))),

		// False when GitHub did not confirm it, though it may have arrived.
		async post(project: string, number: number, { id, text }: Written): Promise<boolean> {
			const body = `body=${text}\n\n${markOf(id)}`;
			const path = `repos/${project}/issues/${number}/comments`;
			const comment = await attempt(() => call([path, "--raw-field", body]));

			if (comment === undefined) {
				return false;
			}

			posted.add(id);

			return true;
		},

		// One at a time, so the second click finds what the first one did.
		inTurn<T>(work: () => Promise<T>): Promise<T> {
			const next = last.then(work);

			last = next.catch(() => undefined);

			return next;
		},
	};
}

// Undefined when it failed, which the caller tells in its own words.
export async function attempt<T>(work: () => Promise<T>): Promise<T | undefined> {
	try {
		return await work();
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);

		return undefined;
	}
}
