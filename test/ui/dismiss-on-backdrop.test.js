import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const MARKUP = `<dialog id="d" open><p id="inner">body of the dialog</p></dialog>`;

const open = (w) => w.document.getElementById("d").hasAttribute("open");

test("a click on the backdrop area closes the dialog", async () => {
	const { w, counts } = makeDom(MARKUP);
	const { dismissOnBackdrop } = await import("../../src/ui/dialogs/dismiss-on-backdrop.js");
	const dialog = w.document.getElementById("d");
	dismissOnBackdrop(dialog);

	dialog.dispatchEvent(new w.Event("click", { bubbles: false }));

	assert.equal(counts.closed, 1);
	assert.equal(open(w), false, "the shim removes the open attribute, which is what the browser does");
});

test("a click inside the dialog leaves it open", async () => {
	const { w, counts } = makeDom(MARKUP);
	const { dismissOnBackdrop } = await import("../../src/ui/dialogs/dismiss-on-backdrop.js");
	const dialog = w.document.getElementById("d");
	dismissOnBackdrop(dialog);

	w.document.getElementById("inner").dispatchEvent(new w.Event("click", { bubbles: true }));

	assert.equal(counts.closed, 0, "a bubbling click from a child is not the backdrop");
	assert.equal(open(w), true);
});

test("the beforeClose hook runs, and runs before the dialog goes away", async () => {
	const { w } = makeDom(MARKUP);
	const { dismissOnBackdrop } = await import("../../src/ui/dialogs/dismiss-on-backdrop.js");
	const dialog = w.document.getElementById("d");
	const order = [];
	dismissOnBackdrop(dialog, () => {
		order.push("beforeClose");
		order.push(open(w) ? "still open" : "already closed");
	});

	dialog.dispatchEvent(new w.Event("click"));

	assert.deepEqual(order, ["beforeClose", "still open"], "the hook is the place to undo what the dialog changed");
});

test("a dialog with no hook still dismisses", async () => {
	const { w, counts } = makeDom(MARKUP);
	const { dismissOnBackdrop } = await import("../../src/ui/dialogs/dismiss-on-backdrop.js");
	dismissOnBackdrop(w.document.getElementById("d"));
	w.document.getElementById("d").dispatchEvent(new w.Event("click"));
	assert.equal(counts.closed, 1);
});

test("the dialog is handed back so a caller can keep wiring it", async () => {
	const { w } = makeDom(MARKUP);
	const { dismissOnBackdrop } = await import("../../src/ui/dialogs/dismiss-on-backdrop.js");
	const dialog = w.document.getElementById("d");
	assert.equal(dismissOnBackdrop(dialog), dialog);
});

test("each wired dialog watches its own backdrop only", async () => {
	const { w, counts } = makeDom(`${MARKUP}<dialog id="e" open></dialog>`);
	const { dismissOnBackdrop } = await import("../../src/ui/dialogs/dismiss-on-backdrop.js");
	const first = w.document.getElementById("d");
	const second = w.document.getElementById("e");
	dismissOnBackdrop(first);
	dismissOnBackdrop(second);

	second.dispatchEvent(new w.Event("click"));

	assert.equal(counts.closed, 1);
	assert.equal(open(w), true, "the other dialog is untouched");
	assert.equal(second.hasAttribute("open"), false);
});
