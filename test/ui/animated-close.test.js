import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";
import { DIALOG_LEAVE_SETTLE_MS } from "../../src/ui/motion/timing.js";

const MARKUP = `
	<dialog id="d" open>
		<form method="dialog" id="f"><button id="go" type="submit">go</button></form>
		<p id="inner">inside the dialog</p>
	</dialog>
	<form id="outside" method="get"></form>
	<form id="orphan" method="dialog"></form>`;

async function setup({ markup = MARKUP, install = true, reducedMotion = false, animated = true } = {}) {
	const { w, counts } = makeDom(markup);
	if (reducedMotion) {
		Object.defineProperty(w, "matchMedia", {
			configurable: true,
			value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
		});
	}
	const { closeDialog, setupAnimatedDialogClose } = await import("../../src/ui/dialogs/animated-close.js");
	if (install) setupAnimatedDialogClose(w.document);
	const dialog = w.document.getElementById("d");
	if (animated) {
		dialog.getAnimations = () => [];
	}
	return {
		w,
		counts,
		dialog,
		closeDialog,
		isOpen: () => dialog.hasAttribute("open"),
		isClosing: () => dialog.classList.contains("closing"),
		exitEnded: (target = dialog) => target.dispatchEvent(new w.Event("animationend", { bubbles: true })),
		wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	};
}

const dispatch = (w, node, name) => {
	const event = new w.Event(name, { bubbles: true, cancelable: true });
	node.dispatchEvent(event);
	return event;
};

test("a dialog is kept on screen for its exit animation and closed when that is over", async () => {
	const { closeDialog, dialog, counts, isOpen, isClosing, exitEnded } = await setup();

	closeDialog(dialog);

	assert.equal(isClosing(), true, "the class the stylesheet runs the exit keyframes off is on it");
	assert.equal(isOpen(), true, "and it is still open while they play");
	assert.equal(counts.closed, 0, "the close waits for the animation, or there would be nothing to see");

	exitEnded();

	assert.equal(counts.closed, 1, "and lands the moment it is over");
	assert.equal(isOpen(), false);
	assert.equal(isClosing(), false, "the class goes back off, so the next opening animates in again");
});

test("an animation from inside the dialog is not the dialog finishing its exit", async () => {
	const { w, closeDialog, dialog, counts, isOpen, exitEnded } = await setup();

	closeDialog(dialog);
	exitEnded(w.document.getElementById("inner"));

	assert.equal(counts.closed, 0, "a child's animation ending is not the exit");
	assert.equal(isOpen(), true, "the dialog is still on its way out");

	exitEnded();
	assert.equal(counts.closed, 1, "its own animation is");
});

test("asking twice while it is leaving closes it once", async () => {
	const { closeDialog, dialog, counts, exitEnded } = await setup();

	closeDialog(dialog);
	closeDialog(dialog);
	exitEnded();
	closeDialog(dialog);

	assert.equal(counts.closed, 1, "one exit, however often it was asked for");
});

test("a dialog that is already closed is not closed again", async () => {
	const { w, closeDialog, counts } = await setup({ markup: '<dialog id="d"><p id="inner">x</p></dialog>' });

	closeDialog(w.document.getElementById("d"));

	assert.equal(counts.closed, 0, "nothing to animate, nothing to close");
});

test("an engine that runs no CSS animation closes in the same breath", async () => {
	const { closeDialog, dialog, counts, isOpen, isClosing } = await setup({ animated: false });

	closeDialog(dialog);

	assert.equal(counts.closed, 1, "waiting for an animation that can never arrive only delays the close");
	assert.equal(isOpen(), false);
	assert.equal(isClosing(), false, "and no exit class is left behind");
});

test("a reader who asked for no motion is not held by one", async () => {
	const { closeDialog, dialog, counts, isClosing } = await setup({ reducedMotion: true });

	closeDialog(dialog);

	assert.equal(counts.closed, 1, "the dialog is gone at once");
	assert.equal(isClosing(), false, "and no exit animation was started");
});

