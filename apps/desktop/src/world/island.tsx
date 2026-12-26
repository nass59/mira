import { memo } from "react";
import { stageName } from "../task-view.ts";
import {
	Box,
	Cone,
	Dot,
	Drum,
	Face,
	Line,
	Paint,
	Pane,
	placeAt,
	type Point,
	project,
	Tint,
	vars,
} from "./iso.tsx";
import {
	ARCHITECT,
	BELT,
	DEPTH,
	EDGE,
	END,
	IMPLEMENT,
	RETURN,
	REVIEW,
	type Rooms,
	SHIP,
	START,
	TRIAGE,
	TRUCK,
	WALL,
	YARD,
	YOU,
} from "./map.ts";

// What never changes on the island. Drawn once, back to front.
const steps = (from: number, to: number, by: number) =>
	Array.from({ length: Math.max(0, Math.ceil((to - from) / by)) }, (_, index) => from + index * by);

export const Ground = memo(function Ground() {
	return (
		<>
			<Tint of="earth">
				<Box at={[-14, -8, -26]} size={[966, EDGE + 8, 14]} />
			</Tint>
			<Tint of="grass">
				<Box at={[-14, -8, -12]} size={[966, EDGE + 8, 6]} />
			</Tint>
			<Tint of="path">
				<Face
					kind="front"
					points={[
						[-14, 20, YARD],
						[START, 20, YARD],
						[START, 134, YARD],
						[-14, 134, YARD],
					]}
				/>
				<Face
					kind="front"
					points={[
						[END, 14, YARD],
						[952, 14, YARD],
						[952, 156, YARD],
						[END, 156, YARD],
					]}
				/>
			</Tint>
			<Line
				kind="road"
				points={[
					[TRUCK.x - 14, 128, YARD],
					[948, 128, YARD],
				]}
			/>
			<Tint of="metal">
				<Drum at={[214, -16, 60]} r={8} h={58} />
				<Drum at={[214, -16, 116]} r={9.5} h={5} />
			</Tint>
			<g className="smoke">
				{[0, 1, 2].map((puff) => (
					<Dot key={puff} kind="puff" at={[214, -16, 124]} r={6} />
				))}
			</g>
			<Tint of="floor">
				<Box at={[START, -6, -6]} size={[END - START, DEPTH + 6, 6]} />
			</Tint>
		</>
	);
});

export const Walls = memo(function Walls({ rooms }: { rooms: Rooms }) {
	return (
		<>
			{steps(START + 21, END, 21).map((x) => (
				<Line
					key={x}
					kind="seam"
					points={[
						[x, 0, 0],
						[x, DEPTH, 0],
					]}
				/>
			))}
			{steps(24, DEPTH, 24).map((y) => (
				<Line
					key={y}
					kind="seam"
					points={[
						[START, y, 0],
						[END, y, 0],
					]}
				/>
			))}
			<Tint of="wall">
				<Box at={[START, -6, 0]} size={[END - START, 6, WALL]} />
			</Tint>
			<Line
				kind="trim"
				points={[
					[START, 0, 5],
					[END, 0, 5],
				]}
			/>
			<Line
				kind="trim"
				points={[
					[START, 0, WALL - 5],
					[END, 0, WALL - 5],
				]}
			/>
			{rooms.map(({ name, x, w }) => (
				<g key={name}>
					<Tint of="sign">
						<Pane kind="front" at={[x + 8, 0, 68]} w={w - 16} h={18} />
					</Tint>
					<Paint kind="sign-name" at={[x + 14, 0, 73.5]} size={w < 100 ? 8 : 11}>
						{stageName(name)}
					</Paint>
				</g>
			))}
			<TriageWall />
			{rooms.some(({ name }) => name === "architect") ? <ArchitectWall /> : <ToolWall />}
			<ScreenWall />
			<ReviewWall />
			<ShipWall />
			{rooms.slice(1).map(({ name, x }) => (
				<g key={name}>
					<Tint of="wall">
						<Box at={[x - 2, 0, 0]} size={[4, 34, 62]} />
					</Tint>
					<Line
						kind="trim"
						points={[
							[x - 2, 34, 56],
							[x + 2, 34, 56],
						]}
					/>
				</g>
			))}
		</>
	);
});

// What hangs on each wall says what the room is for: files, a plan, tools, a checklist, parcels.
function TriageWall() {
	const { x } = TRIAGE;

	return (
		<>
			<Tint of="metal">
				<Box at={[x + 12, 0, 40]} size={[46, 7, 2]} />
			</Tint>
			{["project-1", "sign", "project-2", "sign", "project-3", "metal"].map((colour, index) => (
				<Tint key={index} of={colour}>
					<Box at={[x + 15 + index * 6, 0, 42]} size={[4.5, 6, 12 + (index % 3) * 2]} />
				</Tint>
			))}
			<Tint of="paper">
				<Pane kind="front" at={[x + 68, 0, 27]} w={46} h={35} />
			</Tint>
		</>
	);
}

