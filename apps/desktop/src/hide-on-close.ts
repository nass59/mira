import { hide } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";

// The red button and ⌘W hide Mira, so notifications and the Dock count go on. It hides the app and not the window:
// macOS brings a hidden app back on a Dock click by itself, a hidden window only with Rust (ADR-0007).
export async function hideOnClose(): Promise<void> {
	await getCurrentWindow().onCloseRequested(async (event) => {
		event.preventDefault();
		await hide();
	});
}
