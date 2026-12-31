import type { Try, TryDetail } from "@mira/contract/api";
import { costBy, totalCost } from "@mira/core/costs";
import { isRunning } from "@mira/core/tasks";
import type { ReactNode } from "react";
import { usd } from "./format.ts";
import { amountText, stageName } from "./task-view.ts";

type CardProps = { name: string; figure?: string; note?: string; children?: ReactNode };

export function Card({ name, figure, note, children }: CardProps) {
	return (
		<section
			className="rounded-xl border border-line bg-panel px-4.5 pt-4 pb-4.5 wrap-anywhere text-soft"
			aria-label={name}
		>
			<h2 className="font-normal">{name}</h2>
			{figure === undefined ? null : (
				<p className="mt-0.5 mb-3 flex flex-wrap items-baseline gap-x-2 text-3xl leading-[1.2] font-medium tracking-[-0.03em] text-ink">
					{figure}{" "}
					{note ? <small className="text-sm tracking-normal text-soft">{note}</small> : null}
				</p>
			)}
			{children}
		</section>
	);
}

// The colour is the project's.
export function CostCard({ tries, colour }: { tries: Try[]; colour: string }) {
	const { usd: known, unknown } = totalCost(tries);
	const amount = unknown > 0 ? `At least ${usd(known)}` : usd(known);
	const notes = [
		tries.some(isRunning) ? "so far" : "",
		tries.length > 1 ? `over ${tries.length} tries` : "",
	];

	return (
		<Card
			name="Cost"
			figure={known === 0 && unknown > 0 ? "Unknown" : amount}
			note={notes.filter(Boolean).join(" ")}
		>
			<StepSplit tries={tries} colour={colour} />
		</Card>
	);
}

// The steps are parts of one cost, so they are tints of one colour.
export function StepSplit({ tries, colour }: { tries: Try[]; colour: string }) {
	const costs = costBy(tries, (step) => step.stage).filter((cost) => cost.usd + cost.unknown > 0);
	const tint = (index: number) =>
		`color-mix(in oklab, var(--${colour}) ${Math.max(20, 100 - index * 20)}%, var(--ui-background))`;

	return (
		<>
			<div className="mb-3 flex h-3.5 gap-0.5" aria-hidden="true">
				{costs.map((cost, index) =>
					cost.usd === 0 ? null : (
						// The width and the tint are data, not state.
						<span
							key={cost.key}
							className="min-w-1.25 basis-0 rounded-[4px]"
							style={{ flexGrow: cost.usd * 100, background: tint(index) }}
						/>
					),
				)}
			</div>
			<ul className="flex flex-wrap gap-x-4.5 gap-y-1 text-sm">
				{costs.map((cost, index) => (
					<li key={cost.key} className="flex items-center gap-1.75">
						<span
							className="size-2.25 flex-none rounded-[3px]"
							style={{ background: tint(index) }}
							aria-hidden="true"
						/>
						{stageName(cost.key)} <span className="flex-none text-ink">{amountText(cost)}</span>
					</li>
				))}
			</ul>
		</>
	);
}

type RiskCardProps = { estimate: NonNullable<TryDetail["estimate"]> };

// The factory names a kind of risk, such as login or data loss, and not how high it is.
export function RiskCard({ estimate: { points, pointsWhy, risk, riskWhy } }: RiskCardProps) {
	const size = points === 1 ? "1 point" : `${points ?? "no"} points`;

	return (
		<Card name="Risk" figure={risk === null ? "Not given" : capitalised(risk)}>
			{riskWhy === null ? null : <p>{riskWhy}</p>}
			<p className="mt-2">
				<strong className="font-[550] text-ink">{capitalised(size)}</strong>
				{pointsWhy === null ? null : `: ${pointsWhy}`}
			</p>
		</Card>
	);
}

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
