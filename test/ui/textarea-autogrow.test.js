import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";
import { MAX_LINES, autogrowFields, setupTextareaAutogrow } from "../../src/ui/editor/textarea-autogrow.js";

const PITCH = 18;
const PADDING = 18;
const BORDER = 2;
const MIN_HEIGHT = 76;
const FLOOR = MIN_HEIGHT - BORDER;

const { w, body } = makeDom(`
	<label class="field"><span>summary</span><textarea id="summary"></textarea></label>
	<label class="field"><span>ref</span><textarea id="ref" readonly></textarea></label>
	<details id="part" open><textarea id="intro" class="content-editor"></textarea></details>
`);
const doc = w.document;
globalThis.getComputedStyle = w.getComputedStyle.bind(w);

const layout = new WeakMap();

function asField(id, { lines = 2, pitch = PITCH, lineCss = pitch + "px", width = 400 } = {}) {
	const box = doc.getElementById(id);
	box.style.height = "";
	box.style.boxSizing = "border-box";
	box.style.fontSize = "12px";
	box.style.lineHeight = lineCss;
	box.style.padding = "9px 10px";
	box.style.borderStyle = "solid";
	box.style.borderWidth = "1px";
	layout.set(box, { lines, pitch, width });
	Object.defineProperty(box, "getClientRects", { configurable: true, value: () => [{}] });
	Object.defineProperty(box, "offsetWidth", { configurable: true, get: () => layout.get(box).width });
	Object.defineProperty(box, "scrollHeight", {
		configurable: true,
		get() {
			const seen = layout.get(box);
			const told = Number.parseFloat(box.style.height) || 0;
			return Math.max(FLOOR, seen.lines * seen.pitch + PADDING, told - BORDER);
		},
	});
	return box;
}

const told = (box) => Number.parseFloat(box.style.height) || null;
const withLines = (box, lines) => (layout.get(box).lines = lines);
const grownTo = (lines) => lines * PITCH + PADDING + BORDER;

test("a field whose lines already fit is left at the height the stylesheet asks for", () => {
	const summary = asField("summary", { lines: 2 });
	autogrowFields(doc);
	assert.equal(told(summary), MIN_HEIGHT);
});

test("a field holding many lines is told to hold them", () => {
	const summary = asField("summary", { lines: 12 });
	autogrowFields(doc);
	assert.equal(told(summary), grownTo(12));
});

test("one holding more than MAX_LINES stops there and scrolls the rest", () => {
	const summary = asField("summary", { lines: 40 });
	autogrowFields(doc);
	assert.equal(told(summary), grownTo(MAX_LINES));
	assert.ok(40 * PITCH + PADDING > told(summary), "the text is taller than the box now");
});

test("a field the reader has shortened shrinks back down", () => {
	const summary = asField("summary", { lines: 40 });
	autogrowFields(doc);
	assert.equal(told(summary), grownTo(MAX_LINES));
	withLines(summary, 2);
	autogrowFields(doc);
	assert.equal(told(summary), MIN_HEIGHT);
});

test("a box whose line-height is still `normal` is measured from its own font size", () => {
	const summary = asField("summary", { lines: 40, pitch: 12 * 1.45, lineCss: "normal" });
	autogrowFields(doc);
	assert.equal(told(summary), Math.ceil(MAX_LINES * 12 * 1.45 + PADDING + BORDER));
});

test("a content-box field is told the height of its text alone", () => {
	const summary = asField("summary", { lines: 12 });
	summary.style.boxSizing = "content-box";
	autogrowFields(doc);
	assert.equal(told(summary), 12 * PITCH);
});

test("a box with no layout box is not sized", () => {
	const intro = doc.getElementById("intro");
	intro.style.height = "";
	autogrowFields(doc);
	assert.equal(told(intro), null);
});

test("the readonly output pane keeps the height the pane is given", () => {
	const out = asField("ref", { lines: 200 });
	autogrowFields(doc);
	assert.equal(told(out), null);
});

test("a sweep sizes the fields it was handed and none of the others", () => {
	const summary = asField("summary", { lines: 9 });
	const intro = asField("intro", { lines: 7 });
	assert.equal(autogrowFields(doc.getElementById("part")), 1);
	assert.equal(told(intro), grownTo(7));
	assert.equal(told(summary), null, "outside the node it was given");

	assert.equal(autogrowFields(intro), 1, "a single node is a root too");
	assert.equal(told(intro), grownTo(7));
});

test("the field being typed in is sized without waiting for a render", () => {
	setupTextareaAutogrow();
	const intro = asField("intro", { lines: 15 });
	intro.dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(told(intro), grownTo(15));

	withLines(intro, 1);
	intro.dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(told(intro), MIN_HEIGHT, "it comes back down when the lines go");
});

test("typing into an input is ignored", () => {
	const input = doc.createElement("input");
	body.appendChild(input);
	input.style.height = "10px";
	input.dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(input.style.height, "10px");
});
