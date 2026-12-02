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
const { blocksTextile } = await import("../../src/textile/generator.js");
const { textileOptions } = await import("../../src/textile/output-options.js");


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
	// an annotation with text in it, which is what takes the block's own fold away
	workPath: "/app",
	workPathTitle: "附記",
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

// Folding is no longer offered — the row only exists on a block that was stored folded, and what it
// is for is switching it off. That has to remove the row, which is why this repaints.
test("unfolding a stored block clears the flag and takes the row with it", () => {
	const stored = { id: "b", type: "log", title: "L", level: 1, ...parts, fold: true, contents: ["x"] };
	const { block, calls, element } = harness(stored);
	const fold = element.querySelector("[data-b-fold]");
	assert.ok(fold && fold.checked, "a stored fold gets the only switch there is");
	fold.checked = false;
	fold.dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(block.fold, false);
	assert.ok(calls.includes("renderAll"), "the badge and the row both go with the flag");
	assert.equal(harness(block).element.querySelector("[data-b-fold]"), null, "and it does not come back");
});

test("a block added today has no fold row to find", () => {
	const { element } = harness({ id: "b", type: "log", title: "L", level: 1, ...parts, contents: ["x"] });
	assert.equal(element.querySelector("[data-b-fold]"), null);
});

// An annotation is a collapse box, so it rules out the block's own fold. Typing decides that, and
// the switch has to follow the text in place: a repaint per keystroke is the stutter this file
// already pinned once for the old show/hide switch.
// Both boxes are {{collapse()}}, so a stored fold cannot survive someone describing the body.
test("typing an annotation takes a stored fold away, once", () => {
	const stored = codeBlock();
	stored.workPath = "";
	stored.fold = true;
	const { block, calls, element } = harness(stored);
	const annotation = element.querySelector("[data-work]");
	annotation.value = "/app";
	annotation.dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(block.workPath, "/app", "the annotation writes through as typed");
	assert.equal(block.fold, false, "two nested collapse boxes would not survive the preview");
	assert.ok(calls.includes("renderAll"), "the fold row disappears with the flag, so the card is rebuilt once");
});

test("typing in an unfolded block never rebuilds the card", () => {
	const plain = codeBlock();
	plain.workPath = "";
	const { calls, element } = harness(plain);
	element.querySelector("[data-work]").dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.ok(!calls.includes("renderAll"), "no fold to lose means no repaint per keystroke");
});

test("an annotation that takes the fold away also clears the stored flag", () => {
	const folded = codeBlock();
	folded.workPath = "";
	folded.fold = true;
	const { block, element } = harness(folded);
	const annotation = element.querySelector("[data-work]");
	annotation.value = "/app";
	annotation.dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(block.fold, false, "an unchecked box that still folds would be a lie the user cannot undo");
});

// Rendering alone never rewrites a stored block: a note that already has both flags keeps them until
// someone edits it, so opening a document cannot change what it writes out.
test("rendering a card does not drop a stored fold", () => {
	const stored = codeBlock();
	stored.fold = true;
	const { block, calls } = harness(stored);
	assert.equal(block.fold, true, "untouched");
	assert.deepEqual(calls, [], "and nothing was marked dirty");
});

// Description left the card and the annotation switch with it. The switch survives only where a note
// already recorded showWorkPath:false, and only as one visible way back to the annotation's text.
const diffUnit = () => ({
	id: "d",
	type: "implementation",
	title: "sensor.c",
	level: 1,
	workPath: "src/core",
	contents: [{ content: "+int s;", lang: "diff" }],
});

// A patch import files each unit under the directory its file came from, and the note prints
// {{collapse(工作路徑) for it. Calling the field that edits that heading 附记 left the card and the
// note naming the same thing differently.
test("a diff unit's card names the group after the path it holds", () => {
	const diff = harness(diffUnit());
	const code = harness(codeBlock());
	const caption = (element, selector) => element.querySelector(selector).closest("label").textContent;
	assert.ok(caption(diff.element, "[data-work]").includes(t("block.workPathDiff")), "the path field says path");
	assert.ok(caption(diff.element, "[data-work-title]").includes(t("block.workPathTitleDiff")), "and so does its heading");
	// A code block's same box is a remark; renaming it by association would be the same mistake twice.
	assert.ok(caption(code.element, "[data-work]").includes(t("block.workPath")), "a code block keeps 附記");
	assert.ok(!caption(code.element, "[data-work]").includes(t("block.workPathDiff")));
});

// The word shown when the heading is empty is the word the note will get -- empty is a choice with a
// visible consequence, rather than something to discover by typing.
test("an empty annotation heading shows what will be printed instead of storing one", () => {
	const { block, element } = harness(diffUnit());
	const field = element.querySelector("[data-work-title]");
	assert.equal(field.value, "", "the field is not filled in for the author");
	assert.equal(field.placeholder, t("block.workPathDiff"));
	assert.equal(block.workPathTitle ?? "", "");
});

// The defect this pins: painting a card used to bake the interface's label into workPathTitle, so one
// block printed two different headings depending on whether its card had been drawn yet, and every
// note carried a heading nobody typed.
test("painting a card writes nothing into the block", () => {
	const block = diffUnit();
	const before = blocksTextile([block], undefined, textileOptions());
	harness(block);
	harness(block);
	assert.equal(blocksTextile([block], undefined, textileOptions()), before, "the heading did not move");
	assert.equal(block.workPathTitle ?? "", "", "and nothing was stored while rendering");
});

