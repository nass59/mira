// Made-up. Stages have the shape of the factory's Blueprint: `to` is where a task can go next, "end" is the pull request being ready.
export const PROJECTS = [
	{
		name: "atlas-shop", colour: ["#7a63ea", "#9184f7"], about: "extra stages",
		start: "triage",
		stages: { triage: ["architect"], architect: ["implement"], implement: ["qa"], qa: ["review"], review: ["pull request"], "pull request": ["end"] },
		tasks: [[95, "queue"], [96, "queue"], [92, "qa"], [94, "architect"], [87, "waiting"], [91, "waiting"]],
	},
	{
		name: "field-notes", colour: ["#1597a8", "#24a3b5"], about: "a branch",
		start: "triage",
		stages: { triage: ["implement", "docs"], implement: ["review"], docs: ["pull request"], review: ["pull request"], "pull request": ["end"] },
		tasks: [[41, "queue"], [37, "implement"], [38, "docs"], [35, "waiting"]],
	},
	{
		name: "ledger-api", colour: ["#d94a8c", "#e8649f"], about: "review sends work back",
		start: "triage",
		stages: { triage: ["implement"], implement: ["review"], review: ["pull request", "implement"], "pull request": ["end"] },
		tasks: [[212, "queue"], [209, "review"], [204, "merged"]],
	},
	{
		name: "tide-clock", colour: ["#d39e00", "#f2cf45"], about: "a plain line", quiet: true,
		start: "triage",
		stages: { triage: ["implement"], implement: ["pull request"], "pull request": ["end"] },
		tasks: [],
	},
];

/** Where each stage stands: a column by its longest way from the start, a row when a column has more than one. */
export function layOut({ start, stages }) {
	const column = {}, back = [];
	const visit = (name, at, path) => {
		column[name] = Math.max(column[name] ?? 0, at);
		for (const next of stages[name]) {
			if (next === "end") continue;
			if (path.includes(next) || next === name) {
				if (!back.some(([a, b]) => a === name && b === next)) back.push([name, next]);
			} else visit(next, at + 1, [...path, name]);
		}
	};
	visit(start, 0, []);
	const inColumn = (c) => Object.keys(column).filter((name) => column[name] === c);
	const nodes = Object.keys(column).map((name) => ({
		name, col: column[name], row: inColumn(column[name]).indexOf(name), rows: inColumn(column[name]).length,
	}));
	return { nodes, back, cols: Math.max(...Object.values(column)) + 1 };
}
