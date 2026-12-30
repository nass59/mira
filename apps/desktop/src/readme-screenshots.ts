import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { madeUpGitHub, madeUpLogs } from "./readme-tasks.ts";
import { startTestWindow } from "./test-window.ts";

// Makes the README's screenshots again: `bun run screenshots`. Needs Google Chrome.
const OUT = join(import.meta.dirname, "../../../docs/images/readme");
const SIZE = { width: 1360, height: 800 };
const SCREENS = ["Home", "World", "History"];

// So that today's tasks all started today, the window is where it is about 14:00 now. No time zone is further than +14.
function afternoonZone(now: number): string {
	const offset = 14 - new Date(now).getUTCHours();

	// These names count the other way.
	return `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
}

// The window's corners and buttons, which macOS draws.
async function inFrame(page: Page, shot: Buffer, scheme: string): Promise<Buffer> {
	const buttons = ["#ff5f57", "#febc2e", "#28c840"].map(
		(colour, index) =>
			`<i style="position:absolute;left:${20 + index * 20}px;top:16px;width:12px;height:12px;border-radius:50%;background:${colour}"></i>`,
	);
	const edge = scheme === "dark" ? "#ffffff2e" : "#0000002e";

	await page.setContent(
		`<body style="margin:0;background:none"><img src="data:image/png;base64,${shot.toString("base64")}" style="display:block;width:100vw;border-radius:14px">${buttons.join("")}<i style="position:absolute;inset:0;border-radius:14px;box-shadow:inset 0 0 0 1px ${edge}"></i>`,
	);

	return page.screenshot({ omitBackground: true });
}

const home = mkdtempSync(join(tmpdir(), "mira-screenshots-"));
const now = Date.now();

for (const { id, events } of madeUpLogs(now, process.pid)) {
	const folder = join(home, "deliveries", id);

	mkdirSync(folder, { recursive: true });
	writeFileSync(
		join(folder, "events.jsonl"),
		events.map((event) => `${JSON.stringify(event)}\n`).join(""),
	);
}

// The factory is on.
mkdirSync(join(home, "pids"));
writeFileSync(join(home, "pids", String(process.pid)), "");
mkdirSync(OUT, { recursive: true });

const mira = await startTestWindow(home, madeUpGitHub(now));

try {
	for (const colorScheme of ["light", "dark"] as const) {
		const look = { viewport: SIZE, deviceScaleFactor: 2, colorScheme };
		const page = await mira.open({
			...look,
			timezoneId: afternoonZone(now),
			reducedMotion: "reduce",
		});
		const frame = await page.context().browser()?.newPage(look);

		if (frame === undefined) {
			throw new Error("Chrome closed");
		}

		// Only GitHub knows this title.
		await page.getByRole("button", { name: "Filter products by size" }).first().waitFor();

		for (const screen of SCREENS) {
			await page.getByRole("navigation", { name: "Screens" }).getByText(screen).click();
			// What a screen fetches once it is open.
			await page.waitForTimeout(1_500);

			const file = join(OUT, `${screen.toLowerCase()}-${colorScheme}.png`);

			writeFileSync(file, await inFrame(frame, await page.screenshot(), colorScheme));
			console.log(file);
		}
	}
} finally {
	await mira.close();
	rmSync(home, { recursive: true, force: true });
}
