import type { ReactNode } from "react";

type Props = { isAlert?: boolean; children: ReactNode };

export function Notice({ isAlert = false, children }: Props) {
	return (
		<p
			className="rounded-sm bg-warn-wash px-3.5 py-2.5 font-[550] text-warn"
			role={isAlert ? "alert" : undefined}
		>
			{children}
		</p>
	);
}
