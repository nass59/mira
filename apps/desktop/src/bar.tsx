// The look of what is still to come.
export const TO_COME = "bg-wait motion-safe:animate-pulse";

// Stands for a text to come. As tall as a line of the text around it, so nothing moves when that comes, but drawn as tall
// as its letters, so two lines stay two.
export function Bar({ className }: { className: string }) {
	return (
		<span
			className={`relative inline-block max-w-full before:absolute before:inset-x-0 before:inset-y-[0.24em] before:rounded-[4px] before:bg-wait motion-safe:animate-pulse ${className}`}
		>
			&nbsp;
		</span>
	);
}
