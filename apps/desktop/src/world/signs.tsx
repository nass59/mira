import { memo } from "react";
import { usd } from "../format.ts";
import { stageName } from "../task-view.ts";
import { Drum, placeAt, project, Tint } from "./iso.tsx";
import { DEPTH, EDGE, type PlaceName, ROBOT, type Rooms, TRUCK, WALL, YARD, YOU } from "./map.ts";
import { press } from "./press.ts";
import type { Scene, Worker } from "./scene.ts";

// One or two words over a robot.
export function Bubble({ worker: { bench, mood, says } }: { worker: Worker }) {
	const half = says.length * 2.9 + 8;
	const side = half - 8;

	return (
		<g transform={placeAt(bench + ROBOT[0], ROBOT[1], 54)}>
			<g className="say" data-mood={mood}>
				<path
					d={`M${5 - half} -17h${2 * half - 10}a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h${-side}l-3 4-3-4h${-side}a5 5 0 0 1-5-5v-5a5 5 0 0 1 5-5z`}
				/>
				<text y={-5.8} textAnchor="middle">
					{says}
				</text>
			</g>
		</g>
	);
}

const COIN_USD = 0.5;
const PILE = 10;
const MAX_COINS = 60;

type CoinsProps = { x: number; amount: number };

// What a room spent: 50 cents a coin, $5 a pile. The sign below has the exact amount.
export const Coins = memo(function Coins({ x, amount }: CoinsProps) {
	const count = Math.min(MAX_COINS, Math.round(amount / COIN_USD));
	const piles = Math.ceil(count / PILE);

	return (
		<g className="coins">
			<Tint of="gold">
				{Array.from({ length: count }, (_, coin) => {
					const pile = Math.floor(coin / PILE) - (piles - 1) / 2;

					return (
						<g key={coin} className="coin">
							<Drum at={[x + pile * 15, DEPTH + 22, YARD + (coin % PILE) * 2.1]} r={6} h={2} />
						</g>
					);
				})}
			</Tint>
		</g>
	);
});

// The ground's edge falls to the right, so each name ends under its place instead of starting there.
const namesOf = (rooms: Rooms): { place: PlaceName; x: number; text: string }[] => [
	{ place: "queue", x: 74, text: "Up next" },
	...rooms.map(({ name, x, w }) => ({ place: name, x: x + w / 2 + 44, text: stageName(name) })),
	{ place: "you", x: YOU.x + 112, text: "Waiting for you" },
	{ place: "truck", x: TRUCK.x + 100, text: "Merged" },
];

type SignsProps = {
	scene: Scene;
	isPast: boolean;
	onLook: (place: PlaceName) => void;
};

// Each place's name brings the camera there.
export function Signs({ scene: { rooms, crates, costs }, isPast, onLook }: SignsProps) {
	const countIn = (place: PlaceName) => crates.filter((crate) => crate.place === place).length;

	function valueOf(place: PlaceName): string {
		switch (place) {
			case "queue":
				// GitHub only says what is labelled now.
				return isPast ? "–" : `${countIn(place)}`;
			case "you":
			case "truck":
				return `${countIn(place)}`;
			default:
				return usd(costs[place]);
		}
	}

	return namesOf(rooms).map(({ place, x, text }) => {
		const [left, top] = project([x, EDGE, -26]);
		const width = text.length * 6.3 + 12;

		return (
			<g
				key={place}
				className="place"
				data-asks={place === "you" && countIn(place) > 0}
				transform={`translate(${left} ${top + 15})`}
				aria-label={`${text}, ${valueOf(place)}. Look closer`}
				{...press(() => onLook(place))}
			>
				<g className="sign-post" textAnchor="end">
					<rect x={6 - width} y={-12} width={width} height={32} rx={6} />
					<text>{text}</text>
					<text className="value" y={15}>
						{valueOf(place)}
					</text>
				</g>
			</g>
		);
	});
}

// After dark, rooms without work go dark and the others keep a warm light.
export function Night({ rooms, lit }: { rooms: Rooms; lit: ReadonlySet<PlaceName> }) {
	return (
		<g className="night">
			{rooms.map(({ name, x, w }) => {
				const [cx, cy] = project([x + w / 2, 40, 20]);
				const corners = [
					[x, 0, WALL],
					[x + w, 0, WALL],
					[x + w, 0, 0],
					[x + w, 94, 0],
					[x, 94, 0],
					[x, 0, 0],
				] as const;

				return lit.has(name) ? (
					<ellipse
						key={name}
						className="pool"
						fill="url(#pool)"
						cx={cx}
						cy={cy}
						rx={w * 0.62}
						ry={w * 0.3 + 26}
					/>
				) : (
					<path
						key={name}
						className="dark"
						d={`M${corners.map((corner) => project(corner).join(" ")).join("L")}Z`}
					/>
				);
			})}
		</g>
	);
}