const TOOLS = [
	[20, 38, 3, 19],
	[16.5, 53, 10, 5],
	[34, 36, 3, 14],
	[32.5, 48, 6, 9],
	[48, 36, 18, 3],
	[50, 40, 4, 16],
] as const;

// The plan of a small house, with its measure along the bottom.
const PLAN: readonly (readonly [x: number, z: number])[][] = [
	[
		[8, 36],
		[8, 50],
		[20, 58],
		[32, 50],
		[32, 36],
		[8, 36],
	],
	[
		[17, 36],
		[17, 44],
		[23, 44],
		[23, 36],
	],
	[
		[8, 32],
		[32, 32],
	],
];

function ArchitectWall() {
	const x = ARCHITECT.x + 13;

	return (
		<>
			<Tint of="blueprint">
				<Pane kind="front" at={[x, 0, 28]} w={40} h={34} />
			</Tint>
			{PLAN.map((points, index) => (
				<Line
					key={index}
					kind="plan"
					points={points.map(([left, z]) => [x + left, 0, z] as const)}
				/>
			))}
		</>
	);
}

function ToolWall() {
	const { x } = IMPLEMENT;

	return (
		<>
			<Tint of="board">
				<Pane kind="front" at={[x + 12, 0, 28]} w={62} h={34} />
			</Tint>
			{steps(0, 24, 1).map((peg) => (
				<Dot
					key={peg}
					kind="peg"
					at={[x + 18 + (peg % 8) * 7, 0, 34 + Math.floor(peg / 8) * 11]}
					r={0.7}
				/>
			))}
			<Tint of="metal">
				{TOOLS.map(([left, z, w, h]) => (
					<Pane key={left} kind="front" at={[x + left, 0, z]} w={w} h={h} />
				))}
			</Tint>
		</>
	);
}

// Where it hangs, Implement has a wall with and without an architect next door.
function ScreenWall() {
	const { x } = IMPLEMENT;

	return (
		<>
			<Tint of="sign">
				<Pane kind="front" at={[x + 92, 0, 26]} w={76} h={36} />
			</Tint>
			<Pane kind="glass" at={[x + 95, 0, 29]} w={70} h={30} />
		</>
	);
}

function ReviewWall() {
	const { x } = REVIEW;

	return (
		<>
			<Tint of="paper">
				<Pane kind="front" at={[x + 12, 0, 28]} w={38} h={34} />
			</Tint>
			{[54, 47, 40, 33].map((z) => (
				<g key={z}>
					<Line
						kind="tick"
						points={[
							[x + 16, 0, z],
							[x + 18, 0, z - 2],
							[x + 21, 0, z + 3],
						]}
					/>
					<Line
						kind="rule"
						points={[
							[x + 25, 0, z],
							[x + 42, 0, z],
						]}
					/>
				</g>
			))}
			<Tint of="sign">
				<Pane kind="front" at={[x + 57, 0, 26]} w={63} h={38} />
			</Tint>
			<Pane kind="glass" at={[x + 60, 0, 29]} w={57} h={32} />
		</>
	);
}

function ShipWall() {
	const { x } = SHIP;

	return (
		<>
			<Tint of="metal">
				<Box at={[x + 20, 0, 40]} size={[46, 7, 2]} />
			</Tint>
			<Tint of="wood">
				<Box at={[x + 24, 0, 42]} size={[12, 6, 9]} />
				<Box at={[x + 38, 0, 42]} size={[10, 6, 13]} />
			</Tint>
			<Tint of="sign">
				<Box at={[x + 51, 0, 42]} size={[11, 6, 7]} />
			</Tint>
		</>
	);
}

export const Yard = memo(function Yard() {
	const { x, y, w, d } = TRUCK;
	const wheels = [x + 18, x + 72, x + 108];

	return (
		<>
			{[30, 88].flatMap((front) =>
				[0, 9, 18, 27].map((plank) => (
					<Tint key={front + plank} of="wood">
						<Box at={[18, front + plank, YARD]} size={[58, 6, 4]} />
					</Tint>
				)),
			)}
			<Face
				kind="shadow"
				points={[
					[x - 2, y + 6, YARD],
					[x + 124, y + 6, YARD],
					[x + 124, y + d + 6, YARD],
					[x - 2, y + d + 6, YARD],
				]}
			/>
			{wheels.map((wheel) => (
				<g key={wheel} transform={placeAt(wheel, y + d + 1, 1)}>
					<ellipse className="tyre" rx={6.8} ry={6.9} />
					<ellipse className="hub" rx={2.9} ry={3} />
				</g>
			))}
			<Tint of="metal">
				<Box at={[x, y, 6]} size={[w + 30, d, 4]} />
			</Tint>
			<Tint of="wood">
				<Box at={[x, y, 10]} size={[w, d, 4]} />
			</Tint>
			{[1, 2, 3].map((plank) => (
				<Line
					key={plank}
					kind="seam"
					points={[
						[x, y + plank * 11.5, 14],
						[x + w, y + plank * 11.5, 14],
					]}
				/>
			))}
		</>
	);
});

