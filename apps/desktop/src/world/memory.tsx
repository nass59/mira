import { moment as momentText } from "../format.ts";
import { type Replay, type Span, startOf } from "./replay.ts";

export const BUTTON =
	"rounded-md border border-line bg-panel px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-ink hover:bg-hover disabled:text-soft aria-pressed:border-work aria-pressed:bg-work-wash aria-pressed:text-work";

type Props = { replay: Replay; spans: Span[]; colours: ReadonlyMap<string, string>; now: number };

// Any moment of the last 24 hours, with a bar for each try that ran.
export function Memory({ replay, spans, colours, now }: Props) {
	const { moment } = replay;
	// The hours before the first try would only take room.
	const from = startOf(spans, now);
	const percent = (time: number) => `${(time / (now - from)) * 100}%`;

	return (
		<div className="flex items-center gap-3">
			{/* As wide with each of its words, so the track keeps its length. */}
			<button
				type="button"
				className={`${BUTTON} min-w-34`}
				onClick={replay.toggle}
				disabled={spans.length === 0}
			>
				{buttonText(replay)}
			</button>
			<div className="relative h-7 flex-1">
				<div aria-hidden="true">
					{lanesOf(spans).map(({ id, project, start, end, mergedAt, lane }) => (
						<div key={id}>
							{end < start ? null : (
								<span
									className="absolute h-1.25 min-w-0.75 rounded-full"
									style={{
										background: `var(--${colours.get(project) ?? "project-other"})`,
										insetInlineStart: percent(start - from),
										inlineSize: percent(end - start),
										insetBlockStart: 3 + lane * 7,
									}}
								/>
							)}
							{mergedAt === null ? null : (
								<span
									className="absolute bottom-0 -ms-0.75 size-1.5 rounded-full bg-ok"
									style={{ insetInlineStart: percent(mergedAt - from) }}
								/>
							)}
						</div>
					))}
				</div>
				<input
					type="range"
					className={TRACK}
					aria-label="Moment of the last 24 hours"
					aria-valuetext={momentText(new Date(moment ?? now).toISOString(), now)}
					min={from}
					max={now}
					step={1_000}
					value={moment ?? now}
					onChange={(event) => replay.goTo(Number(event.target.value))}
				/>
			</div>
			<button type="button" className={BUTTON} aria-pressed={moment === null} onClick={replay.live}>
				Live
			</button>
		</div>
	);
}

// Only its line shows, over the bars.
const TRACK =
	"absolute inset-0 m-0 size-full cursor-ew-resize appearance-none bg-transparent [&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:w-0.75 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-sm [&::-webkit-slider-thumb]:bg-ink";

function buttonText({ moment, isPlaying }: Replay): string {
	if (isPlaying) {
		return "Pause";
	}

	return moment === null ? "Replay 24 hours" : "Play on";
}

const LANES = 3;

// Tries that ran at the same time lie above each other. Beyond three they share the last lane.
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
