import type { Handshake } from "@mira/contract/handshake";
import { useEffect, useState } from "react";

// Arrow keys pass many tasks on the way to one, and each would ask GitHub.
const SETTLE_MS = 250;
const REFRESH_MS = 30_000;

type Fetch<T> = (core: Handshake, project: string, pullRequest: number) => Promise<T>;

// What GitHub says about the pull request or the project on screen, asked again and again. Give it the same `fetch` each time.
export function useGitHub<T>(
	fetch: Fetch<T>,
	core: Handshake | undefined,
	project: string,
	// Not used for what is about the project itself.
	pullRequest = 0,
) {
	const [answer, setAnswer] = useState<T>();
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
					const next = await fetch(to, project, pullRequest);

					if (!stale) {
						// The same answer draws nothing again.
						setAnswer((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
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
	}, [fetch, core, project, pullRequest]);

	return { answer, failed };
}
