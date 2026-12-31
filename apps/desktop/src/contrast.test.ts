import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const styles = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");

// The two values of a colour, or its one value twice.
function valuesOf(name: string): string[] {
	const value = styles.match(new RegExp(`^\\t--${name}: (.*);$`, "m"))?.[1] ?? "";
	const [light = "", dark = light] = value.match(/#[0-9a-f]{6}/g) ?? [];

	return [light, dark];
}

function luminance(colour: string): number {
	const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
		const part = Number.parseInt(colour.slice(at, at + 2), 16) / 255;

		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});

	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
	const [dark = 0, light = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);

	return (light + 0.05) / (dark + 0.05);
}

// WCAG 2.2 AA for text of this size.
describe("text contrast is at least 4.5:1", () => {
	it.each([
		["ui-muted-foreground", "canvas"],
		["on-you", "project-1"],
		["back", "page"],
		["back", "ui-muted"],
	])("%s on %s, light and dark", (text, fill) => {
		const fills = valuesOf(fill);

		for (const [theme, colour] of valuesOf(text).entries()) {
			expect(contrast(colour, fills[theme] ?? "")).toBeGreaterThanOrEqual(4.5);
		}
	});
});
