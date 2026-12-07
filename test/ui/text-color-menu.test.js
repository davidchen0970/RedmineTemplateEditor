import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

test("text color menu: right-click on a selection wraps it in %{color:...}", async () => {
	const { w } = makeDom('<textarea id="ta"></textarea>');
	const { setupTextColorContextMenu } = await import("../../src/ui/formatting/text-color-menu.js");

	setupTextColorContextMenu();

	const ta = w.document.getElementById("ta");
	ta.value = "hello world";
	ta.setSelectionRange(0, 5);

	ta.dispatchEvent(new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));

	const red = w.document.querySelector('[data-color="red"]');
	assert.ok(red, "the red color button exists");
	red.click();

	assert.equal(ta.value, "%{color:red}hello% world", "the selected token is wrapped in a color span");
});

test("text color menu: a collapsed selection does not wrap text", async () => {
	const { w } = makeDom('<textarea id="ta"></textarea>');
	const { setupTextColorContextMenu } = await import("../../src/ui/formatting/text-color-menu.js");

	setupTextColorContextMenu();

	const ta = w.document.getElementById("ta");
	ta.value = "hello world";
	ta.setSelectionRange(3, 3);

	const before = ta.value;
	ta.dispatchEvent(new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
	assert.equal(ta.value, before, "no wrapping happens with an empty selection");
});

test("text color menu: the click a long press ends with leaves the menu standing", async () => {
	const { w } = makeDom('<textarea id="ta"></textarea>');
	const { setupTextColorContextMenu } = await import("../../src/ui/formatting/text-color-menu.js?case=longpress");

	setupTextColorContextMenu();

	const ta = w.document.getElementById("ta");
	ta.value = "hello world";
	ta.setSelectionRange(0, 5);
	const menu = w.document.getElementById("textColorMenu");
	const click = (node) => node.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));

	ta.dispatchEvent(new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
	assert.equal(menu.classList.contains("show"), true, "a touch and hold opens the menu the same way a right-click does");
	click(ta);
	assert.equal(menu.classList.contains("show"), true, "the touch ends with a synthetic click on the field: it is part of the gesture that just opened the menu, not a dismissal");

	ta.dispatchEvent(new w.PointerEvent("pointerdown", { bubbles: true }));
	assert.equal(menu.classList.contains("show"), false, "a real press somewhere else is the dismissal, and it answers just as fast");
});
