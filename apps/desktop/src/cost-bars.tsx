import { amountText, type Cost } from "./task-view.ts";

type Props = { costs: (Cost & { key: string })[]; nameOf: (key: string) => string };

export function CostBars({ costs, nameOf }: Props) {
	const top = Math.max(...costs.map((cost) => cost.usd), 0.01);

	return (
		<ul>
			{costs.map((cost) => (
				<li key={cost.key}>
					<span className="cut">{nameOf(cost.key)}</span>
					<span>{amountText(cost)}</span>
					{/* The width is data, not state. */}
					<span className="bar" style={{ inlineSize: `${(cost.usd / top) * 100}%` }} />
				</li>
			))}
		</ul>
	);
}
