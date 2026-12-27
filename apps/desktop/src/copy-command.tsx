import { useState } from "react";

// A click on the command itself selects it whole, for when it can't be copied.
export function CopyCommand({ command }: { command: string }) {
	const [label, setLabel] = useState("Copy");

	async function copy() {
		try {
			await navigator.clipboard.writeText(command);
			setLabel("Copied");
		} catch (error) {
			console.error(error);
			setLabel("Can't copy");
		}
	}

	return (
		<p className="copy-command">
			<code>{command}</code>
			<button type="button" aria-live="polite" onClick={() => void copy()}>
				{label}
			</button>
		</p>
	);
}
