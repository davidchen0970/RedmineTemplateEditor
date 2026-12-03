import { DIALOG_LEAVE_SETTLE_MS } from "../motion/timing.js";

const CLOSING_CLASS = "closing";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const leaving = new WeakMap();

const viewOf = (dialog) => dialog.ownerDocument?.defaultView ?? globalThis;

function prefersReducedMotion(dialog) {
	const view = viewOf(dialog);
	return typeof view.matchMedia === "function" && view.matchMedia(REDUCED_MOTION).matches;
}

function canAnimate(dialog) {
	return typeof dialog.getAnimations === "function" && !prefersReducedMotion(dialog);
}

function isDialog(node) {
	return !!node && node.tagName === "DIALOG";
}

function stopLeaving(dialog) {
	const stop = leaving.get(dialog);
	if (!stop) return;
	leaving.delete(dialog);
	stop();
}

export function closeDialog(dialog) {
	if (!isDialog(dialog) || !dialog.open || leaving.has(dialog)) return;
	if (!canAnimate(dialog)) {
		dialog.close();
		return;
	}

	let timer = 0;

	function forget() {
		clearTimeout(timer);
		dialog.removeEventListener("animationend", onEnd);
		dialog.classList.remove(CLOSING_CLASS);
	}

	function finish() {
		leaving.delete(dialog);
		forget();
		if (dialog.open) dialog.close();
	}

	function onEnd(event) {
		if (event.target === dialog) finish();
	}

	dialog.classList.add(CLOSING_CLASS);
	leaving.set(dialog, forget);
	dialog.addEventListener("animationend", onEnd);
	timer = setTimeout(finish, DIALOG_LEAVE_SETTLE_MS);
}

export function setupAnimatedDialogClose(root = document) {
	root.addEventListener(
		"cancel",
		(event) => {
			if (!isDialog(event.target)) return;
			event.preventDefault();
			closeDialog(event.target);
		},
		true,
	);

	root.addEventListener("submit", (event) => {
		const form = event.target;
		if (!form || form.method !== "dialog") return;
		const dialog = form.closest && form.closest("dialog");
		if (!dialog) return;
		event.preventDefault();
		closeDialog(dialog);
	});

	root.addEventListener(
		"toggle",
		(event) => {
			if (event.newState === "open") stopLeaving(event.target);
		},
		true,
	);

	return root;
}
