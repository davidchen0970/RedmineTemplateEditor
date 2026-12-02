// The anchored popup's geometry rules, asserted rather than eyeballed: below the anchor when there
// is room, flipped above when the bottom of its box is close, clamped inside that box (the viewport
// on a page, the dialog when opened from one), and re-anchored on scroll because a popup hanging
// outside its owner does not move with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const { w, errors } = makeDom();
const { createAnchoredPopup } = await import("../../src/ui/dom/anchored-popup.js");

// jsdom reports every rect as 0×0, so measurements are fed in explicitly: the module reads the
// anchor's and the popup's boxes, and this decides what each one "measures".
const rects = new WeakMap();
w.Element.prototype.getBoundingClientRect = function rect() {
	return { x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0, ...(rects.get(this) || {}) };
};

function size(el, { width = 200, height = 100 }) {
	// The popup's own getBoundingClientRect is deliberately NOT given: the module reads the
	// layout box (offsetWidth/offsetHeight), so this harness leaves the rendered rect at 0×0 and
	// any code that still measured it would mis-anchor visibly in the tests below.
	Object.defineProperty(el, "offsetWidth", { configurable: true, value: width });
	Object.defineProperty(el, "offsetHeight", { configurable: true, value: height });
}

function viewport(height, width = 1000) {
	Object.defineProperty(w, "innerHeight", { configurable: true, value: height });
	Object.defineProperty(w, "innerWidth", { configurable: true, value: width });
}

// A dialog the popup can be mounted in, and asked to stay inside of.
function dialogAt({ top = 100, left = 50, width = 400, height = 600 } = {}) {
	const box = w.document.createElement("dialog");
	w.document.body.appendChild(box);
	rects.set(box, { top, left, bottom: top + height, right: left + width, width, height });
	return box;
}

function anchorAt(top, { left = 100, height = 24, in: parent } = {}) {
	const anchor = w.document.createElement("button");
	(parent || w.document.body).appendChild(anchor);
	rects.set(anchor, { top, left, bottom: top + height, right: left + 60, width: 60, height });
	return anchor;
}

function popup(options = {}) {
	const created = createAnchoredPopup({ className: "test-popup", ...options });
	size(created.element(), { width: 200, height: 100 });
	return created;
}

test("the popup node is created once, on first use", () => {
	const first = createAnchoredPopup({ className: "one-popup" });
	assert.equal(first.current, null, "nothing is mounted before element() is asked for");
	size(first.element(), { width: 200, height: 100 });
	assert.equal(first.element(), first.current, "the same node comes back");
	first.element();
	assert.equal(w.document.querySelectorAll(".one-popup").length, 1, "not appended twice");
});

test("hide before any show is a no-op", () => {
	const box = popup();
	box.hide();
	assert.equal(box.current.hidden, true, "it is still there, just closed");
	assert.equal(box.anchorElement, null);
});

test("it opens below the anchor when the viewport has room", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(100);
	box.show(anchor);
	assert.equal(box.current.hidden, false, "shown");
	assert.equal(box.anchorElement, anchor);
	assert.equal(box.current.style.top, "128px", "anchor bottom 124 + 4px gap");
	assert.ok(!box.current.classList.contains("flip"), "no flip when it fits");
});

test("it flips above the anchor when the bottom edge is too close", () => {
	viewport(200);
	const box = popup();
	const anchor = anchorAt(120);
	box.show(anchor);
	assert.ok(box.current.classList.contains("flip"), "flipped up");
	// anchor top 120 - 4px gap - 100px popup height
	assert.equal(box.current.style.top, "16px");
});

test("the flip is decided by the layout box, not the animated rendered box", () => {
	viewport(200);
	const box = popup();
	// The pop-in animation scales the popup up, so mid-animation its rendered rect is smaller
	// than the box it will occupy. Anchoring from that made a menu "fit", un-flip, overflow, flip
	// again — jittering forever.
	rects.set(box.current, { width: 60, height: 30, bottom: 30, right: 60 });
	const anchor = anchorAt(120);
	box.show(anchor);
	assert.ok(box.current.classList.contains("flip"), "flips on its real height");
	assert.equal(box.current.style.top, "16px");
});

test("the flip class is not re-applied while the direction stays the same", () => {
	viewport(200);
	const box = popup();
	const anchor = anchorAt(120);
	box.show(anchor);
	box.current.classList.remove("flip");
	box.place();
	assert.ok(!box.current.classList.contains("flip"), "unchanged direction does not replay the animation");
});

test("a wide popup is clamped inside the viewport", () => {
	viewport(1000, 260);
	const box = popup();
	size(box.current, { width: 250, height: 100 });
	const anchor = anchorAt(100, { left: 200 });
	box.show(anchor);
	const left = Number.parseFloat(box.current.style.left);
	assert.ok(left >= 6, `left ${left} stays clear of the edge`);
	assert.ok(left + 250 <= 260, "and fits horizontally");
});

test("it rides the anchor while the page scrolls", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(400);
	box.show(anchor);
	const firstTop = box.current.style.top;
	rects.get(anchor).top = 200;
	rects.get(anchor).bottom = 224;
	w.dispatchEvent(new w.Event("scroll", { bubbles: false }));
	assert.notEqual(box.current.style.top, firstTop, "re-anchored to the moved button");
	assert.equal(box.current.style.top, "228px");
});

test("scroll tracking stops when it closes", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(400);
	box.show(anchor);
	box.hide();
	const before = box.current.style.top;
	rects.get(anchor).top = 50;
	rects.get(anchor).bottom = 74;
	w.dispatchEvent(new w.Event("scroll"));
	assert.equal(box.current.style.top, before, "no listener left behind");
});

// A popup opened from inside a modal dialog is mounted in that dialog (it is the only arrangement
// that paints above a modal dialog), so the dialog — not the window — is the box it must fit in.
test("opened from a dialog, it mounts in the dialog and stays inside it", () => {
	viewport(1000);
	const box = popup();
	const host = dialogAt({ top: 100, left: 50, width: 400, height: 600 });
	const anchor = anchorAt(620, { left: 540, in: host });
	box.show(anchor);
	assert.equal(box.current.parentElement, host, "mounted inside the dialog");
	assert.equal(box.current.style.top, "516px", "flipped at the dialog's bottom edge, 694, not the window's 994");
	assert.ok(box.current.classList.contains("flip"));
	assert.equal(box.current.style.left, "244px", "and clamped to the dialog's right edge, not the window's");
});

test("a popup will not be placed above its dialog", () => {
	viewport(1000);
	const box = popup();
	const host = dialogAt({ top: 100, left: 50, width: 400, height: 120 });
	const anchor = anchorAt(150, { left: 100, in: host });
	box.show(anchor);
	assert.equal(box.current.style.top, "106px", "the dialog's top edge plus the margin");
});

test("a popup whose anchor was re-rendered away closes itself", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(200);
	box.show(anchor);
	anchor.remove();
	w.dispatchEvent(new w.Event("scroll"));
	assert.equal(box.current.hidden, true, "no menu left hanging where a card used to be");
});

// Last on purpose: the geometry above is driven through listeners, and jsdom hides one that throws.
test("placing the popup never threw", () => {
	assert.deepEqual(errors, []);
});
