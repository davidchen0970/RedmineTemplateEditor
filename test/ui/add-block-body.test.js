// The add-block dialog's one body/language field: what you type there decides the fields
// below it, the default title and whether folding is even offered — and the block that lands
// in the section is the body it names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";
import { t } from "../../src/i18n.js";

const { w } = makeDom();
const { createAddBlockDialog } = await import("../../src/ui/dialogs/add-block-dialog.js");
const { closeBodyCombo } = await import("../../src/ui/editor/body-combo.js");
const { blocksTextile } = await import("../../src/textile/generator.js");

const section = { id: "section-1", title: "段落", enabled: true, blocks: [] };
const addDialog = createAddBlockDialog({
	findSection: () => section,
	changed: () => {},
	renderAll: () => {},
});

function openDialog() {
	// A list left open by an earlier test would be closed rather than opened by the next ▾ click.
	closeBodyCombo();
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
	// The field is empty and only hints at the usual file name: a block used to be stored with
	// "api.c" as its title whether or not anyone meant it, which put a fake file name in the note.
	assert.equal(dialog.querySelector("#abTitle").value, "", "no title invented for a new block");
	assert.equal(dialog.querySelector("#abTitle").getAttribute("placeholder"), "api.c", "the hint is a placeholder");
	assert.ok(dialog.querySelector('[data-ab="content"]'), "one content field");
	assert.ok(dialog.querySelector("#abExtraWrap"), "the annotation fields are still reachable");
	assert.equal(dialog.querySelector('[data-ab="description"]'), null, "Description is gone from the dialog");
	assert.equal(dialog.querySelector("#abTypes"), null, "no card grid left behind");
});

test("switching the body keeps the title that was typed", () => {
	const dialog = openDialog();
	const title = dialog.querySelector("#abTitle");
	title.value = "aspeed-bmc.dts";
	choose(dialog, "cpp");
	assert.equal(title.value, "aspeed-bmc.dts", "correcting the language must not rename the file");
	assert.equal(title.getAttribute("placeholder"), "api.c", "and the hint stays");
	choose(dialog, "shell");
	assert.equal(title.value, "aspeed-bmc.dts", "a body change never overwrites it");
});

// The generator still falls back to "# api.c" for an unnamed unit, so an untitled block is not a
// broken block — that fallback is deliberately untouched (it is what stored notes already print).
test("a block added with no title stores nothing and still renders", () => {
	const dialog = openDialog();
	dialog.querySelector("#abMain textarea").value = "int x;";
	const created = submit(dialog);
	assert.equal(created.title, "", "no api.c written into the block");
	const textile = blocksTextile([created]);
	assert.ok(textile.includes("# api.c"), `the outputer's fallback covers it:\n${textile}`);
	assert.ok(textile.includes('<pre><code class="c">'), "and the code still prints");
});

test("typing shell turns the block into a command body", () => {
	const dialog = openDialog();
	choose(dialog, "shell");
	assert.equal(dialog.querySelector("#abTitle").value, "", "the body does not name the block");
	assert.equal(dialog.querySelector("#abTitle").getAttribute("placeholder"), t("blocktitle.command"),
		"but the hint becomes the command body's usual heading");
	assert.equal(dialog.querySelector('[data-ab="workPath"]'), null, "no annotation on a command body");
});

test("an unknown language keeps the code body and its fields", () => {
	const dialog = openDialog();
	choose(dialog, "dts");
	assert.ok(dialog.querySelector('[data-ab="workPath"]'), "still a code body, so the working path stays reachable");
	const created = submit(dialog);
	assert.equal(created.type, "implementation");
	assert.equal(created.contents[0].lang, "dts");
});

