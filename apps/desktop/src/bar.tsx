// Stands for a text to come. As tall as a line of the text around it, so nothing moves when that comes.
export function Bar({ className }: { className: string }) {
	return (
		<span
			className={`inline-block max-w-full rounded-sm bg-hover motion-safe:animate-pulse ${className}`}
		>
			&nbsp;
		</span>
	);
}
