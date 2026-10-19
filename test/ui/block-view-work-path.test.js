import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";
import { setLocale } from "../../src/i18n.js";

makeDom();

const { createBlockElement } = await import("../../src/ui/editor/block-view.js");

beforeEach(() => {
	makeDom();
	setLocale("zh");
});

function render(block) {
	const el = createBlockElement(block, 1);
	document.body.appendChild(el);
	return el;
}

test("implementation block: work-path toggle uses a class, not the duplicated #workPath id", () => {
	const el = render({ type: "implementation", title: "a.c", showWorkPath: true });

	const toggle = el.querySelector("[data-show-work]");
	assert.ok(toggle, "data-show-work checkbox exists");
	assert.equal(toggle.getAttribute("class"), "work-path-toggle");
	assert.equal(el.querySelector("#workPath"), null);
	assert.equal(toggle.checked, true);
	assert.equal(el.querySelector("[data-work-fields]").hidden, false);
});

test("implementation block hides the work-path fields when showWorkPath is false", () => {
	const el = render({ type: "implementation", title: "a.c", showWorkPath: false });

	const toggle = el.querySelector("[data-show-work]");
	assert.equal(toggle.checked, false);
	assert.equal(el.querySelector("[data-work-fields]").hidden, true);
});

test("non-implementation blocks render no work-path group at all", () => {
	const el = render({ type: "text", title: "說明", contents: [""] });
	assert.equal(el.querySelector("[data-show-work]"), null);
	assert.equal(el.querySelector("[data-work-fields]"), null);
});

test("work-path fields mirror the block's title, path and localized label", () => {
	const el = render({ type: "implementation", title: "api.c", workPath: "$ pwd", workPathTitle: "源碼", showWorkPath: true });

	assert.equal(el.querySelector("[data-work-title]").value, "源碼");
	assert.equal(el.querySelector("[data-work]").value, "$ pwd");
	assert.equal(el.querySelector("[data-work-label]").textContent, "源碼");
});

test("work-path label falls back to the localized default when no title is set", () => {
	const el = render({ type: "implementation", title: "api.c", workPath: "$ pwd", showWorkPath: true });

	assert.equal(el.querySelector("[data-work-label]").textContent, "工作路徑");
});
