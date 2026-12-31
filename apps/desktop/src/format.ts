// 1,234,567
export const count = (amount: number) => amount.toLocaleString("en-US");

export const usd = (amount: number) =>
	`$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const clock = (at: string | number) =>
	new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

// 16:41 today, 21 December at 16:41 before.
export function moment(at: string, now: number): string {
	if (isSameDay(at, now)) {
		return clock(at);
	}

	const day = new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

	return `${day} at ${clock(at)}`;
}

// Today, or Tue 22 December.
export function dayName(at: string, now: number): string {
	const options = { weekday: "short", day: "numeric", month: "long" } as const;

	return isSameDay(at, now) ? "Today" : new Date(at).toLocaleDateString("en-GB", options);
}

export const isSameDay = (a: string | number, b: string | number) =>
	new Date(a).toDateString() === new Date(b).toDateString();

// 58s, 14m, 1h 5m, 2d 4h
export function duration(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	const minutes = Math.floor(seconds / 60);

	if (minutes === 0) {
		return `${seconds}s`;
	}

	if (minutes < 60) {
		return `${minutes}m`;
	}

	const hours = Math.floor(minutes / 60);

	return hours < 24 ? `${hours}h ${minutes % 60}m` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

export const projectName = (project: string) => project.split("/").at(-1) ?? project;
