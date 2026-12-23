import type { CSSProperties, ReactNode } from "react";

// The World's camera, and the solids drawn with it. x runs right along the line, y comes towards you, z goes up.
const ANGLE = (28 * Math.PI) / 180;
const TILT = 0.545;
const UP = 0.839;

const ALONG = Math.cos(ANGLE);
const ASIDE = Math.sin(ANGLE);

export type Point = readonly [x: number, y: number, z: number];

export const project = ([x, y, z]: Point): [number, number] => [
	round(x * ALONG - y * ASIDE),
	round((x * ASIDE + y * ALONG) * TILT - z * UP),
];

const round = (value: number) => Math.round(value * 100) / 100;

export function placeAt(...point: Point): string {
	return `translate(${project(point).join(" ")})`;
}

const through = (points: readonly Point[]) =>
	`M${points.map((point) => project(point).join(" ")).join("L")}`;

// Safe: React passes custom properties through, but its type does not list them.
export const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;

// Every solid inside takes its three tones from this one colour, a variable in world.css.
export function Tint({ of, children }: { of: string; children: ReactNode }) {
	return <g style={vars({ "--c": `var(--${of})` })}>{children}</g>;
}

export function Face({ kind, points }: { kind: string; points: readonly Point[] }) {
	return <path className={kind} d={`${through(points)}Z`} />;
}

export function Line({ kind, points }: { kind: string; points: readonly Point[] }) {
	return <path className={kind} d={through(points)} />;
}

type BoxProps = { at: Point; size: readonly [w: number, d: number, h: number] };

// A solid shows its top, its front and its right side.
export function Box({ at: [x, y, z], size: [w, d, h] }: BoxProps) {
	const [right, front, top] = [x + w, y + d, z + h];

	return (
		<>
			<Face
				kind="top"
				points={[
					[x, y, top],
					[right, y, top],
					[right, front, top],
					[x, front, top],
				]}
			/>
			<Face
				kind="front"
				points={[
					[x, front, z],
					[right, front, z],
					[right, front, top],
					[x, front, top],
				]}
			/>
			<Face
				kind="side"
				points={[
					[right, y, z],
					[right, front, z],
					[right, front, top],
					[right, y, top],
				]}
			/>
		</>
	);
}

export function Drum({ at, r, h }: { at: Point; r: number; h: number }) {
	const [cx, low] = project(at);
	const high = low - h * UP;
	const ry = r * TILT;
	const base = `A${r} ${ry} 0 0 0 ${cx + r} ${low}V${high}Z`;

	return (
		<>
			<path className="front" d={`M${cx - r} ${high}V${low}${base}`} />
			<path className="shade" d={`M${cx + r * 0.35} ${high}V${low + ry * 0.93}${base}`} />
			<ellipse className="top" cx={cx} cy={high} rx={r} ry={ry} />
		</>
	);
}

export function Cone({ at, r, h }: { at: Point; r: number; h: number }) {
	const [cx, low] = project(at);
	const tip = low - h * UP;
	const curve = `A${r} ${r * TILT} 0 0 1`;

	return (
		<>
			<path
				className="front"
				d={`M${cx - r} ${low}L${cx} ${tip}L${cx + r} ${low}${curve} ${cx - r} ${low}Z`}
			/>
			<path
				className="shade"
				d={`M${cx} ${tip}L${cx + r} ${low}${curve} ${cx + r * 0.1} ${low + r * 0.54}Z`}
			/>
		</>
	);
}

export function Dot({ kind, at, r }: { kind: string; at: Point; r: number }) {
	const [cx, cy] = project(at);

	return <circle className={kind} cx={cx} cy={cy} r={r} />;
}

type PaneProps = { kind: string; at: Point; w: number; h: number };

// A flat rectangle on a wall, or on anything else that faces you.
export function Pane({ kind, at: [x, y, z], w, h }: PaneProps) {
	return (
		<Face
			kind={kind}
			points={[
				[x, y, z],
				[x + w, y, z],
				[x + w, y, z + h],
				[x, y, z + h],
			]}
		/>
	);
}

export const facing = (at: Point) =>
	`matrix(${ALONG} ${ASIDE * TILT} 0 ${UP} ${project(at).join(" ")})`;

type PaintProps = {
	kind: string;
	at: Point;
	size?: number;
	centred?: boolean;
	children: ReactNode;
};

// Words painted on what faces you.
export function Paint({ kind, at, size, centred = false, children }: PaintProps) {
	return (
		<text
			className={kind}
			transform={facing(at)}
			fontSize={size}
			textAnchor={centred ? "middle" : undefined}
		>
			{children}
		</text>
	);
}
