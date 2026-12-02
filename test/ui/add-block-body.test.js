// The add-block dialog's one body/language field: what you type there decides the fields
// below it, the default title and whether folding is even offered — and the block that lands
// in the section is the body it names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";
import { t } from "../../src/i18n.js";

const { w } = makeDom();
const { createAddBlockDialog } = await import("../../src/ui/dialogs/add-block-dialog.js");

const section = { id: "section-1", title: "段落", enabled: true, blocks: [] };
const addDialog = createAddBlockDialog({
	findSection: () => section,
	changed: () => {},
	renderAll: () => {},
});

function openDialog() {
	section.blocks.length = 0;
	addDialog.add("section-1");
	return w.document.getElementById("abDialog");
}

function choose(dialog, word) {
	const input = dialog.querySelector("#abBody");
	input.value = word;
	input.dispatchEvent(new w.Event("change", { bubbles: true }));
}

function submit(dialog) {
	dialog.querySelector("#abForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
	return section.blocks[section.blocks.length - 1];
}

test("the dialog opens on a code body, not on a list of nine choices", () => {
	const dialog = openDialog();
	const picker = dialog.querySelector("#abBody");
	assert.equal(picker.value, "c", "a code body with a language");
	assert.equal(dialog.querySelector("#abTitle").value, "api.c", "and the code body's heading");
	assert.ok(dialog.querySelector('[data-ab="content"]'), "one content field");
	assert.ok(dialog.querySelector("#abExtraWrap"), "the work path and description are still reachable");
	assert.equal(dialog.querySelector("#abTypes"), null, "no card grid left behind");
});

test("typing shell turns the block into a command body", () => {
	const dialog = openDialog();
	choose(dialog, "shell");
	assert.equal(dialog.querySelector("#abTitle").value, t("blocktitle.command"), "the command body's own heading");
	assert.equal(dialog.querySelector('[data-ab="workPath"]'), null, "no working path on a command");
});

test("an unknown language keeps the code body and its fields", () => {
	const dialog = openDialog();
	choose(dialog, "dts");
	assert.ok(dialog.querySelector('[data-ab="workPath"]'), "still a code body, so the working path stays reachable");
	const created = submit(dialog);
	assert.equal(created.type, "implementation");
	assert.equal(created.contents[0].lang, "dts");
});

test("picking the image body swaps in the URL field", () => {
	const dialog = openDialog();
	choose(dialog, t("blocktype.image"));
	assert.ok(dialog.querySelector('[data-ab="content"]'), "one field, the image target");
	assert.equal(dialog.querySelector('[data-ab="workPath"]'), null);
	const created = submit(dialog);
	assert.equal(created.type, "image");
});

test("folding is hidden for bodies that already carry a box", () => {
	const diagram = openDialog();
	choose(diagram, t("blocktype.mermaid"));
	assert.equal(diagram.querySelector("#abFoldWrap").hidden, true, "a diagram cannot be boxed");

	const code = openDialog();
	assert.equal(code.querySelector("#abFoldWrap").hidden, true, "code with its working path cannot be boxed either");
	code.querySelector('[data-ab="showWorkPath"]').checked = false;
	code.querySelector('[data-ab="showWorkPath"]').dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(code.querySelector("#abFoldWrap").hidden, false, "hide the path and folding comes back");
});

test("submitting the default builds a code block whose language is the word typed", () => {
	const dialog = openDialog();
	choose(dialog, "python");
	dialog.querySelector("#abTitle").value = "collect.py";
	dialog.querySelector('[data-ab="content"]').value = "print(1)";
	const created = submit(dialog);
	assert.equal(created.type, "implementation");
	assert.equal(created.contents[0].lang, "python");
	assert.equal(created.contents[0].content, "print(1)");
	assert.equal(created.title, "collect.py");
	assert.equal(created.showTitle, true, "the parts come along with the body");
	assert.equal(created.fold, false);
});

test("the parts are attached whatever the body is", () => {
	const dialog = openDialog();
	choose(dialog, "log");
	dialog.querySelector("#abShowTitle").checked = false;
	dialog.querySelector("#abIntro").value = "重試前";
	dialog.querySelector("#abOutro").value = "重試後";
	const created = submit(dialog);
	assert.equal(created.type, "log");
	assert.equal(created.showTitle, false);
	assert.equal(created.intro, "重試前");
	assert.equal(created.outro, "重試後");
});
