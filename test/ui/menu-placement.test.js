import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";
import { placeMenuAt } from "../../src/ui/dom/menu-placement.js";

const { w, body, errors } = makeDom('<div class="text-color-menu" id="menu"></div>');
const doc = w.document;
const menu = doc.getElementById("menu");

function viewport(width, height) {
	Object.defineProperty(w, "innerWidth", { configurable: true, value: width });
	Object.defineProperty(w, "innerHeight", { configurable: true, value: height });
}

function measured(width, height) {
	Object.defineProperty(menu, "offsetWidth", { configurable: true, value: width });
	Object.defineProperty(menu, "offsetHeight", { configurable: true, value: height });
}

function placed() {
	return {
		left: Number.parseFloat(menu.style.left),
		top: Number.parseFloat(menu.style.top),
		right: Number.parseFloat(menu.style.left) + menu.offsetWidth,
		bottom: Number.parseFloat(menu.style.top) + menu.offsetHeight,
	};
}

test("a menu far from any edge opens under the pointer", () => {
	viewport(1280, 720);
	measured(140, 120);
	placeMenuAt(menu, 500, 300);
	assert.deepEqual(placed(), { left: 500, top: 300, right: 640, bottom: 420 });
});

test("a menu opened near the right edge is pulled back into the viewport", () => {
	viewport(375, 667);
	measured(140, 120);
	placeMenuAt(menu, 371, 200);
	const at = placed();
	assert.ok(at.right <= 375 - 6, `it reaches ${at.right} of a 375px screen`);
	assert.ok(at.left >= 6, "and it does not leave the left edge either");
});

test("a menu opened near the bottom edge is pulled up", () => {
	viewport(375, 667);
	measured(140, 120);
	placeMenuAt(menu, 100, 660);
	assert.ok(placed().bottom <= 667 - 6, "the whole menu is on screen, not its first rows");
});

test("a menu taller than the screen keeps its margin instead of a negative offset", () => {
	viewport(375, 200);
	measured(140, 480);
	placeMenuAt(menu, 10, 190);
	assert.deepEqual({ left: placed().left, top: placed().top }, { left: 10, top: 6 });
});

test("the margin is the caller's to change", () => {
	viewport(300, 300);
	measured(100, 100);
	placeMenuAt(menu, 299, 299, 20);
	assert.deepEqual({ left: placed().left, top: placed().top }, { left: 180, top: 180 });
});

test("placing a menu threw inside no listener", () => {
	assert.deepEqual(errors, []);
	assert.ok(body);
});
