// Whether a key may act on it: not in a pane that a narrow window hides, nor under a dialog or a menu.
export const isReachable = (element: HTMLElement | null) =>
	element !== null &&
	element.checkVisibility() &&
	[...document.querySelectorAll('[role$="dialog"][data-open], [role="menu"][data-open]')].every(
		(popup) => popup.contains(element),
	);
