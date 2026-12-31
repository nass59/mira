import { createContext, use } from "react";

type SingleKeys = { isOn: boolean; onChange: (isOn: boolean) => void };

// Whether keys such as M act by themselves. Someone who speaks to their Mac, or whose hand slips, can turn them off.
export const SingleKeysContext = createContext<SingleKeys>({ isOn: true, onChange: () => {} });

// What a button with such a shortcut listens to and says. Nothing while they are off.
export function useSingleKey(key: string) {
	const { isOn } = use(SingleKeysContext);
	const name = key.toUpperCase();

	return isOn ? { key, hint: { "aria-keyshortcuts": name, title: name } } : { key: null, hint: {} };
}
