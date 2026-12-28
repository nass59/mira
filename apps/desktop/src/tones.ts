// The text colour of a state.
export const TONES = {
	work: "text-work",
	you: "text-warn",
	warn: "text-warn",
	ok: "text-ok",
	bad: "text-bad",
};

export type Tone = keyof typeof TONES;
