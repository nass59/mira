import type { Sent } from "@mira/contract/api";
import { createContext, type ReactNode, use, useState } from "react";

// What you write to one question, and how sending it went.
export type Draft = {
	// The core knows a second try to send it by this.
	id: string;
	text: string;
	status: "writing" | "sending" | Sent["outcome"];
};

type Drafts = {
	// By the try that asks.
	drafts: ReadonlyMap<string, Draft>;
	onDraft: (tryId: string, draft: Draft) => void;
};

const DraftsContext = createContext<Drafts>({ drafts: new Map(), onDraft: () => {} });

// Keeps them while you look at another task, until Mira quits.
export function KeepDrafts({ children }: { children: ReactNode }) {
	const [drafts, setDrafts] = useState<Drafts["drafts"]>(new Map());

	const onDraft = (tryId: string, draft: Draft) =>
		setDrafts((others) => new Map(others).set(tryId, draft));

	return <DraftsContext value={{ drafts, onDraft }}>{children}</DraftsContext>;
}

export const useDrafts = () => use(DraftsContext);
