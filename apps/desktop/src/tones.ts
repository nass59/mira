// The text colour of a state.
export const TONES = {
	work: "text-work",
	you: "text-warn",
	warn: "text-warn",
	ok: "text-ok",
	bad: "text-bad",
	back: "text-back",
};

export type Tone = keyof typeof TONES;
