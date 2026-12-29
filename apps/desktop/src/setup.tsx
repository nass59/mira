import type { GitHubStatus, Snapshot } from "@mira/contract/api";
import { TRIGGER_LABELS } from "@mira/core/queue";
import { DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { CopyCommand } from "./copy-command.tsx";
import { type Icon, StateIcon } from "./state-icon.tsx";
import type { Tone } from "./tones.ts";

export type Facts = Pick<Snapshot, "github" | "factoryOn" | "tries" | "projects" | "problems">;

// "absent" is fine to leave so, "missing" is not.
type State = "found" | "missing" | "absent" | "unsure";

type Need = { name: string; state: State; text: string; command?: string | undefined };

const LOOKS: Record<State, { icon: Icon; tone?: Tone; label: string }> = {
	found: { icon: "done", tone: "ok", label: "Found" },
	missing: { icon: "failed", tone: "warn", label: "Missing" },
	absent: { icon: "queued", label: "Optional" },
	unsure: { icon: "needs_info", label: "Not known yet" },
};

// Without projects every screen is empty, and GitHub is where someone new gets them from.
export const showsNothing = ({ github, projects }: Facts) =>
	projects.length === 0 && github.problem !== null;

function ghNeeds({ problem, answeredAt }: GitHubStatus): Need[] {
	const installed = { name: "The gh command is installed", text: "Mira reads GitHub with it." };
	const signedIn = {
		name: "gh is signed in to GitHub",
		text: "Mira uses its account, and stores no token.",
	};

	switch (problem?.kind) {
		case "no_gh":
			return [
				{ ...installed, state: "missing", text: problem.text, command: problem.command },
				{ ...signedIn, state: "unsure", text: "Mira checks this once gh is installed." },
			];
		case "signed_out":
			return [
				{ ...installed, state: "found" },
				{ ...signedIn, state: "missing", text: problem.text, command: problem.command },
			];
		case "no_answer":
			return [
				{ ...installed, state: "found" },
				{ ...signedIn, state: "unsure", text: problem.text, command: problem.command },
			];
		case undefined: {
			const state = answeredAt === null ? "unsure" : "found";

			return [
				{ ...installed, state },
				{ ...signedIn, state },
			];
		}
	}
}

function logsNeed({ tries, problems }: Facts): Need {
	const name = "The factory's logs are there";

	if (tries.length > 0) {
		return { name, state: "found", text: "World and History show the work they tell about." };
	}

	const [problem] = problems;

	return problem === undefined
		? {
				name,
				state: "absent",
				text: "Without them, Mira shows your open pull requests and labelled issues. World and History stay empty.",
			}
		: { name, state: "unsure", text: `${problem}.` };
}

const factoryNeed = ({ factoryOn }: Facts): Need => ({
	name: "The factory is on",
	...(factoryOn
		? { state: "found", text: "Mira can't tell for which project." }
		: {
				state: "absent",
				text: "It is off, so labelled issues don't start. Mira works without it.",
				command: "factory dev",
			}),
});

// What Mira needs, and how to get what is missing. Goes inside a Dialog.
export function Setup({ facts }: { facts: Facts }) {
	return (
		<>
			<DialogBackdrop />
			<DialogContent className="w-[min(520px,calc(100%-2rem))] bg-page">
				<div className="flex items-center justify-between">
					<DialogTitle>Setup</DialogTitle>
					<DialogClose>Close</DialogClose>
				</div>
				<Needs facts={facts} />
			</DialogContent>
		</>
	);
}

function Needs({ facts }: { facts: Facts }) {
	const needs = [...ghNeeds(facts.github), logsNeed(facts), factoryNeed(facts)];

	return (
		<>
			<ul className="grid gap-4" aria-live="polite">
				{needs.map(({ name, state, text, command }) => {
					const { icon, tone, label } = LOOKS[state];

					return (
						<li key={name} className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3">
							<StateIcon of={icon} tone={tone} />
							<div>
								<p className="flex justify-between gap-3">
									<strong className="font-semibold">{name}</strong>
									<span className="flex-none text-sm text-soft">{label}</span>
								</p>
								<p className="text-sm text-soft">{text}</p>
								{command === undefined ? null : <CopyCommand command={command} />}
							</div>
						</li>
					);
				})}
			</ul>
			<p className="text-sm text-soft">
				To start a task, put the labels <code>{TRIGGER_LABELS[0]}</code> and{" "}
				<code>{TRIGGER_LABELS[1]}</code> on a GitHub issue.
			</p>
			<p className="text-sm text-soft">
				Mira asks GitHub every 30 seconds, so a fix can take that long to show here.
			</p>
		</>
	);
}