// The dialog is a singleton, so everything the last block left in it has to be gone before the next
// one. Only the default-title assignment used to check that, silently: drop the prefill without an
// explicit clear and the second block of a session carries the first one's file name.
// The group is a part like the two paragraphs, and it has to look like one: it was the only
// <details> in the dialog left without .block-part, so it rendered as bare bold text with no box.
test("the collapsible group is dressed like the other parts", () => {
	const dialog = openDialog();
	const group = dialog.querySelector("#abExtraWrap");
	assert.ok(group.classList.contains("block-part"), "same dashed box as 前面加一段說明");
	for (const id of ["abIntroWrap", "abOutroWrap"]) {
		assert.ok(dialog.querySelector("#" + id).classList.contains("block-part"), id + " too");
	}
	// .block-part caps its textareas so three of them cannot push the actions row out of the dialog
	assert.ok(dialog.querySelector('[data-ab="workPath"]').className.includes("content-editor"));
});

// Editing order = output order: lead-in, annotation, body, closing paragraph. The dialog used to ask
// for the annotation before the lead-in, so the questions were in one order and the note the button
// produces was in another, with no reason a reader could see.
test("the dialog asks for the parts in the order the Textile prints them", () => {
	const dialog = openDialog();
	const ids = ["abIntroWrap", "abExtraWrap", "abMain", "abOutroWrap"];
	for (let index = 0; index + 1 < ids.length; index++) {
		const before = dialog.querySelector("#" + ids[index]);
		const after = dialog.querySelector("#" + ids[index + 1]);
		assert.ok(before.compareDocumentPosition(after) & w.Node.DOCUMENT_POSITION_FOLLOWING,
			`${ids[index]} comes before ${ids[index + 1]}`);
	}
});

test("reopening the dialog starts from a clean slate", () => {
	const first = openDialog();
	first.querySelector("#abTitle").value = "sol-main.cpp";
	first.querySelector("#abMain textarea").value = "int x;";
	first.querySelector("#abIntro").value = "上一段留下的引言";
	first.querySelector("#abOutro").value = "上一段留下的結尾";
	submit(first);

	const second = openDialog();
	assert.equal(second.querySelector("#abTitle").value, "", "title");
	assert.equal(second.querySelector("#abMain textarea").value, "", "content");
	assert.equal(second.querySelector("#abIntro").value, "", "lead-in");
	assert.equal(second.querySelector("#abOutro").value, "", "closing paragraph");
	assert.equal(second.querySelector("#abBody").value, "c", "and the body is the default one again");
});

test("picking the image body swaps in the URL field", () => {
	const dialog = openDialog();
	choose(dialog, t("blocktype.image"));
	assert.ok(dialog.querySelector('[data-ab="content"]'), "one field, the image target");
	assert.equal(dialog.querySelector('[data-ab="workPath"]'), null);
	const created = submit(dialog);
	assert.equal(created.type, "image");
});

// Folding is gone from the dialog for every body, including the ones that could have taken it.
test("the dialog offers no folding to any body", () => {
	for (const word of ["c", "log", t("blocktype.mermaid")]) {
		const dialog = openDialog();
		choose(dialog, word);
		assert.equal(dialog.querySelector("#abFold"), null, word + ": no switch");
		assert.equal(dialog.querySelector("#abFoldWrap"), null, word + ": and no hidden row waiting");
	}
	const created = submit(openDialog());
	assert.equal(created.fold, undefined, "so a block added today records no fold at all");
});

