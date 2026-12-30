import type { Icon } from "@mira/contract/api";
import { ICON_QUERY, parseBlob, parseIconPlace } from "@mira/contract/github";
import { questionAbout } from "./github.ts";

export type IconOf = (project: string) => Promise<Icon>;

// Drawn at 18 pixels, so a larger file is no icon.
const MAX_BYTES = 256 * 1024;

// The image of a project, from its repository. `call` gives `gh api` its arguments.
// ponytail: remembered until Mira quits, also that there is none; ask again after a day if a new icon must show sooner.
export function openIcons(call: (args: string[]) => Promise<string>): IconOf {
	const known = new Map<string, Icon>();

	async function find(project: string): Promise<Icon> {
		const id = parseIconPlace(await call(questionAbout(project, ICON_QUERY)), MAX_BYTES);

		return id === undefined
			? null
			: imageIn(parseBlob(await call([`repos/${project}/git/blobs/${id}`])));
	}

	return async (project) => {
		const icon = known.get(project) ?? (known.has(project) ? null : await find(project));

		known.set(project, icon);

		return icon;
	};
}

// What the file holds decides, not its name.
function imageIn(base64: string): Icon {
	const bytes = Buffer.from(base64, "base64");
	const type = bytes.length > MAX_BYTES ? undefined : typeOf(bytes);

	return type === undefined ? null : `data:image/${type};base64,${bytes.toString("base64")}`;
}

function typeOf(bytes: Buffer): string | undefined {
	const start = bytes.toString("hex", 0, 8);

	if (start === "89504e470d0a1a0a") {
		return "png";
	}

	if (start.startsWith("00000100")) {
		return "x-icon";
	}

	return SVG.test(bytes.toString("utf8")) ? "svg+xml" : undefined;
}

// Its first tag, after what XML allows before it.
const SVG =
	/^\uFEFF?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!doctype svg[^>]*>\s*)?<svg[\s>]/i;
