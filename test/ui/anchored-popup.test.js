import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const { w, errors } = makeDom();
const { createAnchoredPopup } = await import("../../src/ui/dom/anchored-popup.js");

const rects = new WeakMap();
w.Element.prototype.getBoundingClientRect = function rect() {
	return { x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0, ...(rects.get(this) || {}) };
};

function size(el, { width = 200, height = 100 }) {
	Object.defineProperty(el, "offsetWidth", { configurable: true, value: width });
	Object.defineProperty(el, "offsetHeight", { configurable: true, value: height });
}

function viewport(height, width = 1000) {
	Object.defineProperty(w, "innerHeight", { configurable: true, value: height });
	Object.defineProperty(w, "innerWidth", { configurable: true, value: width });
}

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
	assert.equal(box.current.style.top, "16px");
});

test("the flip is decided by the layout box, not the animated rendered box", () => {
	viewport(200);
	const box = popup();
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

test("a popup leaves by an exit instead of vanishing", () => {
	viewport(1000);
	const original = w.Element.prototype.getAnimations;
	w.Element.prototype.getAnimations = () => [];
	try {
		const box = popup();
		box.show(anchorAt(200));
		assert.equal(box.current.hidden, false, "open to begin with");
		box.hide();
		assert.equal(box.current.hidden, false, "it is still on screen while it leaves");
		assert.equal(box.current.classList.contains("closing"), true, "and carries the class the keyframes run off");
		box.current.dispatchEvent(new w.Event("animationend"));
		assert.equal(box.current.hidden, true, "it closes once its exit has been seen");
		assert.equal(box.current.classList.contains("closing"), false, "with nothing left behind for the next opening");
	} finally {
		if (original) w.Element.prototype.getAnimations = original;
		else delete w.Element.prototype.getAnimations;
	}
});

test("a popup opened again mid-exit cancels that exit, and still exits next time", () => {
	viewport(1000);
	const original = w.Element.prototype.getAnimations;
	w.Element.prototype.getAnimations = () => [];
	try {
		const box = popup();
		box.show(anchorAt(200));
		box.hide();
		const second = anchorAt(400);
		box.show(second);
		assert.equal(box.current.hidden, false, "open again at the new anchor");
		assert.equal(box.anchorElement, second);
		assert.equal(box.current.classList.contains("closing"), false, "no leaving class survives a re-open");
		box.hide();
		assert.equal(box.current.classList.contains("closing"), true, "the next closing animates too, not only the first");
		box.current.dispatchEvent(new w.Event("animationend"));
		assert.equal(box.current.hidden, true);
	} finally {
		if (original) w.Element.prototype.getAnimations = original;
		else delete w.Element.prototype.getAnimations;
	}
});

test("a popup whose engine runs no animation closes on the spot", () => {
	viewport(1000);
	const box = popup();
	box.show(anchorAt(200));
	box.hide();
	assert.equal(box.current.hidden, true, "nothing to wait for, so it does not wait");
	assert.equal(box.leaving, false);
});

test("a popup rides out of the view with its field instead of closing on its own", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(200);
	box.show(anchor);
	rects.set(anchor, { top: -400, left: 100, bottom: -376, right: 160, width: 60, height: 24 });
	w.dispatchEvent(new w.Event("scroll"));
	assert.equal(box.current.hidden, false, "scrolling away is not a dismissal: the page can be scrolled back");
	assert.equal(box.current.style.top, "-372px", "it left with the anchor, 4px under it, not pinned to the edge");
	assert.equal(box.current.style.maxHeight, "", "and it is not resized for a room it is no longer in");
});

test("a popup rides along while its anchor is still on screen", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(200);
	box.show(anchor);
	rects.set(anchor, { top: 4, left: 100, bottom: 28, right: 160, width: 60, height: 24 });
	w.dispatchEvent(new w.Event("scroll"));
	assert.equal(box.current.hidden, false, "barely visible is still visible: the menu rides with its row");
	assert.equal(box.current.style.top, "32px", "below the anchor it belongs to");
});

