const ALL = "bg-[conic-gradient(var(--project-1)_0_33%,var(--project-2)_0_66%,var(--project-3)_0)]";

// A project's colour. Without one it stands for all projects.
export function Swatch({ colour }: { colour?: string | undefined }) {
	return (
		<span
			className={`block size-2.25 flex-none rounded-[3px] ${colour === undefined ? ALL : ""}`}
			style={colour === undefined ? undefined : { background: `var(--${colour})` }}
		/>
	);
}
