import { useLayoutEffect, useRef, useState } from "react";
import { Box, Dot, Face, Line, Paint, placeAt, project, Tint, vars } from "./iso.tsx";
import { BELT, CRATE, CRATE_HEIGHT, RETURN, type Spot, spotIn } from "./map.ts";
import { press } from "./press.ts";
import { type Crate as CrateView, PIECES } from "./scene.ts";

type Props = {
	crate: CrateView;
	// A variable in world.css.
	colour: string;
	// A replay goes too fast for slow rides.
	isHurried: boolean;
	onOpen: () => void;
};

export function Crate({ crate, colour, isHurried, onOpen }: Props) {
	const { place, spot, issue, pieces, seal, isOpen, label } = crate;
	const node = useRef<SVGGElement>(null);
	const [isParty, setParty] = useState(false);

	useRide(node, crate, isHurried, () => setParty(true));

	return (
		<g
			ref={node}
			className="crate"
			data-place={place}
			data-open={isOpen}
			data-seal={seal ?? undefined}
			transform={placeAt(spot.x, spot.y, spot.z)}
			style={vars({ "--c": `var(--${colour})` })}
			aria-label={label}
			{...press(onOpen)}
		>
			{place === "you" ? <Flag /> : null}
			<Box at={[0, 0, 0]} size={[CRATE, CRATE, CRATE_HEIGHT]} />
			{isOpen ? <Inside pieces={pieces} /> : <Tape />}
			<Line
				kind="seam"
				points={[
					[0, CRATE, 13.5],
					[CRATE, CRATE, 13.5],
					[CRATE, 0, 13.5],
				]}
			/>
			{seal === null ? null : <Seal isOk={seal === "ok"} />}
			<Paint kind="number" at={[CRATE / 2, CRATE, 4]} size={8.5} centred>
				#{issue}
			</Paint>
			{isParty ? <Confetti onEnd={() => setParty(false)} /> : null}
		</g>
	);
}

// Off the bench, along the belt, onto the next place. What review sends back takes the belt in front.
function useRide(
	ref: React.RefObject<SVGGElement | null>,
	{ place, spot: { x, y, z }, isBack }: CrateView,
	isHurried: boolean,
	onMerged: () => void,
) {
	// A task that starts comes out of Up next.
	const last = useRef(place === "triage" ? { place: "queue", spot: spotIn("queue", 0) } : null);

	useLayoutEffect(() => {
		const from = last.current;
		const node = ref.current;

		last.current = { place, spot: { x, y, z } };

		if (from === null || node === null || prefersStill()) {
			return;
		}

		if (from.spot.x === x && from.spot.y === y && from.spot.z === z) {
			return;
		}

		const { keyframes, time } = rideOf(from.spot, { x, y, z }, isBack);
		const duration = isHurried ? Math.min(900, time) : time;
		// A ride cut short goes on from where the crate is.
		const { e, f } = new DOMMatrix(getComputedStyle(node).transform);
		const start = node.getAnimations().length > 0 ? `translate(${e}px, ${f}px)` : undefined;
		const [first, ...others] = keyframes;

		for (const animation of node.getAnimations()) {
			animation.cancel();
		}

		const ride = node.animate(
			[{ ...first, transform: start ?? first?.transform ?? "none" }, ...others],
			{
				duration,
				easing: "ease-in-out",
			},
		);

		rollBelt(node, isBack ? "back" : "on", duration);

		if (place === "truck" && from.place !== "truck") {
			// Cancelled by the next ride: no party then.
			ride.finished.then(onMerged, () => {});
		}
		// Only a new place starts a ride; the pace is the one at that time.
	}, [ref, place, x, y, z]);
}

const prefersStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function rideOf(from: Spot, to: Spot, isBack: boolean) {
	const lane = isBack ? { y: RETURN.y - 2, z: RETURN.z } : { y: BELT.y + 2, z: BELT.z };
	const stops = [from, { x: from.x, ...lane }, { x: to.x, ...lane }, to];
	const lengths = stops.map((stop, index) => {
		const before = stops[index - 1] ?? stop;

		return Math.hypot(stop.x - before.x, stop.y - before.y, stop.z - before.z);
	});
	const total = lengths.reduce((sum, length) => sum + length, 0);
	let soFar = 0;

	return {
		time: Math.min(2_200, 500 + total * 5),
		keyframes: stops.map((stop, index) => {
			const [left, top] = project([stop.x, stop.y, stop.z]);

			soFar += lengths[index] ?? 0;

			return {
				transform: `translate(${left}px, ${top}px)`,
				offset: total === 0 ? index / 3 : Math.min(1, soFar / total),
			};
		}),
	};
}

// The belt belongs to the island, which React draws once.
function rollBelt(crate: SVGGElement, way: "on" | "back", duration: number) {
	const travel = "translate(var(--dx), var(--dy))";

	crate.ownerSVGElement
		?.querySelector(`.belt[data-way="${way}"] .arrows`)
		?.animate([{ transform: "none" }, { transform: travel }], {
			duration: 700,
			iterations: Math.ceil(duration / 700),
		});
}

function Flag() {
	return (
		<>
			<Line
				kind="arm"
				points={[
					[4, 4, 18],
					[4, 4, 42],
				]}
			/>
			<Face
				kind="cloth"
				points={[
					[4, 4, 42],
					[18, 4, 38],
					[4, 4, 33],
				]}
			/>
		</>
	);
}

function Tape() {
	const top = CRATE_HEIGHT;

	return (
		<Face
			kind="tape"
			points={[
				[8, 0, top],
				[14, 0, top],
				[14, CRATE, top],
				[8, CRATE, top],
			]}
		/>
	);
}

const PAINTS = ["paper", "piece", "wood"];

function Inside({ pieces }: { pieces: number }) {
	const top = CRATE_HEIGHT;
	const rim = CRATE - 2;

	return (
		<>
			<Face
				kind="inside"
				points={[
					[2, 2, top],
					[rim, 2, top],
					[rim, rim, top],
					[2, rim, top],
				]}
			/>
			{Array.from({ length: PIECES }, (_, piece) => (
				<g key={piece} className="piece" data-in={piece < pieces}>
					<Tint of={PAINTS[piece % 3] ?? "paper"}>
						<Box
							at={[3 + (piece % 3) * 5.6, 4 + Math.floor(piece / 3) * 7.5, 15]}
							size={[4.8, 6, 6 + ((piece * 2) % 5)]}
						/>
					</Tint>
				</g>
			))}
			<Face
				kind="top"
				points={[
					[0, rim, top],
					[CRATE, rim, top],
					[CRATE, CRATE, top],
					[0, CRATE, top],
				]}
			/>
		</>
	);
}

function Seal({ isOk }: { isOk: boolean }) {
	return (
		<>
			<Dot kind="seal" at={[CRATE, 11, 7]} r={4} />
			<g transform={placeAt(CRATE, 11, 7)}>
				<path
					className="mark"
					d={isOk ? "M-2 .1L-.6 1.7L2.1-1.6" : "M-1.6-1.6L1.6 1.6M1.6-1.6L-1.6 1.6"}
				/>
			</g>
		</>
	);
}

const PAPERS = 22;

function Confetti({ onEnd }: { onEnd: () => void }) {
	const [x, y] = project([CRATE / 2, CRATE / 2, CRATE]);

	return (
		<g className="confetti" transform={`translate(${x} ${y})`}>
			{Array.from({ length: PAPERS }, (_, paper) => {
				const angle = (paper / PAPERS) * 2 * Math.PI;
				const reach = 26 + (paper % 4) * 11;

				return (
					<rect
						key={paper}
						width={3.4}
						height={2.2}
						onAnimationEnd={paper === 0 ? onEnd : undefined}
						style={vars({
							"--tx": `${Math.round(Math.cos(angle) * reach)}px`,
							"--ty": `${Math.round(Math.sin(angle) * reach * 0.6 - 26)}px`,
							"--c": `var(--${["ok", "gold", "project-1", "project-2"][paper % 4]})`,
						})}
					/>
				);
			})}
		</g>
	);
}
