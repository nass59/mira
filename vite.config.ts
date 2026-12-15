import { defineConfig } from "vite-plus";

const ignorePatterns = [
	"**/dist/**",
	"**/.turbo/**",
	"**/src-tauri/target/**",
	"**/src-tauri/gen/**",
	"pnpm-lock.yaml",
	"**/*.md",
	".claude/skills/**",
	"docs/**",
];

export default defineConfig({
	lint: {
		ignorePatterns,
		jsPlugins: ["./packages/lint-rules/src/blank-lines.ts"],
		rules: {
			// Code reads like a book: every block has braces, and statements get room to breathe.
			curly: ["error", "all"],
			"readable/blank-lines": "error",
		},
	},
	fmt: { ignorePatterns, useTabs: true },
});