export const Cab = memo(function Cab() {
	const x = TRUCK.x + TRUCK.w + 3;
	const back = TRUCK.y;
	const front = back + TRUCK.d;
	const nose = x + 28;
	const light = (y: number): Point[] => [
		[nose, y, 12],
		[nose, y + 7, 12],
		[nose, y + 7, 16],
		[nose, y, 16],
	];

	return (
		<>
			<Tint of="ok">
				<Box at={[x, back, 8]} size={[28, TRUCK.d, 34]} />
			</Tint>
			<Pane kind="glass" at={[x + 6, front, 25]} w={16} h={12} />
			<Face
				kind="glass"
				points={[
					[nose, back + 5, 24],
					[nose, front - 5, 24],
					[nose, front - 5, 38],
					[nose, back + 5, 38],
				]}
			/>
			<Face kind="light" points={light(back + 4)} />
			<Face kind="light" points={light(front - 11)} />
			<Line
				kind="seam"
				points={[
					[x, front, 22],
					[nose, front, 22],
				]}
			/>
		</>
	);
});

type BeltProps = { lane: typeof BELT; from: number; to: number; way: 1 | -1 };

const GAP = 62;

// Its arrows travel one gap and start again, so the last one keeps a gap free ahead of it.
const Belt = memo(function Belt({ lane: { y, d, z }, from, to, way }: BeltProps) {
	const arrows = way === 1 ? steps(from + 20, to - 72, GAP) : steps(from + 80, to - 10, GAP);
	const [dx, dy] = project([GAP * way, 0, 0]);
	const travel = vars({ "--dx": `${dx}px`, "--dy": `${dy}px` });

	return (
		<g className="belt" data-way={way === 1 ? "on" : "back"} style={travel}>
			<Tint of="metal">
				{steps(from + 6, to, 60).map((x) => (
					<Box key={x} at={[x, y + d - 4, 0]} size={[4, 3, z - 4]} />
				))}
			</Tint>
			<Tint of="belt">
				<Box at={[from, y, z - 4]} size={[to - from, d, 4]} />
			</Tint>
			{steps(from + 8, to, 8).map((x) => (
				<Line
					key={x}
					kind="roller"
					points={[
						[x, y + 2, z],
						[x, y + d - 2, z],
					]}
				/>
			))}
			<g className="arrows">
				{arrows.map((x) => (
					<Line
						key={x}
						kind="arrow"
						points={[
							[x, y + d / 2 - 4, z],
							[x + 5 * way, y + d / 2, z],
							[x, y + d / 2 + 4, z],
						]}
					/>
				))}
			</g>
		</g>
	);
});

// The long one leads through the rooms, the short one brings back what review refused.
export function Belts() {
	return (
		<>
			<Belt lane={BELT} from={84} to={YOU.x - 4} way={1} />
			<Belt lane={RETURN} from={262} to={520} way={-1} />
		</>
	);
}

type TreeProps = { x: number; y: number; size?: number };

function Tree({ x, y, size = 1 }: TreeProps) {
	return (
		<>
			<Tint of="wood">
				<Drum at={[x, y, YARD]} r={2.2 * size} h={8 * size} />
			</Tint>
			<Tint of="leaf">
				<Cone at={[x, y, size]} r={11 * size} h={20 * size} />
				<Cone at={[x, y, 10 * size]} r={9 * size} h={18 * size} />
				<Cone at={[x, y, 19 * size]} r={6.5 * size} h={16 * size} />
			</Tint>
		</>
	);
}

function Lamppost({ x, y }: { x: number; y: number }) {
	const [cx, cy] = project([x, y, 34]);

	return (
		<>
			<circle className="halo" fill="url(#halo)" cx={cx} cy={cy} r={42} />
			<Tint of="metal">
				<Drum at={[x, y, YARD]} r={1.3} h={40} />
			</Tint>
			<Tint of="glow">
				<Drum at={[x, y, 32]} r={3.4} h={5} />
			</Tint>
		</>
	);
}

export const BackGarden = memo(function BackGarden() {
	return (
		<>
			<Tree x={-2} y={6} size={0.8} />
			<Tree x={936} y={4} />
		</>
	);
});

export const FrontGarden = memo(function FrontGarden() {
	return (
		<>
			<Tree x={18} y={176} />
			<Tree x={44} y={196} size={0.8} />
			<Lamppost x={92} y={200} />
			<Lamppost x={690} y={200} />
			<Tree x={724} y={196} size={0.9} />
			<Tree x={906} y={192} />
			<Tree x={934} y={178} size={0.75} />
		</>
	);
});
