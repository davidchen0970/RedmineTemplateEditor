// The wiring on a block card: every control writes through to the block object, and the body
// field is what decides the block's type and its first segment's language.
//
// This file exists because the browser e2e could not tell "handler never ran" apart from
// "ran and changed nothing" — a missing import inside an event handler throws in the page and
// leaves the DOM looking merely stale. Asserting on the block object catches it directly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const { w, errors } = makeDom('<div id="sections"><div class="section"><div data-blocks></div></div></div>');
const { createBlockRenderer } = await import("../../src/ui/editor/block-renderer.js");
const { t } = await import("../../src/i18n.js");


const parts = { showTitle: true, fold: false, intro: "", outro: "" };

function harness(block) {
	const section = { id: "s", title: "段落", enabled: true, blocks: [block] };
	const calls = [];
	const renderer = createBlockRenderer({
		getState: () => ({ sections: [section] }),
		findSection: () => section,
		changed: () => calls.push("changed"),
		renderAll: () => calls.push("renderAll"),
		addBlock: () => {},
		getShowLevel: () => true,
	});
	const element = renderer.render(section.id, block, 0, { open: true });
	w.document.querySelector("[data-blocks]").replaceChildren(element);
	return { block, calls, element };
}

const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));

function commit(element, selector, value) {
	const control = element.querySelector(selector);
	control.value = value;
	control.dispatchEvent(new w.Event("change", { bubbles: true }));
	return control;
}

const codeBlock = () => ({
	id: "b",
	type: "implementation",
	title: "api.c",
	level: 1,
	...parts,
	contents: [{ content: "int x;", lang: "c" }],
	workPath: "/app",
	workPathTitle: "work path",
	showWorkPath: true,
	description: "",
});

test("a language typed on the card retags the block's first segment", () => {
	const { block, calls, element } = harness(codeBlock());
	commit(element, "[data-btype]", "cpp");
	assert.equal(block.contents[0].lang, "cpp", "the block itself changed");
	assert.equal(block.contents[0].content, "int x;", "its code is untouched");
	assert.ok(calls.includes("changed"), "the document was marked dirty");
	assert.ok(calls.includes("renderAll"), "and the card was repainted");
});

test("a prose card becomes a command body when the field says shell", () => {
	const { block, element } = harness({ id: "b", type: "none", title: "note", level: 1, ...parts, contents: ["ls"] });
	commit(element, "[data-btype]", "shell");
	assert.equal(block.type, "command");
	assert.equal(block.contents[0], "ls", "a prose body keeps its text when it becomes a code box");
});

// The list fires change even when the word is the one already chosen, and a browser fires it on
// blur for the same reason. Rebuilding the card for it would discard the caret and any half-typed
// text in the card's other fields, so the handler compares what the block was with what it became.
test("committing the body the card already has repaints nothing", () => {
	const { calls, element } = harness(codeBlock());
	const control = commit(element, "[data-btype]", "c");
	assert.ok(calls.includes("changed"), "the document is still marked dirty");
	assert.ok(!calls.includes("renderAll"), "but the card is not rebuilt");
	assert.equal(control.value, "c", "and the field states the body in the same shape it stores it");
});

test("clearing the field leaves the block alone and puts the old word back", () => {
	const { block, calls, element } = harness(codeBlock());
	const before = calls.length;
	const control = commit(element, "[data-btype]", "   ");
	assert.equal(block.type, "implementation", "an empty word is not a body");
	assert.equal(control.value, "c", "the field re-states what the block actually is");
	assert.equal(calls.length, before, "and nothing was marked dirty");
});

test("the title-line switch writes through without rebuilding the card", () => {
	const { block, calls, element } = harness(codeBlock());
	element.querySelector("[data-b-showtitle]").checked = false;
	element.querySelector("[data-b-showtitle]").dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(block.showTitle, false);
	assert.ok(calls.includes("changed"));
	assert.ok(!calls.includes("renderAll"), "a checkbox does not throw away the user's caret elsewhere");
});

test("folding from the card stores the flag and repaints the summary", () => {
	const { block, calls, element } = harness({ id: "b", type: "log", title: "L", level: 1, ...parts, contents: ["x"] });
	element.querySelector("[data-b-fold]").checked = true;
	element.querySelector("[data-b-fold]").dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(block.fold, true);
	assert.ok(calls.includes("renderAll"), "the folded badge needs a repaint");
});

