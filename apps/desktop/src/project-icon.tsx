import type { Handshake } from "@mira/contract/handshake";
import { createContext, useContext, useEffect, useState } from "react";
import { fetchIcon } from "./core-api.ts";
import { projectName } from "./format.ts";

const RETRY_MS = 60_000;

type ProjectIcons = {
	letters: ReadonlyMap<string, string>;
	// Only of those that have one.
	images: ReadonlyMap<string, string>;
};

export const ProjectIconsContext = createContext<ProjectIcons>({
	letters: new Map(),
	images: new Map(),
});

type Props = { project: string; colour: string | undefined };

// As wide as a screen's icon. The name is always beside it, so a screen reader skips it.
export function ProjectIcon({ project, colour = "project-other" }: Props) {
	const { letters, images } = useContext(ProjectIconsContext);
	const [broken, setBroken] = useState<string>();
	const image = images.get(project);
	const background = `var(--${colour})`;

	return (
		<span className="relative -mx-px block size-4.5 flex-none" aria-hidden="true">
			{/* The charts and World know a project by its colour, so an image never replaces it. */}
			<i className="absolute inset-y-0 -left-1.5 w-0.75 rounded-full" style={{ background }} />
			{image === undefined || image === broken ? (
				// Drawn by CSS, so it is no part of the row's text, which typing in a list looks through.
				<span
					className="grid size-full place-items-center rounded-[5px] text-[10px] leading-none font-bold text-on-you before:content-[attr(data-letters)]"
					style={{ background }}
					data-letters={letters.get(project) ?? initialOf(project)}
				/>
			) : (
				<img
					src={image}
					alt=""
					className="size-full rounded-[5px] bg-tile object-contain"
					onError={() => setBroken(image)}
				/>
			)}
		</span>
	);
}

const initialOf = (project: string) => projectName(project).charAt(0).toUpperCase();

// The first letter of each, and a second one for a project whose letter is taken: that of a later word if it can be.
// An earlier project keeps its letters as others arrive, like its colour.
export function lettersOf(projects: string[]): ReadonlyMap<string, string> {
	const letters = new Map<string, string>();
	const taken = new Set<string>();

	for (const project of projects) {
		const [, ...rest] = projectName(project).toUpperCase();
		const words = projectName(project)
			.toUpperCase()
			.split(/[-_.]+/)
			.slice(1);
		const seconds = [...words.map((word) => word.charAt(0)), ...rest].filter((letter) =>
			/[A-Z0-9]/.test(letter),
		);
		const initial = initialOf(project);
		const free = [initial, ...seconds.map((second) => initial + second)].find(
			(choice) => !taken.has(choice),
		);

		letters.set(project, free ?? initial);
		taken.add(free ?? initial);
	}

	return letters;
}

export function useProjectIcons(core: Handshake | undefined, projects: string[]): ProjectIcons {
	const [images, setImages] = useState<ReadonlyMap<string, string>>(new Map());
	// A project's name has no line break.
	const names = projects.join("\n");

	useEffect(() => {
		let stale = false;
		let timer: ReturnType<typeof setTimeout>;

		// One at a time: the window has few connections to the core, and what you read goes first.
		async function ask(to: Handshake, wanted: string[]) {
			const failed: string[] = [];

			for (const name of wanted) {
				if (stale) {
					return;
				}

				try {
					const image = await fetchIcon(to, name);

					if (image !== null) {
						setImages((before) => new Map(before).set(name, image));
					}
				} catch (error) {
					console.error(error);
					failed.push(name);
				}
			}

			if (!stale && failed.length > 0) {
				timer = setTimeout(() => void ask(to, failed), RETRY_MS);
			}
		}

		if (core !== undefined && names !== "") {
			// The core remembers, so asking again when a project arrives is cheap.
			void ask(core, names.split("\n"));
		}

		return () => {
			stale = true;
			clearTimeout(timer);
		};
	}, [core, names]);

	return { letters: lettersOf(projects), images };
}
