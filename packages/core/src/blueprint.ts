import type { Blueprint, Step, Try } from "@mira/contract/api";

// The factory's usual stages, to guess from. Any other project's order is only known from what its tries did.
const USUAL: Blueprint["stages"] = [
	{ name: "triage", to: ["implement", "architect", "end"] },
	{ name: "architect", to: ["implement", "end"] },
	{ name: "implement", to: ["review"] },
	{ name: "review", to: ["implement", "pr"] },
	{ name: "pr", to: ["end"] },
];

const positionsIn = ({ stages }: Blueprint) =>
	new Map(stages.map(({ name }, index) => [name, index]));

const isEarlier = (positions: ReadonlyMap<string, number>, next: string, stage: string) =>
	(positions.get(next) ?? Infinity) < (positions.get(stage) ?? -1);

// Work is sent back when it goes to an earlier stage of its Blueprint. Every screen uses this one rule.
export const isSentBack = ({ stage, next }: Step, { blueprint }: Pick<Try, "blueprint">) =>
	next !== null && isEarlier(positionsIn(blueprint), next, stage);

export function canSendBack(stage: string, blueprint: Blueprint): boolean {
	const positions = positionsIn(blueprint);
	const targets = blueprint.stages.find(({ name }) => name === stage)?.to ?? [];

	return targets.some((next) => isEarlier(positions, next, stage));
}

// The stages that work at `stage` still goes through whatever happens, unless it ends early or is sent back: where
// the way splits, only those that all its branches share.
// O(stages × routes), about ten of each.
export function stagesAfter(stage: string, blueprint: Blueprint): string[] {
	const positions = positionsIn(blueprint);
	const after = new Map<string, string[]>();

	// From the last one, so what follows a stage is known before the stage itself.
	for (const { name, to } of [...blueprint.stages].reverse()) {
		const forward = to.filter((next) => isEarlier(positions, name, next));
		// A stage that only sends work back leads nowhere else, so it says nothing about the way on.
		const ways = forward.flatMap((next) => {
			const rest = after.get(next);

			return rest === undefined ? [] : [[next, ...rest]];
		});
		const [first, ...others] = ways;

		if (first !== undefined) {
			after.set(
				name,
				first.filter((next) => others.every((way) => way.includes(next))),
			);
		} else if (to.includes("end")) {
			after.set(name, []);
		}
	}

	return after.get(stage) ?? [];
}

// What a project's Blueprint must have been, from the steps of its tries, oldest first. It has only stages that a
// try went through.
// O(n) in steps, times the few stages.
export function guessBlueprint(tries: Pick<Try, "steps">[]): Blueprint {
	const seen = new Set(
		tries.flatMap(({ steps }) => steps.flatMap(({ stage, next }) => [stage, next])),
	);
	const isPossible = (stage: string) => stage === "end" || seen.has(stage);
	const stages = USUAL.filter(({ name }) => seen.has(name)).map(({ name, to }) => ({
		name,
		to: to.filter(isPossible),
	}));

	// A stage nobody knows stands right after the one that first led to it.
	const place = (name: string, before: string | undefined) => {
		const known = stages.find((stage) => stage.name === name);

		if (known !== undefined) {
			return known;
		}

		const added = { name, to: [] };

		stages.splice(stages.findIndex((stage) => stage.name === before) + 1, 0, added);

		return added;
	};

	for (const { steps } of tries) {
		for (const [index, { stage, next }] of steps.entries()) {
			const { to } = place(stage, steps[index - 1]?.stage);

			if (next !== null && !to.includes(next)) {
				to.push(next);
			}

			if (next !== null && next !== "end") {
				place(next, stage);
			}
		}
	}

	return { isGuess: true, start: stages[0]?.name ?? null, stages };
}
