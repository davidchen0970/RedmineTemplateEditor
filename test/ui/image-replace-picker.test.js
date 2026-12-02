// The recovery for a preview image the browser cannot fetch: it must say so in words and take the
// click that supplies the file -- in the preview panel and in the add-block help dialog alike, which is
// why the listeners sit on the document (image-replace-picker.js).
//
// The failure is produced here by dispatching "error": jsdom never fetches, so this file drives exactly
// the branch a real 404 drives in a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const { w, errors } = makeDom('<div id="preview" class="redmine-preview"></div>');
const { setupImageReplacePicker } = await import("../../src/ui/dialogs/image-replace-picker.js");
const { registerPreviewImage } = await import("../../src/textile/preview.js");
const { t } = await import("../../src/i18n.js");

const panel = () => w.document.getElementById("preview");
let renders = 0;
const teardown = setupImageReplacePicker(() => {
	renders++;
});

function image(name, src) {
	const img = w.document.createElement("img");
	img.className = "preview-image";
	img.dataset.previewName = name;
	img.setAttribute("src", src);
	panel().appendChild(img);
	return img;
}
const fail = (img) => img.dispatchEvent(new w.Event("error"));
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));

test("a picture that cannot be loaded says so in words, beside the frame it belongs to", () => {
	const img = image("board-photo.png", "board-photo.png");
	fail(img);
	assert.ok(img.classList.contains("preview-image-pick"), "still the clickable image the panel already had");
	const hint = img.nextElementSibling;
	assert.ok(hint, "a label appears next to it");
	assert.equal(hint.tagName, "BUTTON", "focusable, so a keyboard reader reaches the recovery too");
	assert.equal(hint.className, "preview-image-pick-hint");
	assert.equal(hint.textContent, t("image.pickHint"), "words, not a broken-image icon");
	assert.equal(hint.dataset.previewName, "board-photo.png", "and it knows which picture it is asking for");
});

// One file input serves every failed picture; asking twice is asking for the same thing twice.
test("one failed picture asks once, however many times the browser reports it", () => {
	const img = image("again.png", "again.png");
	fail(img);
	fail(img);
	const hints = panel().querySelectorAll('.preview-image-pick-hint[data-preview-name="again.png"]');
	assert.equal(hints.length, 1);
});

test("clicking the words opens the same picker the image opened", () => {
	const img = image("pick-me.png", "pick-me.png");
	fail(img);
	let asked = 0;
	const original = w.HTMLInputElement.prototype.click;
	Object.defineProperty(w.HTMLInputElement.prototype, "click", {
		configurable: true,
		value() {
			if (this.type === "file") asked++;
		},
	});
	click(img.nextElementSibling);
	click(img);
	Object.defineProperty(w.HTMLInputElement.prototype, "click", { configurable: true, value: original });
	assert.equal(asked, 2, "the image and its label are both the way in");
});

// The case that mattered: a name that does resolve must be left alone. Deciding inside the renderer is
// how a picture that exists got thrown away.
test("a picture that loads is nobody's business", () => {
	registerPreviewImage("real.png", "data:image/png;base64,AAA");
	const img = image("real.png", "data:image/png;base64,AAA");
	assert.equal(img.nextElementSibling, null, "no label is added while it is fine");
	img.dispatchEvent(new w.Event("load"));
	assert.equal(img.classList.contains("preview-image-pick"), false);
});

test("teardown removes the file input it added", () => {
	const before = w.document.querySelectorAll('input[type="file"]').length;
	teardown();
	assert.ok(w.document.querySelectorAll('input[type="file"]').length < before, "the picker cleans up after itself");
	assert.deepEqual(errors, [], "no listener threw while any of this ran");
});
