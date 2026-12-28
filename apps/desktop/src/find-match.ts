// How well an item matches: 0 hides it, and Enter opens the first of the best. Every word must be somewhere in it, and
// a whole issue or pull request number beats a part of one.
export function scoreOf(
	{ label, keywords = [] }: { label: string; keywords?: readonly string[] | undefined },
	query: string,
): number {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const texts = [label, ...keywords].map((text) => text.toLowerCase());

	if (!words.every((word) => texts.some((text) => text.includes(word)))) {
		return 0;
	}

	return words.some((word) => texts.includes(`#${word.replace("#", "")}`)) ? 2 : 1;
}
