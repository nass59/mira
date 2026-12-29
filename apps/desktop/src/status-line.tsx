import type { GitHubStatus } from "@mira/contract/api";
import { Dialog, DialogTrigger } from "@ui-sdk/react/dialog";
import { useState } from "react";
import { moment } from "./format.ts";
import { type Facts, Setup, showsNothing } from "./setup.tsx";

// Mira asks every 30 seconds, so a shorter silence is a hiccup.
const SILENT_AFTER_MS = 2 * 60_000;

// "checking" is before the first answer.
export function freshnessOf(
	{ answeredAt, silentSince }: GitHubStatus,
	now: number,
): "checking" | "fresh" | "silent" {
	if (now - Date.parse(silentSince) >= SILENT_AFTER_MS) {
		return "silent";
	}

	return answeredAt === null ? "checking" : "fresh";
}

export const lastChecked = ({ answeredAt }: GitHubStatus, now: number, subject = "Last") =>
	answeredAt === null ? "No answer yet" : `${subject} checked ${moment(answeredAt, now)}`;

// Opens the setup check, which also opens by itself, once, when Mira has nothing to show without it.
export function StatusLine({ facts, now }: { facts: Facts; now: number }) {
	const { github, factoryOn } = facts;
	const freshness = freshnessOf(github, now);
	// Undefined until it first opens. It stays open once the problem is fixed, so you see that it is.
	const [isOpen, setIsOpen] = useState<boolean>();

	if (isOpen === undefined && showsNothing(facts)) {
		setIsOpen(true);
	}

	return (
		<Dialog open={isOpen ?? false} onOpenChange={setIsOpen}>
			<DialogTrigger
				className="grid h-auto flex-none justify-start justify-items-start gap-0 rounded-md border-0 bg-transparent px-2.5 py-1.5 text-start text-sm font-normal text-soft shadow-none hover:bg-hover data-[tone=warn]:bg-warn-wash data-[tone=warn]:text-warn [&>:not(:first-child)]:ml-4.5"
				data-tone={freshness === "silent" ? "warn" : undefined}
			>
				<span
					className="before:mr-2.5 before:inline-block before:size-2 before:rounded-full before:bg-soft data-[on=true]:before:bg-ok"
					data-on={factoryOn}
				>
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
			</DialogTrigger>
			<Setup facts={facts} />
		</Dialog>
	);
}