test("a dialog whose exit never starts still closes", async () => {
	const { closeDialog, dialog, counts, isOpen, wait } = await setup();

	closeDialog(dialog);
	assert.equal(isOpen(), true, "the animationend that was expected does not come");

	await wait(DIALOG_LEAVE_SETTLE_MS + 50);

	assert.equal(counts.closed, 1, "the deadline closes it rather than leave it on screen");
	assert.equal(isOpen(), false);
	assert.equal(dialog.classList.contains("closing"), false, "and cleans up after the animation that never ran");
});

test("Escape plays the same exit as the buttons do", async () => {
	const { w, dialog, counts, isOpen, isClosing } = await setup();

	const escape = dispatch(w, dialog, "cancel");

	assert.equal(escape.defaultPrevented, true, "the browser is stopped from hiding it in this frame");
	assert.equal(isClosing(), true, "and the dialog leaves the way a button makes it leave");
	assert.equal(counts.closed, 0);
	assert.equal(isOpen(), true);

	w.document.getElementById("d").dispatchEvent(new w.Event("animationend", { bubbles: true }));
	assert.equal(counts.closed, 1, "once the exit has been seen");
});

test("Escape is only taken over where the setup was installed", async () => {
	const { w, dialog, counts, isOpen } = await setup({ install: false });

	const escape = dispatch(w, dialog, "cancel");

	assert.equal(escape.defaultPrevented, false, "nobody interfered with the browser's own close");
	assert.equal(counts.closed, 0);
	assert.equal(isOpen(), true);
});

test("a form that closes its dialog by submitting animates on the way out", async () => {
	const { w, dialog, counts, isOpen, isClosing } = await setup();

	const submit = dispatch(w, w.document.getElementById("f"), "submit");

	assert.equal(submit.defaultPrevented, true, "the browser's own close is taken over");
	assert.equal(isClosing(), true);
	assert.equal(counts.closed, 0);
	assert.equal(isOpen(), true);

	dialog.dispatchEvent(new w.Event("animationend", { bubbles: true }));
	assert.equal(counts.closed, 1);
});

test("a dialog that dismisses itself while confirming is not made to leave twice", async () => {
	const { w, dialog, counts, closeDialog } = await setup();
	const form = w.document.getElementById("f");
	form.onsubmit = () => closeDialog(dialog);

	const submit = dispatch(w, form, "submit");

	assert.equal(submit.defaultPrevented, true, "the browser's close is taken over either way");
	assert.equal(dialog.classList.contains("closing"), true, "one exit, whichever of the two asked for it");

	dialog.dispatchEvent(new w.Event("animationend", { bubbles: true }));
	assert.equal(counts.closed, 1, "and exactly one close when it is over");
});

test("a form that is nobody's dialog is left alone", async () => {
	const { w, counts, isOpen } = await setup();

	const submit = dispatch(w, w.document.getElementById("outside"), "submit");

	assert.equal(submit.defaultPrevented, false, "an ordinary form submits as it always did");
	assert.equal(isOpen(), true, "and no dialog is dismissed on the way past");
	assert.equal(counts.closed, 0);
});

test("a method=dialog form with no dialog around it still submits", async () => {
	const { w, counts, isOpen } = await setup();

	const submit = dispatch(w, w.document.getElementById("orphan"), "submit");

	assert.equal(submit.defaultPrevented, false);
	assert.equal(counts.closed, 0);
	assert.equal(isOpen(), true);
});

test("a dialog opened again mid-exit is not closed by the exit it no longer wants", async () => {
	const { w, closeDialog, dialog, counts, isOpen, isClosing } = await setup();

	closeDialog(dialog);
	assert.equal(isClosing(), true, "it is on its way out");

	const reopened = new w.Event("toggle", { bubbles: true });
	reopened.newState = "open";
	dialog.dispatchEvent(reopened);

	assert.equal(isClosing(), false, "the half-finished exit is dropped, or it would style the new opening");

	dispatch(w, dialog, "animationend");

	assert.equal(counts.closed, 0, "and the animation event that belonged to it closes nothing");
	assert.equal(isOpen(), true, "the reader is left looking at the dialog they just asked for");
});
