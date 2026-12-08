import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

let fresh = 0;

async function setup(html = `<textarea id="ta">hello world</textarea>`) {
	const { w } = makeDom(html);
	const api = await import(`../../src/ui/formatting/textarea-edit.js?case=${++fresh}`);
	const ta = w.document.getElementById("ta");
	const events = [];
	ta.addEventListener("input", (event) => events.push(event.inputType || event.type));
	return { w, ta, events, ...api };
}

test("editedRange finds the one stretch a rewrite actually changed", async () => {
	const { editedRange } = await setup();

	assert.deepEqual(editedRange("hello world", "hello {%color:red}world{%}"), { from: 6, to: 11, text: "{%color:red}world{%}" });
	assert.deepEqual(editedRange("keep the tail keep", "keep the head keep"), { from: 9, to: 13, text: "head" }, "the words shared on both sides are not part of the edit");
	assert.deepEqual(editedRange("a", "ab"), { from: 1, to: 1, text: "b" }, "an appended image marker is an insertion at the end");
	assert.deepEqual(editedRange("abc", "a"), { from: 1, to: 3, text: "" }, "a cleared span is a deletion");
	assert.deepEqual(editedRange("same", "same"), { from: 4, to: 4, text: "" }, "nothing changed says so without pretending to type");
});

test("an engine that takes the edit is the one the reader undoes", async () => {
	const { w, ta, events, writeRange } = await setup();
	const asked = [];

	w.document.execCommand = (name, ui, value) => {
		asked.push({ name, value, from: ta.selectionStart, to: ta.selectionEnd });
		ta.value = ta.value.slice(0, ta.selectionStart) + value + ta.value.slice(ta.selectionEnd);
		ta.dispatchEvent(new w.InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
		return true;
	};

	assert.equal(writeRange(ta, 6, 11, "@world@"), true, "the caller is told the browser recorded this step");
	assert.deepEqual(asked, [{ name: "insertText", value: "@world@", from: 6, to: 11 }], "the edit went through the editing pipeline, not the value setter");
	assert.equal(ta.value, "hello @world@");
	assert.equal(events.length, 1, "one input event: the engine's own, never a second synthetic one");
	assert.deepEqual([ta.selectionStart, ta.selectionEnd], [6, 13], "the wrapped text is still what stands selected");
});

test("an engine that refuses still lands the edit, once", async () => {
	const { w, ta, events, writeRange } = await setup();
	w.document.execCommand = () => false;

	assert.equal(writeRange(ta, 6, 11, "@world@"), false);
	assert.equal(ta.value, "hello @world@");
	assert.equal(events.length, 1, "the fallback is the only speaker when the engine said no");
	assert.deepEqual([ta.selectionStart, ta.selectionEnd], [6, 13]);
});

test("with no engine at all, the write is the old one and no more chatty", async () => {
	const { ta, events, writeValue } = await setup();

	assert.equal(typeof ta.ownerDocument.execCommand, "undefined", "jsdom is the no-engine case the menus' tests run in");
	assert.equal(writeValue(ta, { value: "hello {%color:red}world{%}", start: 6, end: 24 }), false);
	assert.equal(ta.value, "hello {%color:red}world{%}");
	assert.equal(events.length, 1, "changed() must not hear twice - the second hearing rebuilds the field and eats what comes next");
	assert.deepEqual([ta.selectionStart, ta.selectionEnd], [6, 24], "the result's own selection wins");
});

test("a box the reader cannot type in is not typed in for them", async () => {
	const { w, events, writeRange, writeValue } = await setup(`<textarea id="ta" readonly>generated output</textarea>`);
	const ta = w.document.getElementById("ta");

	assert.equal(writeRange(ta, 0, 1, "X"), false);
	assert.equal(writeValue(ta, { value: "X" }), false);
	assert.equal(ta.value, "generated output");
	assert.deepEqual(events, []);
});

test("a rewrite that changed nothing moves the caret and says nothing", async () => {
	const { ta, events, writeValue } = await setup();

	assert.equal(writeValue(ta, { value: "hello world", start: 0, end: 5 }), false);
	assert.deepEqual([ta.selectionStart, ta.selectionEnd], [0, 5], "the caller's selection is still honoured");
	assert.deepEqual(events, [], "and the app is not told about an edit nobody made");
});