// The annotation used to arrive pre-filled with a path nobody typed, inside a box the reader had to
// click open. A new code block now has no annotation at all, and says so by printing nothing.
test("a new code block carries no annotation and prints no box", () => {
	const created = submit(openDialog());
	assert.equal(created.workPath, "", "nothing invented for the field");
	assert.equal(created.showWorkPath, undefined, "no hide/show switch left to reason about");
	assert.equal(created.description, "", "Description is no longer part of a new block");
	const textile = blocksTextile([Object.assign({}, created, { contents: [{ content: "int x;", lang: "c" }] })]);
	assert.ok(!textile.includes("{{collapse("), `no box in the output:\n${textile}`);
	assert.ok(textile.includes('<pre><code class="c">'), "the code itself still prints");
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
	assert.equal(created.fold, undefined, "and folding left the dialog with the switch");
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

// The screenshot that started this: with <datalist>, the popup the browser drew was not under the
// field. Inside a modal dialog the app cannot place anything outside the dialog at all — it paints
// over it — so the list belongs to the dialog, and these assert that rather than how it looks.
test("the dialog's list opens inside the dialog and lists everything", () => {
	const dialog = openDialog();
	dialog.querySelector(".combo-toggle").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	const list = w.document.querySelector(".body-combo");
	assert.ok(list && !list.hidden, "the list is up");
	assert.equal(list.parentElement, dialog, "mounted inside the open dialog, not on the page behind it");
	const offered = [...list.querySelectorAll(".combo-option .combo-value")].map((el) => el.textContent);
	assert.ok(offered.includes("c"), "everything is offered, not only what matches the value in the field");
	assert.ok(offered.includes("yaml") && offered.includes(t("blocktype.image")));
});

test("picking a language from the dialog's list fills the field and the block", () => {
	const dialog = openDialog();
	dialog.querySelector(".combo-toggle").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	const python = [...w.document.querySelectorAll(".combo-option")]
		.find((el) => el.querySelector(".combo-value").textContent === "python");
	python.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	assert.equal(dialog.querySelector("#abBody").value, "python");
	assert.equal(w.document.querySelector(".body-combo").hidden, true, "and closes");
	dialog.querySelector("#abMain textarea").value = "print(1)";
	const created = submit(dialog);
	assert.equal(created.contents[0].lang, "python");
	assert.equal(created.contents[0].content, "print(1)");
});

// The reason the dialog ignores a commit that changes nothing: change also arrives from the
// browser on blur after a pick, and rebuilding the fields here wipes what was just filled in. The
// e2e suite lost half a day to exactly this, so it is pinned at the handler too.
test("re-committing the body already chosen leaves the filled fields alone", () => {
	const dialog = openDialog();
	choose(dialog, "log");
	dialog.querySelector("#abMain textarea").value = "obmc-console[412]: client connected";
	dialog.querySelector("#abTitle").value = "重試前";
	choose(dialog, "log");
	assert.equal(dialog.querySelector("#abMain textarea").value, "obmc-console[412]: client connected", "content survives");
	assert.equal(dialog.querySelector("#abTitle").value, "重試前", "and so does the title that was typed");
});

test("the level field rides the title row in the dialog too", () => {
	const dialog = openDialog();
	const header = dialog.querySelector("#abLevel").closest(".field-header");
	assert.ok(header, "same row as 區塊標題, as on the card");
	assert.ok(header.querySelector("#abShowTitle"), "with the title-line switch beside it");
	assert.equal(dialog.querySelector("#abFold"), null, "and there is no fold switch to ride anywhere");
});

test("the dialog's ? explains the body currently in the field", () => {
	const dialog = openDialog();
	const help = dialog.querySelector("[data-body-help]");
	assert.ok(help.getAttribute("aria-label").includes("c"), "opens named after the default language");
	choose(dialog, "log");
	assert.ok(help.getAttribute("aria-label").includes("log"), "and follows the choice");
	help.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	const helpDialog = w.document.getElementById("blockHelpDialog");
	assert.ok(helpDialog.open, "it opens over the add-block dialog");
	assert.ok(helpDialog.querySelector(".dialog-head").textContent.includes("log"));
	assert.ok(helpDialog.querySelector(".block-help-output").textContent.includes('<pre><code class="log">'));
	helpDialog.dispatchEvent(new w.Event("close"));
	assert.ok(dialog.querySelector("#abMain textarea"), "the add-block dialog is still there behind it");
});

test("closing the dialog takes the list with it", () => {
	const dialog = openDialog();
	dialog.querySelector(".combo-toggle").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	assert.equal(w.document.querySelector(".body-combo").hidden, false);
	// jsdom's polyfilled close() only drops the attribute, so the event is what the app hooks into.
	dialog.dispatchEvent(new w.Event("close"));
	assert.equal(w.document.querySelector(".body-combo").hidden, true, "otherwise the next ▾ click only closes what nobody can see");
});