test("a popup in a dialog stays inside the dialog when its anchor scrolls out of view", () => {
	viewport(1000);
	const box = popup();
	const host = dialogAt({ top: 100, left: 50, width: 400, height: 200 });
	const anchor = anchorAt(150, { left: 100, in: host });
	box.show(anchor);
	rects.set(anchor, { top: 420, left: 100, bottom: 444, right: 160, width: 60, height: 24 });
	w.dispatchEvent(new w.Event("scroll"));
	assert.equal(box.current.hidden, false, "a dialog cannot be scrolled back to the field the way a page can");
	assert.equal(box.current.style.top, "194px", "so it stays against the dialog's bottom edge instead of drifting out of it");
});

test("a popup whose anchor is gone by the time it opens opens closed", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(200);
	anchor.remove();
	const node = box.show(anchor);
	assert.equal(node.hidden, true, "there is nothing to show for a field that is no longer rendered");
	assert.equal(box.anchorElement, null, "and no half-placed node left attached to it");
});

test("a popup that cannot fit beside its anchor takes the room there is instead of the top of the screen", () => {
	viewport(500);
	const box = popup();
	size(box.current, { width: 200, height: 380 });
	box.show(anchorAt(260));
	assert.equal(box.current.style.maxHeight, "250px", "capped to the room above - the side that has more of it");
	assert.equal(box.current.classList.contains("flip"), true, "and it goes above the anchor, where that room is");
});

test("a popup with room on both sides keeps the height the stylesheet gave it", () => {
	viewport(1000);
	const box = popup();
	box.show(anchorAt(200));
	assert.equal(box.current.style.maxHeight, "", "no inline cap: the stylesheet's 60vh / 420px stays the only limit");
});

test("the room is measured against the height the stylesheet gives, not the one the last placement imposed", () => {
	viewport(720);
	const box = popup();
	const node = box.current;
	Object.defineProperty(node, "offsetHeight", {
		configurable: true,
		get() {
			const inline = Number.parseFloat(node.style.maxHeight);
			return Number.isFinite(inline) ? Math.min(420, inline) : 420;
		},
	});

	box.show(anchorAt(410));
	const leftover = node.style.maxHeight;
	box.show(anchorAt(276));

	const top = Number.parseFloat(node.style.top);
	assert.ok(
		top + node.offsetHeight <= 720 - 6,
		`it ends at ${top + node.offsetHeight}, past the viewport, having sized itself against the ${leftover} the previous field left behind`,
	);
});

test("the header the document list lives in is not room for a popup", () => {
	viewport(420);
	const bar = w.document.createElement("header");
	bar.className = "app-header";
	w.document.body.appendChild(bar);
	rects.set(bar, { top: 0, left: 0, bottom: 84, right: 1000, width: 1000, height: 84 });
	const box = popup();
	const node = box.current;
	Object.defineProperty(node, "offsetHeight", {
		configurable: true,
		get() {
			const inline = Number.parseFloat(node.style.maxHeight);
			return Number.isFinite(inline) ? Math.min(252, inline) : 252;
		},
	});

	box.show(anchorAt(303));

	assert.equal(node.style.maxHeight, "209px", "it is given what is left under the header, not what is left above the screen");
	assert.equal(node.style.top, "90px", "and it starts under the header instead of sliding behind it");
	bar.remove();
});

test("scrolling inside the popup does not move it out from under the pointer", () => {
	viewport(1000);
	const box = popup();
	const anchor = anchorAt(200);
	box.show(anchor);
	const placed = box.current.style.top;
	const inner = w.document.createElement("div");
	box.current.appendChild(inner);

	rects.set(anchor, { top: 300, left: 100, bottom: 324, right: 160, width: 60, height: 24 });
	inner.dispatchEvent(new w.Event("scroll", { bubbles: true }));
	assert.equal(box.current.style.top, placed, "this scroll came from inside the box: the reader was scrolling the sample, not the page");

	w.dispatchEvent(new w.Event("scroll"));
	assert.equal(box.current.style.top, "328px", "a scroll of the page itself still re-anchors it");
});

test("placing the popup never threw", () => {
	assert.deepEqual(errors, []);
});
