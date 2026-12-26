import { memo } from "react";
import { Box, Dot, Drum, Face, Line, Paint, Pane, placeAt, Tint } from "./iso.tsx";
import type { Boards, Mood } from "./scene.ts";
import { BENCH, IMPLEMENT, REVIEW, ROBOT, type RoomName, TRIAGE } from "./map.ts";

// Drawn around its own feet, then moved behind its bench.
export const Robot = memo(function Robot({ bench, mood }: { bench: number; mood: Mood }) {
	const [x, y, z] = ROBOT;

	return (
		<g className="robot" data-mood={mood} transform={placeAt(bench + x, y, z)}>
			<Tint of="bot">
				<Drum at={[0, 0, 0]} r={8.5} h={26} />
			</Tint>
			<path
				className="sash"
				d="M-8.5-7.6A8.5 4.63 0 0 0 8.5-7.6M-8.5-10.1A8.5 4.63 0 0 0 8.5-10.1"
			/>
			<g className="head">
				<Tint of="bot">
					<Box at={[-8, -7, 29]} size={[16, 14, 13]} />
				</Tint>
				<Pane kind="face" at={[-6.4, 7, 31.5]} w={12.8} h={8} />
				<Dot kind="eye" at={[-2.8, 7, 35.6]} r={1.5} />
				<Dot kind="eye" at={[3, 7, 35.6]} r={1.5} />
				<Line
					kind="arm"
					points={[
						[0, 0, 42],
						[0, 0, 48],
					]}
				/>
				<Dot kind="eye" at={[0, 0, 49]} r={1.8} />
			</g>
		</g>
	);
});

type DeskProps = { room: RoomName; bench: number; mood: Mood; skills: string };

// `skills` is one string, so an unchanged desk is not drawn again.
export const Desk = memo(function Desk({ room, bench: x, mood, skills }: DeskProps) {
	const { y, d, w, z } = BENCH;

	return (
		<g className="desk" data-mood={mood}>
			<Tint of="metal">
				{[y + 2, y + d - 4].flatMap((leg) =>
					[x + 2, x + w - 5].map((left) => (
						<Box key={`${left} ${leg}`} at={[left, leg, 0]} size={[3, 3, z - 3]} />
					)),
				)}
			</Tint>
			<Tint of="wood">
				<Box at={[x, y, z - 3]} size={[w, d, 3]} />
			</Tint>
			<g className="hands">
				<Line
					kind="sleeve"
					points={[
						[x + 31, 25, 22],
						[x + 31, 38, z + 2],
					]}
				/>
				<Line
					kind="sleeve"
					points={[
						[x + 47, 25, 22],
						[x + 45, 38, z + 2],
					]}
				/>
				<Dot kind="hand left" at={[x + 31, 39, z + 2]} r={2.3} />
				<Dot kind="hand" at={[x + 45, 39, z + 2]} r={2.3} />
			</g>
			<Books x={x} skills={skills} />
			<Tools room={room} x={x} />
		</g>
	);
});

const COVERS = ["sign", "ok", "bad", "work", "metal"];

// The skills its agent has, as books with their names on the spines.
function Books({ x, skills }: { x: number; skills: string }) {
	const names = skills.split(" ").filter(Boolean).slice(0, COVERS.length);

	return names.map((name, index) => (
		<g key={name}>
			<Tint of={COVERS[index] ?? "sign"}>
				<Box at={[x + 46, 35, BENCH.z + index * 3]} size={[12, 12, 2.8]} />
			</Tint>
			<Paint kind="spine" at={[x + 47, 47, BENCH.z + index * 3 + 0.6]} size={2.5}>
				{spineOf(name)}
			</Paint>
		</g>
	));
}

const SPINE = 9;

// Skills of one family start alike, so a long name keeps its last word.
export function spineOf(name: string): string {
	const short = name.length > SPINE ? (name.split(/[-:]/).at(-1) ?? name) : name;

	return short.slice(0, SPINE);
}

function Tools({ room, x }: { room: RoomName; x: number }) {
	const { z } = BENCH;

	switch (room) {
		case "triage":
			return (
				<>
					<Tint of="metal">
						<Drum at={[x + 46, 56, z]} r={3.4} h={1.4} />
						<Line
							kind="arm"
							points={[
								[x + 46, 56, z + 1],
								[x + 46, 56, z + 17],
								[x + 38, 56, z + 21],
							]}
						/>
					</Tint>
					<Tint of="sign">
						<Drum at={[x + 37, 56, z + 18]} r={4} h={3} />
					</Tint>
				</>
			);
		case "architect":
			return (
				<>
					<Tint of="blueprint">
						<Box at={[x + 30, 48, z]} size={[16, 9, 0.8]} />
					</Tint>
					<Tint of="paper">
						<Drum at={[x + 51, 54, z]} r={2.4} h={13} />
					</Tint>
				</>
			);
		case "implement":
			return (
				<>
					<Tint of="metal">
						<Box at={[x + 34, 51, z]} size={[12, 6, 1.4]} />
					</Tint>
					<Tint of="sign">
						<Box at={[x + 31, 53, z + 4]} size={[18, 2.4, 12]} />
					</Tint>
					<Pane kind="screen" at={[x + 32.4, 55.4, z + 5.4]} w={15.2} h={9.2} />
				</>
			);
		case "pr":
			return (
				<Tint of="wood">
					<Drum at={[x + 40, 54, z]} r={5} h={4} />
				</Tint>
			);
		// Its frame stands in front of the crate: see Scanner.
		case "review":
			return null;
	}
}

// Over the crates in review, with a light that sweeps while an agent reads.
export const Scanner = memo(function Scanner({ bench: x, isOn }: { bench: number; isOn: boolean }) {
	const { z } = BENCH;
	const top = z + 26;

	return (
		<g className="scanner" data-on={isOn}>
			<Face
				kind="sheet"
				points={[
					[x + 4, 59.5, z],
					[x + 29, 59.5, z],
					[x + 29, 59.5, top],
					[x + 4, 59.5, top],
				]}
			/>
			<Line
				kind="ray"
				points={[
					[x + 4, 59.5, top - 1],
					[x + 29, 59.5, top - 1],
				]}
			/>
			<Tint of="metal">
				<Box at={[x + 1, 58, z]} size={[3, 3, 26]} />
				<Box at={[x + 29, 58, z]} size={[3, 3, 26]} />
				<Box at={[x + 1, 58, top]} size={[31, 3, 3]} />
			</Tint>
		</g>
	);
});

// What agents do and said, on the walls. The text is untrusted, and only ever goes in as text.
export function WallBoards({ boards }: { boards: Boards }) {
	return (
		<>
			<Board at={[TRIAGE.x + 71, 56.5]} size={3.7} rows={boards.triage} room="triage" />
			<Board at={[IMPLEMENT.x + 98, 53]} size={4} rows={boards.implement} room="implement" />
			<Board at={[REVIEW.x + 63, 55]} size={4} rows={boards.review} room="review" />
		</>
	);
}

type BoardProps = {
	at: readonly [x: number, z: number];
	size: number;
	rows: string[];
	room: RoomName;
};

function Board({ at: [x, z], size, rows, room }: BoardProps) {
	return (
		<g className="board" data-room={room}>
			{rows.map((row, index) => (
				// Rows have no identity of their own.
				<Paint key={index} kind="words" at={[x, 0, z - index * size * 1.32]} size={size}>
					{row}
				</Paint>
			))}
		</g>
	);
}
