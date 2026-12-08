const openers = new WeakMap();

function groupToggleOf(node) {
	const group = node.closest && node.closest("[data-header-action-group]");
	return group ? group.querySelector(".header-action-group-toggle") : null;
}

function takesFocus(node) {
	if (!node || node === document.body || typeof node.focus !== "function") return false;
	if (!document.contains(node)) return false;
	node.focus({ preventScroll: true });
	return document.activeElement === node;
}

export function rememberOpener(dialog, opener) {
	if (!dialog) return;
	const node = opener || document.activeElement;
	if (!node || node === document.body) {
		openers.delete(dialog);
		return;
	}
	openers.set(dialog, [node, groupToggleOf(node)]);
}

export function handFocusBack(dialog) {
	if (!dialog || dialog.dataset.focusBackReady === "true") return dialog;
	dialog.dataset.focusBackReady = "true";
	dialog.addEventListener("close", () => {
		const chain = openers.get(dialog);
		openers.delete(dialog);
		if (chain) chain.some(takesFocus);
	});
	return dialog;
}