test("bringing the working path back takes the fold away", () => {
	const folded = codeBlock();
	folded.showWorkPath = false;
	folded.fold = true;
	const { block, calls, element } = harness(folded);
	const workSwitch = element.querySelector("[data-show-work]");
	workSwitch.checked = true;
	workSwitch.dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(block.showWorkPath, true);
	assert.equal(block.fold, false, "two nested collapse boxes would not survive the preview");
	assert.ok(calls.includes("renderAll"), "the card has to repaint: its fold switch disappears");
});

// Hiding the working path is a local show/hide. Repainting every card for it was a
// regression that made the whole editor stutter on a document with many blocks.
test("hiding the working path does not repaint the document", () => {
	const { block, calls, element } = harness(codeBlock());
	const workSwitch = element.querySelector("[data-show-work]");
	workSwitch.checked = false;
	workSwitch.dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(block.showWorkPath, false);
	assert.equal(element.querySelector("[data-work-fields]").hidden, true, "the fields hide in place");
	assert.ok(calls.includes("changed"), "the document is still marked dirty");
	assert.ok(!calls.includes("renderAll"), "but nothing else is rebuilt");
});

test("the lead-in and closing paragraphs write through as typed", () => {
	const { block, element } = harness(codeBlock());
	const intro = element.querySelector("[data-b-intro]");
	intro.value = "  先確認服務在跑\n";
	intro.dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(block.intro, "  先確認服務在跑\n", "line breaks the user typed are kept");
});

// The card's "more" menu is the popup whose anchoring rules the body picker now shares, so the
// menu's own open/close contract is pinned here — it is the behaviour the extraction moved out
// of block-renderer.js, and the e2e suite only covers opening it and it riding the scroll.
test("the more menu opens from its toggle and closes on an outside click", () => {
	const { block, element } = harness(codeBlock());
	const toggle = element.querySelector("[data-block-more]");
	toggle.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	const popup = w.document.querySelector(".more-popup");
	assert.ok(popup, "the menu is mounted on body, not inside the card");
	assert.equal(popup.hidden, false, "open");
	assert.equal(popup.querySelectorAll("button").length, 4, "before / after / copy / delete");

	toggle.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	assert.equal(popup.hidden, true, "its toggle closes it again");

	toggle.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	assert.equal(popup.hidden, false, "and opens a second time — the dismiss listener was wired once");

	w.document.body.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	assert.equal(popup.hidden, true, "clicking away dismisses it");
	assert.equal(block.type, "implementation", "dismissing runs no action");
});

// The picker and the card meet here: the list is shared, the card is rebuilt by the commit, and
// focus has to end up in the field that replaces the one that was thrown away.
test("picking a body from the list on a card changes the block", () => {
	const { block, calls, element } = harness({ id: "b", type: "none", title: "note", level: 1, ...parts, contents: ["ls"] });
	const field = element.querySelector("[data-btype]");
	field.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
	const list = w.document.querySelector(".body-combo");
	assert.ok(list, "the shared list opened from the card's field");
	const shell = [...list.querySelectorAll(".combo-option")]
		.find((el) => el.querySelector(".combo-value").textContent === "shell");
	shell.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	assert.equal(block.type, "command", "the block became a command body");
	assert.ok(calls.includes("renderAll"), "and the card was repainted");
	assert.equal(list.hidden, true, "the list closed itself");
	assert.equal(w.document.activeElement, field, "focus stayed with the field the user was using");
});

test("the card's ? asks about the body this block has", () => {
	const { element } = harness(codeBlock());
	const help = element.querySelector("[data-body-help]");
	assert.ok(help, "the ? sits in the picker's row");
	assert.equal(help.getAttribute("aria-haspopup"), "dialog");
	assert.ok(help.getAttribute("aria-label").includes("c"), "and names the language in the field");
	click(help);
	const dialog = w.document.getElementById("blockHelpDialog");
	assert.ok(dialog && dialog.open, "it opens the help dialog");
	assert.ok(dialog.querySelector(".dialog-head").textContent.includes("c"));
	dialog.dispatchEvent(new w.Event("close"));
});

test("a prose body's ? asks a different question", () => {
	const { element } = harness({ id: "b", type: "none", title: "note", level: 1, ...parts, contents: ["ls"] });
	const help = element.querySelector("[data-body-help]");
	assert.ok(help.getAttribute("aria-label").includes(t("blocktype.none")), "named by the body, not by the block type string");
});

// Last on purpose: every test above drives handlers, and jsdom hides a handler that throws — which
// is how a missing import in this file's own subject once looked like a UI that merely did nothing.
test("no handler threw while driving the card", () => {
	assert.deepEqual(errors, []);
});
