import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [react(), tailwindcss()],
	// `tauri dev` loads this URL (tauri.conf.json), and the core allows it as an Origin.
	server: { port: 1420, strictPort: true },
	clearScreen: false,
	define: {
		// For `tauri dev` only: Mira.app starts the core it carries (launch-core.ts).
		__CORE_ENTRY__: JSON.stringify(resolve(import.meta.dirname, "../core/src/main.ts")),
	},
});
