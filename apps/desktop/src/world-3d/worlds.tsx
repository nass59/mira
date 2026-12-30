import type { Handshake } from "@mira/contract/handshake";
import { type ComponentProps, useState } from "react";
import { World } from "../world/world.tsx";
import { BUTTON, World3D } from "./world-3d.tsx";

type Props = {
	core: Handshake | undefined;
	// Only of the projects shown, for the old World.
	shown: ComponentProps<typeof World>["snapshot"];
} & Omit<ComponentProps<typeof World3D>, "children">;

// The new World stands beside the old one until it is complete (#165), and this Mac remembers which one you chose.
export function Worlds({ core, shown, ...others }: Props) {
	const [is3D, setIs3D] = useState(() => localStorage.getItem("world") === "3d");

	function choose(next: boolean) {
		localStorage.setItem("world", next ? "3d" : "island");
		setIs3D(next);
	}

	return is3D ? (
		<World3D {...others}>
			<button type="button" className={BUTTON} onClick={() => choose(false)}>
				Back to the island
			</button>
		</World3D>
	) : (
		<World
			core={core}
			snapshot={shown}
			colours={others.colours}
			now={others.now}
			onOpen={others.onOpen}
		>
			<button type="button" onClick={() => choose(true)}>
				Try it in 3D
			</button>
		</World>
	);
}
