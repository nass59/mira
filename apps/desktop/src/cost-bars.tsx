import { amountText, type Cost } from "./task-view.ts";

type Props = { costs: (Cost & { key: string })[]; nameOf: (key: string) => string };

export function CostBars({ costs, nameOf }: Props) {
	const top = Math.max(...costs.map((cost) => cost.usd), 0.01);

	return (
		<ul>
			{costs.map((cost) => (
				<li key={cost.key} className="grid grid-cols-[1fr_max-content] gap-x-3 gap-y-1 py-1.25">
					<span className="min-w-0 truncate">{nameOf(cost.key)}</span>
					<span>{amountText(cost)}</span>
					{/* The width is data, not state. */}
					<span
						className="col-span-full h-1 rounded-[2px] bg-work"
						style={{ inlineSize: `${(cost.usd / top) * 100}%` }}
					/>
				</li>
			))}
		</ul>
	);
}
