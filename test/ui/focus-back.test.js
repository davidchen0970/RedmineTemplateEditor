import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const MENU = `
	<section id="headerActions">
		<div class="header-action-group" data-header-action-group="more">
			<button class="header-action-group-toggle" type="button">更多</button>
			<div class="header-action-group-panel">
				<button id="settingsOpen" type="button">設定</button>
			</div>
		</div>
	</section>
`;

let fresh = 0;

async function setup(body = MENU) {
	const { w } = makeDom(body);
	const focusBack = await import(`../../src/ui/dialogs/focus-back.js?case=${++fresh}`);
	const dialog = w.document.createElement("dialog");
	w.document.body.appendChild(dialog);
	return { w, dialog, opener: w.document.getElementById("settingsOpen"), toggle: w.document.querySelector(".header-action-group-toggle"), ...focusBack };
}

test("a dialog leaves the caret on the row that opened it", async () => {
	const { w, dialog, opener, handFocusBack, rememberOpener } = await setup();
	handFocusBack(dialog);
	rememberOpener(dialog, opener);

	assert.notEqual(w.document.activeElement, opener, "remembering where the reader came from does not move them anywhere");

	dialog.dispatchEvent(new w.Event("close"));
	assert.equal(w.document.activeElement, opener, "the way out is the way in");
});

test("a row folded away with its menu hands the caret to the toggle that opened the menu", async () => {
	const { w, dialog, opener, toggle, handFocusBack, rememberOpener } = await setup();
	handFocusBack(dialog);
	opener.disabled = true;
	rememberOpener(dialog, opener);

	dialog.dispatchEvent(new w.Event("close"));
	assert.equal(
		w.document.activeElement,
		toggle,
		"the menu shuts itself on the way into the dialog, so by the way out the row cannot take focus: without a live element to hand it to, the page has no Tab anchor left (Safari walks nowhere)",
	);
});

test("a dialog with nobody behind it leaves the caret alone", async () => {
	const { w, dialog, toggle, handFocusBack } = await setup();
	handFocusBack(dialog);

	assert.doesNotThrow(() => dialog.dispatchEvent(new w.Event("close")));
	assert.equal(w.document.activeElement, w.document.body, "nothing was remembered, so nothing is grabbed");

	dialog.dispatchEvent(new w.Event("close"));
	assert.equal(w.document.activeElement, w.document.body);
	assert.notEqual(w.document.activeElement, toggle, "the fallback needs a row to start from");
});

test("one dialog, set up twice, still hands the caret back once", async () => {
	const { w, dialog, opener, handFocusBack, rememberOpener } = await setup();
	handFocusBack(dialog);
	handFocusBack(dialog);
	rememberOpener(dialog, opener);

	const seen = [];
	w.document.body.addEventListener("focusin", () => seen.push("focusin"));
	dialog.dispatchEvent(new w.Event("close"));

	assert.equal(w.document.activeElement, opener);
	assert.deepEqual(seen, ["focusin"], "two setups do not mean the reader is focused twice on the way out");
});

test("a row the renderers threw away still knows which menu it came from", async () => {
	const { w, dialog, opener, toggle, handFocusBack, rememberOpener } = await setup();
	handFocusBack(dialog);
	rememberOpener(dialog, opener);
	opener.remove();

	dialog.dispatchEvent(new w.Event("close"));
	assert.equal(
		w.document.activeElement,
		toggle,
		"the menu was found while the row was still on the page, so losing the row loses the reader's place too",
	);
});
