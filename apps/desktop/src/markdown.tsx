import type { ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// An agent wrote the text, so it stays words: react-markdown shows HTML as text, and nothing here loads by itself.
export function Markdown({ text }: { text: string }) {
	return (
		<div className="markdown">
			<ReactMarkdown
				remarkPlugins={[remarkGfm, hideComments]}
				components={{ a: Link, img: Picture }}
			>
				{text}
			</ReactMarkdown>
		</div>
	);
}

type Node = { type: string; value?: string; children?: Node[] };

// GitHub hides them too, such as the hints of a template. One in a code block is code, so it stays.
function hideComments() {
	return function hideIn(node: Node): void {
		if (node.type === "html" && node.value !== undefined) {
			node.value = withoutComments(node.value);
		}

		node.children?.forEach(hideIn);
	};
}

// One that never ends hides the rest.
const withoutComments = (html: string) => html.replace(/<!--[\s\S]*?(?:-->|$)/g, "");

// Whether it would show nothing. Around a comment in code, the marks of the code are left.
export const isBlank = (text: string) => withoutComments(text).trim() === "";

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
