export const usd = (amount: number) => `$${amount.toFixed(2)}`;

export const clock = (at: string | number) =>
	new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export const isSameDay = (a: string | number, b: string | number) =>
	new Date(a).toDateString() === new Date(b).toDateString();

// 58s, 14m, 1h 5m
export function duration(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	const minutes = Math.floor(seconds / 60);

	if (minutes === 0) {
		return `${seconds}s`;
	}

	return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export const projectName = (project: string) => project.split("/").at(-1) ?? project;
