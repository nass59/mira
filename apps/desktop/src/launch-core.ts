import { Command } from "@tauri-apps/plugin-shell";

export type Launch = (
	onLine: (line: string) => void,
	onEnd: () => void,
) => Promise<{ kill(): Promise<void> }>;

// The packaged app carries the core as a compiled program; `tauri dev` runs its source with Bun (ADR-0008).
export const launchCore: Launch = (onLine, onEnd) => {
	const command = import.meta.env.DEV
		? Command.create("core-dev", ["run", __CORE_ENTRY__, "--exit-with-stdin"])
		: Command.sidecar("binaries/mira-core", ["--exit-with-stdin"]);

	command.stdout.on("data", (line) => onLine(line.trim()));
	command.on("close", onEnd);

	return command.spawn();
};
