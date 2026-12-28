import type { GitHubStatus } from "@mira/contract/api";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverTitle,
	PopoverTrigger,
} from "@ui-sdk/react/popover";
import { CopyCommand } from "./copy-command.tsx";
import { moment } from "./format.ts";

// Mira asks every 30 seconds, so a shorter silence is a hiccup.
const SILENT_AFTER_MS = 2 * 60_000;

type Props = { github: GitHubStatus; now: number };

// "none" is without a project to ask about, and "checking" before the first answer.
export function freshnessOf(
	{ answeredAt, silentSince }: GitHubStatus,
	now: number,
): "none" | "checking" | "fresh" | "silent" {
	if (silentSince === null) {
		return "none";
	}

	if (now - Date.parse(silentSince) >= SILENT_AFTER_MS) {
		return "silent";
	}

	return answeredAt === null ? "checking" : "fresh";
}

export const lastChecked = ({ answeredAt }: GitHubStatus, now: number, subject = "Last") =>
	answeredAt === null ? "No answer yet" : `${subject} checked ${moment(answeredAt, now)}`;

export function StatusLine({ github, factoryOn, now }: Props & { factoryOn: boolean }) {
	const freshness = freshnessOf(github, now);

	return (
		<Popover>
			<PopoverTrigger className="status" data-tone={freshness === "silent" ? "warn" : undefined}>
				<span className="factory" data-on={factoryOn}>
					{factoryOn ? "Factory on" : "Factory off"}
				</span>
				{freshness === "checking" ? <span>Checking GitHub…</span> : null}
				{freshness === "fresh" ? <span>{lastChecked(github, now, "GitHub")}</span> : null}
				{freshness === "silent" ? (
					<>
						<strong>Can't check GitHub</strong>
						<span>{lastChecked(github, now)}</span>
					</>
				) : null}
			</PopoverTrigger>
			<PopoverContent className="status-why" side="top" align="start">
				<PopoverTitle>Factory and GitHub</PopoverTitle>
				<Why github={github} factoryOn={factoryOn} now={now} />
			</PopoverContent>
		</Popover>
	);
}

export function Why({ github, factoryOn, now }: Props & { factoryOn: boolean }) {
	return (
		<>
			<PopoverDescription>
				{factoryOn
					? "A factory is running. Mira can't tell for which project."
					: "The factory is off, so labelled issues don't start."}
			</PopoverDescription>
			{factoryOn ? null : <CopyCommand command="factory dev" />}
			<WhyGitHub github={github} now={now} />
		</>
	);
}

function WhyGitHub({ github, now }: Props) {
	if (freshnessOf(github, now) !== "silent") {
		return (
			<p className="muted">
				Mira asks GitHub about your pull requests and issues every 30 seconds.
			</p>
		);
	}

	return (
		<>
			<p className="muted">
				{github.problem?.text ?? "Mira has no news from GitHub."} Until GitHub answers, titles and
				what waits for you may be out of date.
			</p>
			{github.problem === null ? null : <CopyCommand command={github.problem.command} />}
		</>
	);
}
