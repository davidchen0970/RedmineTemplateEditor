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

test("rendering a card does not drop a stored fold", () => {
	const stored = codeBlock();
	stored.fold = true;
	const { block, calls } = harness(stored);
	assert.equal(block.fold, true, "untouched");
	assert.deepEqual(calls, [], "and nothing was marked dirty");
});

const diffUnit = () => ({
	id: "d",
	type: "implementation",
	title: "sensor.c",
	level: 1,
	workPath: "src/core",
	contents: [{ content: "+int s;", lang: "diff" }],
});

test("a diff unit's card names the group after the path it holds", () => {
	const diff = harness(diffUnit());
	const code = harness(codeBlock());
	const caption = (element, selector) => element.querySelector(selector).closest("label").textContent;
	assert.ok(caption(diff.element, "[data-work]").includes(t("block.workPathDiff")), "the path field says path");
	assert.ok(caption(diff.element, "[data-work-title]").includes(t("block.workPathTitleDiff")), "and so does its heading");
	assert.ok(caption(code.element, "[data-work]").includes(t("block.workPath")), "a code block keeps 附記");
	assert.ok(!caption(code.element, "[data-work]").includes(t("block.workPathDiff")));
});

test("an empty annotation heading shows what will be printed instead of storing one", () => {
	const { block, element } = harness(diffUnit());
	const field = element.querySelector("[data-work-title]");
	assert.equal(field.value, "", "the field is not filled in for the author");
	assert.equal(field.placeholder, t("block.workPathDiff"));
	assert.equal(block.workPathTitle ?? "", "");
});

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
	assert.equal(element.querySelectorAll("[data-work-label]").length, 0);
});

test("a note saved with its annotation hidden keeps one way back", () => {
	const legacy = codeBlock();
	legacy.showWorkPath = false;
	const { block, calls, element } = harness(legacy);
	const workSwitch = element.querySelector("[data-show-work]");
	assert.ok(workSwitch, "the only block that still gets the switch");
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

test("every content segment writes through, including its own language", () => {
	const { block, element } = harness(codeBlock());
	const second = { content: "int y;", lang: "cpp" };
	block.contents.push(second);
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

test("the annotation group sits below the intro field, as the output orders them", () => {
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

test("no handler threw while driving the card", () => {
	assert.deepEqual(errors, []);
});
