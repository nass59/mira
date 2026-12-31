import type { Try } from "@mira/contract/api";
import { costBy, totalCost } from "@mira/core/costs";
import { DAYS_SHOWN } from "@mira/core/periods";
import { type Day, costDays, recentOf, ticksOf } from "./cost-days.ts";
import { count, dayName, isSameDay, projectName, usd } from "./format.ts";
import { Swatch } from "./swatch.tsx";
import { Card, StepSplit } from "./task-cards.tsx";
import { amountText } from "./task-view.ts";

type Props = { tries: Try[]; colours: ReadonlyMap<string, string>; now: number };

// Every number here is about the last days, except the total since the start.
export function Costs({ tries, colours, now }: Props) {
	if (tries.length === 0) {
		return (
			<p className="px-5 py-7 text-center text-soft">
				Tasks appear here once the factory starts them.
			</p>
		);
	}

	const recent = recentOf(tries, now);
	const days = costDays(recent, now);
	const projects = costBy(recent, (_, { project }) => project);
	const total = totalCost(recent);
	const ever = totalCost(tries);

	return (
		<article className="mx-auto grid w-full max-w-[780px] grid-cols-1 gap-3.5">
			<header className="mb-3.5">
				<h1 className="text-base font-normal tracking-normal text-soft">
					Spent in the last {DAYS_SHOWN} days
				</h1>
				<p className="text-[54px] leading-[1.1] font-medium tracking-[-0.04em]">
					{total.usd > 0 && total.unknown > 0 ? (
						<small className="text-lg tracking-normal text-soft">at least </small>
					) : null}
					{total.usd === 0 && total.unknown > 0 ? "Unknown" : usd(total.usd)}
				</p>
				{ever.usd === total.usd && ever.unknown === total.unknown ? null : (
					<p className="text-soft">{amountText(ever)} since the first task</p>
				)}
				{ever.unknown === 0 ? null : <p className="text-soft">{unloggedText(ever.unknown)}</p>}
			</header>
			<Card name="By day">
				<Chart days={days} colours={colours} now={now} />
				<ul className="flex flex-wrap gap-x-4.5 gap-y-1 text-sm">
					{projects.map((cost) => (
						<li key={cost.key} className="flex items-center gap-1.75">
							<Swatch colour={colours.get(cost.key) ?? "project-other"} />
							{projectName(cost.key)} <span className="flex-none text-ink">{amountText(cost)}</span>
						</li>
					))}
				</ul>
			</Card>
			<Card name="By step">
				<div className="pt-2.5">
					<StepSplit tries={recent} colour="ui-foreground" />
				</div>
			</Card>
			<Table days={days} projects={projects.map(({ key }) => key)} now={now} />
		</article>
	);
}

export const unloggedText = (steps: number) =>
	`The cost of ${steps === 1 ? "1 step" : `${steps} steps`} was never logged.`;

type ChartProps = { days: Day[]; colours: ReadonlyMap<string, string>; now: number };

function Chart({ days, colours, now }: ChartProps) {
	const ticks = ticksOf(Math.max(...days.map(({ total }) => total.usd)));
	const top = ticks.at(-1) ?? 1;

	return (
		<div className="relative mt-4 mb-3.5">
			<div
				className="absolute inset-x-0 top-0 flex h-55 flex-col-reverse justify-between text-xs"
				aria-hidden="true"
			>
				{ticks.map((tick) => (
					<span
						key={tick}
						className="flex h-0 items-center gap-2 after:flex-1 after:border-t after:border-line"
					>
						<span className="min-w-7">${count(tick)}</span>
					</span>
				))}
			</div>
			<ol
				className="relative ml-9 grid auto-cols-fr grid-flow-col"
				// Past the longest amount beside it.
				style={{ marginInlineStart: `max(36px, ${count(top).length + 2}ch)` }}
			>
				{days.map((day, index) => (
					<Column
						key={day.day}
						day={day}
						top={top}
						colours={colours}
						now={now}
						// Its details would leave the card on the right.
						isLate={index >= days.length / 2}
					/>
				))}
			</ol>
		</div>
	);
}

type ColumnProps = Omit<ChartProps, "days"> & { day: Day; top: number; isLate: boolean };

function Column({ day: { day, total, parts }, top, colours, now, isLate }: ColumnProps) {
	const name = dayName(day, now);
	const spoken = parts.map((part) => `${projectName(part.key)} ${amountText(part)}`);

	return (
		<li>
			<div
				role="img"
				// Its details show on focus, as on hover.
				tabIndex={0}
				className="group relative grid grid-cols-1 justify-items-center gap-1 rounded-sm hover:bg-hover"
				aria-label={[`${name}: ${amountText(total)}`, ...spoken].join(", ")}
			>
				<div className="flex h-55 w-[min(24px,70%)] flex-col-reverse gap-0.5">
					{parts
						.filter((part) => part.usd > 0)
						.map((part) => (
							// The height and the project's colour are data, not state.
							<span
								key={part.key}
								className="min-h-0.5 last:rounded-t-[4px]"
								style={{
									blockSize: `${(part.usd / top) * 100}%`,
									background: `var(--${colours.get(part.key) ?? "project-other"})`,
								}}
							/>
						))}
				</div>
				<span className="justify-self-center-safe text-xs whitespace-nowrap">
					{isSameDay(day, now) ? "Today" : new Date(day).getDate()}
				</span>
				<div
					className={`pointer-events-none absolute top-0 z-1 hidden w-max max-w-80 gap-1 wrap-anywhere rounded-lg border border-line bg-raised px-3.25 py-2.5 text-sm group-hover:grid group-focus-visible:grid ${isLate ? "right-[calc(50%+20px)]" : "left-[calc(50%+20px)]"}`}
				>
					<strong className="font-semibold text-ink">{name}</strong>
					{parts.map((part) => (
						<span key={part.key} className="flex items-center gap-1.75">
							<Swatch colour={colours.get(part.key) ?? "project-other"} />
							{projectName(part.key)}
							<span className="ml-auto pl-3 text-ink">{amountText(part)}</span>
						</span>
					))}
					<span className="flex justify-between gap-4.5">
						Total <strong className="font-semibold text-ink">{amountText(total)}</strong>
					</span>
				</div>
			</div>
		</li>
	);
}

type TableProps = { days: Day[]; projects: string[]; now: number };

const CELL = "border-b border-line px-2 py-1.5 text-end font-normal first:text-start";

function Table({ days, projects, now }: TableProps) {
	return (
		<details>
			<summary className="flex gap-2 rounded-md px-2 py-2.5 text-sm text-soft before:content-['›'] hover:bg-hover [details[open]>&]:before:rotate-90">
				The days as a table
			</summary>
			<div className="overflow-x-auto">
				<table className="w-full text-sm whitespace-nowrap">
					<thead className="text-soft">
						<tr>
							<th scope="col" className={CELL}>
								Day
							</th>
							{projects.map((project) => (
								<th key={project} scope="col" className={CELL}>
									{projectName(project)}
								</th>
							))}
							<th scope="col" className={CELL}>
								Total
							</th>
						</tr>
					</thead>
					<tbody>
						{[...days].reverse().map(({ day, total, parts }) => (
							<tr key={day}>
								<th scope="row" className={CELL}>
									{dayName(day, now)}
								</th>
								{projects.map((project) => {
									const part = parts.find(({ key }) => key === project);

									return (
										<td key={project} className={CELL}>
											{part === undefined ? "–" : amountText(part)}
										</td>
									);
								})}
								<td className={CELL}>{amountText(total)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</details>
	);
}
