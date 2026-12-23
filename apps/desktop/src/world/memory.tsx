import { moment as momentText } from "../format.ts";
import { vars } from "./iso.tsx";
import { type Replay, type Span, startOf } from "./replay.ts";

type Props = { replay: Replay; spans: Span[]; colours: ReadonlyMap<string, string>; now: number };

// Any moment of the last 24 hours, with a bar for each task that ran.
export function Memory({ replay, spans, colours, now }: Props) {
	const { moment } = replay;
	// The hours before the first task would only take room.
	const from = startOf(spans, now);
	const percent = (time: number) => `${(time / (now - from)) * 100}%`;

	return (
		<div className="memory">
			<button type="button" onClick={replay.toggle} disabled={spans.length === 0}>
				{buttonText(replay)}
			</button>
			<div className="track">
				<div aria-hidden="true">
					{lanesOf(spans).map(({ id, project, start, end, mergedAt, lane }) => (
						<div key={id}>
							{end < start ? null : (
								<span
									className="ran"
									style={vars({
										"--c": `var(--${colours.get(project)})`,
										"--from": percent(start - from),
										"--long": percent(end - start),
										"--lane": lane,
									})}
								/>
							)}
							{mergedAt === null ? null : (
								<span className="merged" style={vars({ "--from": percent(mergedAt - from) })} />
							)}
						</div>
					))}
				</div>
				<input
					type="range"
					aria-label="Moment of the last 24 hours"
					aria-valuetext={momentText(new Date(moment ?? now).toISOString(), now)}
					min={from}
					max={now}
					step={1_000}
					value={moment ?? now}
					onChange={(event) => replay.goTo(Number(event.target.value))}
				/>
			</div>
			<button type="button" aria-pressed={moment === null} onClick={replay.live}>
				Live
			</button>
		</div>
	);
}

function buttonText({ moment, isPlaying }: Replay): string {
	if (isPlaying) {
		return "Pause";
	}

	return moment === null ? "Replay 24 hours" : "Play on";
}

const LANES = 3;

// Tasks that ran at the same time lie above each other. Beyond three they share the last lane.
export function lanesOf(spans: Span[]): (Span & { lane: number })[] {
	const until: number[] = [];

	return [...spans]
		.sort((a, b) => a.start - b.start)
		.map((span) => {
			const free = until.findIndex((end) => end < span.start);
			const lane = Math.min(LANES - 1, free === -1 ? until.length : free);

			until[lane] = Math.max(until[lane] ?? 0, span.end);

			return { ...span, lane };
		});
}
