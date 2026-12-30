import type { ComponentProps } from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

// An agent wrote the text, so it stays words: react-markdown shows HTML as text, and nothing here loads by itself.
// `source` is the address of the file it comes from, for a README.
export function Markdown({ text, source }: { text: string; source?: string }) {
	return (
		<div className="markdown">
			<ReactMarkdown
				remarkPlugins={[remarkGfm, hideComments, ...(source === undefined ? [] : [hideTags])]}
				urlTransform={(url) => fullAddress(defaultUrlTransform(url), source)}
				components={{ a: Link, img: Picture }}
			>
				{text}
			</ReactMarkdown>
		</div>
	);
}

// `Link` checks where it leads. An empty one was refused.
// ponytail: one that starts with / goes to github.com's root, not the project's; resolve it if a README has some.
const fullAddress = (url: string, source: string | undefined) =>
	source === undefined || url === "" || !URL.canParse(url, source)
		? url
		: new URL(url, source).href;

type Node = { type: string; value?: string; children?: Node[] };

// GitHub hides them too, such as the hints of a template. One in a code block is code, so it stays.
const hideComments = () => changeHtml(withoutComments);

// A README is often laid out with HTML. Its words stay, and its pictures as words too.
const hideTags = () =>
	changeHtml((html) =>
		html
			.replace(/<img\b[^>]*?\balt="([^"]+)"[^>]*>/gi, "Image: $1 ")
			.replace(/<\/?[a-z][^>]*>/gi, "")
			.trim(),
	);

const changeHtml = (change: (html: string) => string) =>
	function changeIn(node: Node): void {
		if (node.type === "html" && node.value !== undefined) {
			node.value = change(node.value);
		}

		node.children?.forEach(changeIn);
	};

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
