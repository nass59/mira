import type { ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// An agent wrote the text, so it stays words: react-markdown shows HTML as text, and nothing here loads by itself.
export function Markdown({ text }: { text: string }) {
	return (
		<div className="markdown">
			<ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: Link, img: Picture }}>
				{text}
			</ReactMarkdown>
		</div>
	);
}

// The shell opens any https address, for previews. An agent may only send you to github.com, so another address is
// shown, not linked.
function Link({ href = "", children }: ComponentProps<"a">) {
	if (href.startsWith("https://github.com/")) {
		return (
			<a href={href} rel="noreferrer">
				{children}
			</a>
		);
	}

	return (
		<>
			{children}
			{href === "" || href === children ? null : ` (${href})`}
		</>
	);
}

function Picture({ alt }: ComponentProps<"img">) {
	return <em>Image: {alt || "no description"}</em>;
}
