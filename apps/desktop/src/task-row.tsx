import type { ReactNode } from "react";
import { type Tone, TONES } from "./tones.ts";

type RowProps = { label: string; tone: Tone; aside: ReactNode; children: ReactNode };

export function Row({ label, tone, aside, children }: RowProps) {
	return (
		<li className="grid grid-cols-[108px_minmax(0,1fr)_max-content] items-baseline gap-3 border-line px-4 py-2.5 not-first:border-t">
			<span className={`text-sm font-semibold ${TONES[tone]}`}>{label}</span>
			<div className="min-w-0">{children}</div>
			{aside}
		</li>
	);
}
