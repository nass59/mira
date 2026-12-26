import { type RefObject, useLayoutEffect, useRef } from "react";
import { project } from "./iso.tsx";
import { type PlaceName, type Rooms, TRUCK, YOU } from "./map.ts";

type View = { x: number; y: number; w: number; h: number };

const WHOLE: View = { x: -134, y: -134, w: 1040, h: 556 };
export const WHOLE_VIEW_BOX = `${WHOLE.x} ${WHOLE.y} ${WHOLE.w} ${WHOLE.h}`;

// Tall enough for the walls and the robots' words.
const MIN_HEIGHT = 190;

type Aim = { x: number; y: number; w: number };

// Undefined for a room that is no longer there, such as after another project is chosen.
function aimAt(rooms: Rooms, place: PlaceName): Aim | undefined {
	switch (place) {
		case "queue":
			return { x: 50, y: 70, w: 230 };
		case "you":
			return { x: YOU.x + 60, y: 80, w: 280 };
		case "truck":
			return { x: TRUCK.x + 62, y: 80, w: 280 };
		default: {
			const room = rooms.find(({ name }) => name === place);

			return room && { x: room.x + room.w / 2, y: 36, w: room.w * 1.15 + 60 };
		}
	}
}

export function viewOf(rooms: Rooms, place: PlaceName | null, ratio: number): View {
	const aim = place === null ? undefined : aimAt(rooms, place);

	if (aim === undefined) {
		return WHOLE;
	}

	const { x, y, w } = aim;
	const [cx, cy] = project([x, y, 34]);
	const height = Math.max(MIN_HEIGHT, w * ratio);
	const width = height / ratio;

	return { x: cx - width / 2, y: cy - height / 2, w: width, h: height };
}

// Glides to a place, or to the whole island. It writes to the SVG itself: a frame of React for each step would be slow.
export function useCamera(
	ref: RefObject<SVGSVGElement | null>,
	rooms: Rooms,
	place: PlaceName | null,
) {
	const view = useRef(WHOLE);

	useLayoutEffect(() => {
		const svg = ref.current;

		if (svg === null) {
			return;
		}

		const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
		let frame = 0;

		function glide(node: SVGSVGElement) {
			const to = viewOf(rooms, place, node.clientHeight / node.clientWidth || 0.5);
			const next = isStill ? to : stepTo(view.current, to);

			view.current = next;
			show(node, next);
			frame = next === to ? 0 : requestAnimationFrame(() => glide(node));
		}

		const resized = new ResizeObserver(() => {
			cancelAnimationFrame(frame);
			glide(svg);
		});

		// Calls back once at the start too.
		resized.observe(svg);

		return () => {
			resized.disconnect();
			cancelAnimationFrame(frame);
		};
	}, [ref, rooms, place]);
}

function stepTo(from: View, to: View): View {
	const near = (["x", "y", "w", "h"] as const).every((key) => Math.abs(to[key] - from[key]) < 0.2);
	const step = (key: keyof View) => from[key] + (to[key] - from[key]) * 0.11;

	return near ? to : { x: step("x"), y: step("y"), w: step("w"), h: step("h") };
}

function show(svg: SVGSVGElement, { x, y, w, h }: View) {
	svg.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);

	// Words keep about their size on screen, however close the camera or small the window.
	const size = 0.98 / Math.min(svg.clientWidth / w, svg.clientHeight / h);

	svg.style.setProperty("--say", `${Math.min(1.15, size * 1.15)}`);
	svg.style.setProperty("--label", `${Math.min(1.35, size)}`);
}