test("a code card has no hide switch and no Description box", () => {
	const { element } = harness(codeBlock());
	assert.equal(element.querySelector("[data-show-work]"), null, "the annotation's text is the switch now");
	assert.equal(element.querySelector("[data-desc]"), null, "Description is gone from the card");
	assert.ok(element.querySelector("[data-work-title]"), "the annotation and its caption are still editable");
	assert.ok(element.querySelector("[data-work]"));
	// The group used to print the annotation's title as a heading directly above the field that
	// edits that title, and the field carries its own caption now, so it was the same word twice.
	assert.equal(element.querySelectorAll("[data-work-label]").length, 0);
});

test("a note saved with its annotation hidden keeps one way back", () => {
	const legacy = codeBlock();
	legacy.showWorkPath = false;
	const { block, calls, element } = harness(legacy);
	const workSwitch = element.querySelector("[data-show-work]");
	assert.ok(workSwitch, "the only block that still gets the switch");
	// A checkbox with no words beside it is what this control looked like for a long time: it was
	// the one switch whose meaning you had to already know. .field gives inputs width:100%, which is
	// how it ended up alone on a row of its own, so the label being present is the thing to pin.
	assert.ok(workSwitch.closest("label").textContent.includes(t("block.showWorkPath")),
		"the switch says what it switches");
	assert.equal(workSwitch.checked, false, "off, because that is how it was saved");
	assert.equal(block.workPath, "/app", "hiding an annotation never deleted its text");

	workSwitch.checked = true;
	workSwitch.dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(block.showWorkPath, undefined, "showing it forgets the flag: the block is under the rule from now on");
	assert.ok(calls.includes("changed"));
	assert.ok(!calls.includes("renderAll"), "and that is a local change");

	workSwitch.checked = false;
	workSwitch.dispatchEvent(new w.Event("change", { bubbles: true }));
	assert.equal(block.showWorkPath, false, "hiding it again keeps the text");
	assert.equal(block.workPath, "/app");
});

// The annotation is disclosed like the paragraphs around it, so a code card with nothing to annotate
// is the same height as every other card.
test("the annotation group is closed while it holds nothing", () => {
	const bare = codeBlock();
	bare.workPath = "";
	const details = harness(bare).element.querySelector("[data-work]").closest("details");
	assert.equal(details.open, false, "no text, nothing to disclose");

	const filled = harness(codeBlock()).element.querySelector("[data-work]").closest("details");
	assert.equal(filled.open, true, "text, so it opens on its own");

	const hidden = codeBlock();
	hidden.showWorkPath = false;
	const legacyDetails = harness(hidden).element.querySelector("[data-work]").closest("details");
	assert.equal(legacyDetails.open, true, "hidden text is still text — reachable without hunting");
});

// The annotation describes the body, so it sits with the title above the optional narration — even
// though the Textile still prints the lead-in first, because that is what stored notes already do.
// The content segments are the block's own payload, and nothing here drove them until now — which
// is how a sweep of edits removed all four of their handlers and the unit layer stayed green. Only
// the block object proves the handler is still attached.
test("every content segment writes through, including its own language", () => {
	const { block, element } = harness(codeBlock());
	const second = { content: "int y;", lang: "cpp" };
	block.contents.push(second);
	// re-render so the new segment's controls exist and are wired
	const { element: card } = harness(block);
	const areas = card.querySelectorAll("[data-cont-index]");
	assert.equal(areas.length, 2, "one textarea per segment");
	areas[1].value = "int z;";
	areas[1].dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(block.contents[1].content, "int z;", "segment two writes to segment two");
	assert.equal(block.contents[0].content, "int x;", "and leaves segment one alone");

	const lang = card.querySelector("[data-cont-lang=\"1\"]");
	assert.ok(lang, "a later segment carries its own language field");
	lang.value = "python";
	lang.dispatchEvent(new w.Event("input", { bubbles: true }));
	assert.equal(block.contents[1].lang, "python");
	assert.equal(block.contents[0].lang, "c", "the first segment's language is still the body field's");
});

test("duplicating and deleting a segment change the block", () => {
	// renderAll is a stub in this harness, so the buttons only catch up with the model when the card
	// is built again — which is what the real renderAll does after either of these clicks.
	const { block } = harness(codeBlock());
	click(harness(block).element.querySelector('[data-dup-content="0"]'));
	assert.equal(block.contents.length, 2, "duplicated next to its source");
	assert.deepEqual(block.contents[1], { content: "int x;", lang: "c" });

	click(harness(block).element.querySelector('[data-del-content="1"]'));
	assert.equal(block.contents.length, 1, "and removed again");

	click(harness(block).element.querySelector('[data-del-content="0"]'));
	assert.equal(block.contents.length, 1, "the last segment is cleared, never removed");
	assert.equal(block.contents[0].content, "");
});

// The fields are in the order the Textile prints them: lead-in, annotation, body. That used to be
// deliberately different (the annotation sat above the lead-in), which meant the card asked the
// questions in one order and answered them in another for no reason a reader could see.
test("the annotation group sits below 前面加一段說明, as the output orders them", () => {
	const { element } = harness(codeBlock());
	const annotation = element.querySelector("[data-work]");
	const intro = element.querySelector("[data-b-intro]");
	assert.ok(intro.compareDocumentPosition(annotation) & w.Node.DOCUMENT_POSITION_FOLLOWING,
		"lead-in first, annotation after");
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
