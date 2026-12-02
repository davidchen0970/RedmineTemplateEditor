// The body/language picker as it appears on a block card: one free-text field with a ▾ that opens
// the shared list, plus the part switches around it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canFold, createBlockElement, defaultTitle, renderContents } from "../../src/ui/editor/block-view.js";
import { t } from "../../src/i18n.js";
import { makeDom } from "../_dom.js";

const parts = { showTitle: true, fold: false, intro: "", outro: "" };

function card(block) {
	makeDom();
	return createBlockElement({ id: "b", level: 1, contents: ["x"], title: "", ...parts, ...block }, 1, { open: true });
}

test("the body field is one picker that also carries the language", () => {
	const element = card({ type: "implementation", contents: [{ content: "int x;", lang: "c" }] });
	const picker = element.querySelector("[data-btype]");
	assert.equal(picker.tagName, "INPUT", "free text, not a closed list");
	assert.equal(picker.value, "c", "the code body is named by its language");
	assert.equal(picker.getAttribute("role"), "combobox", "and says so before its behaviour is wired up");
	assert.ok(element.querySelector(".combo-toggle"), "with a toggle beside it");
});

// <datalist> is what this was before: its popup is positioned by the browser (which put it in the
// top-left corner of the viewport when the field was inside a modal dialog), and it filters by the
// value already in the field. Nothing here should grow one back.
test("no datalist is left behind", () => {
	const element = card({ type: "implementation", contents: [{ content: "int x;", lang: "c" }] });
	assert.equal(element.querySelector("[data-btype]").hasAttribute("list"), false, "the field points at nothing native");
	assert.equal(document.querySelectorAll("datalist").length, 0, "and no shared option list is appended");
});

test("only the second content segment onward carries its own language", () => {
	const element = card({ type: "implementation" });
	// The contents are a separate render step (block-renderer calls renderContents on the
	// element createBlockElement built).
	renderContents(element, {
		type: "implementation",
		contents: [{ content: "int x;", lang: "c" }, { content: "#include", lang: "cpp" }],
	});
	const langFields = element.querySelectorAll("[data-cont-lang]");
	assert.equal(langFields.length, 1, "the first segment's language is the picker above");
	assert.equal(langFields[0].dataset.contLang, "1");
	assert.equal(langFields[0].value, "cpp");
});

test("the summary names the body and marks a folded block", () => {
	const plain = card({ type: "image", contents: ["a.png"] });
	assert.equal(plain.querySelector(".block-type-label").textContent, t("blocktype.image"), "the body is named on the summary");
	assert.equal(plain.querySelector(".block-fold-label"), null, "not folded, no badge");

	const folded = card({ type: "log", contents: ["x"], fold: true });
	assert.ok(folded.querySelector(".block-fold-label"), "a folded block says so");
});

// The dialog's field is empty for a new block, so the card has to carry the hint: without it an
// unnamed block is a blank input with nothing to say what belongs there.
test("the title field hints at the body's usual name without storing it", () => {
	const field = (block) => card(block).querySelector("[data-btitle]");
	assert.equal(field({ type: "implementation", title: "", contents: ["x"] }).getAttribute("placeholder"), "api.c");
	assert.equal(field({ type: "command", title: "", contents: ["ls"] }).getAttribute("placeholder"), t("blocktitle.command"));
	assert.equal(field({ type: "log", title: "", contents: ["x"] }).getAttribute("placeholder"), t("blocktitle.log"));
	const named = field({ type: "implementation", title: "sol-main.cpp", contents: ["x"] });
	assert.equal(named.value, "sol-main.cpp", "a name that exists is the value, not the hint");
	assert.equal(named.getAttribute("placeholder"), "api.c", "and the hint is still there for when it is cleared");
});

test("a body that already carries a box cannot be folded", () => {
	assert.equal(canFold({ type: "command" }), true);
	assert.equal(canFold({ type: "none" }), true);
	assert.equal(canFold({ type: "image" }), true);
	assert.equal(canFold({ type: "mermaid" }), false);
	// An implementation body carries a box only when its annotation has text to print.
	assert.equal(canFold({ type: "implementation", workPath: "/app" }), false, "an annotation prints a box");
	assert.equal(canFold({ type: "implementation", workPath: "" }), true, "no annotation, boxable body");
	assert.equal(canFold({ type: "implementation", workPath: "   \n" }), true, "whitespace is not text");
	assert.equal(canFold({ type: "implementation", workPath: "/app", showWorkPath: false }), true,
		"a note saved with the annotation hidden prints no box");

	// The switch is gone for everyone who has no fold stored — and a block that does have one is
	// never shown a disabled switch, because then a stored collapse box could not be undone.
	assert.equal(card({ type: "mermaid", contents: ["graph TD;"] }).querySelector("[data-b-fold]"), null,
		"an unfolded block has no fold row at all");
	const awkward = card({ type: "mermaid", contents: ["graph TD;"], fold: true });
	const switchOn = awkward.querySelector("[data-b-fold]");
	assert.equal(switchOn.checked, true, "a stored fold shows itself");
	assert.equal(switchOn.disabled, false, "and can always be switched off");
	assert.ok(switchOn.title.length > 0, "with the reason why that is a good idea here");
});

// A comment typed inside the card's template literal is not a comment: it becomes a text node, and a
// card that renders its own source is the kind of thing no selector-based test ever notices.
test("the card body holds no stray text of its own", () => {
	for (const type of ["implementation", "command", "none", "image"]) {
		const collapsible = card({ type, title: "T", contents: ["x"] }).querySelector("[data-block-collapsible]");
		const stray = [...collapsible.childNodes]
			.filter((node) => node.nodeType === 3 && node.textContent.trim())
			.map((node) => node.textContent.trim().slice(0, 40));
		assert.deepEqual(stray, [], `${type}: only elements are allowed between the fields`);
	}
});

test("the card shows the parts, opening only the ones with text", () => {
	const element = card({ type: "command", title: "run", intro: "先確認服務在跑" });
	assert.equal(element.querySelector("[data-b-showtitle]").checked, true);
	assert.equal(element.querySelector("[data-b-intro]").value, "先確認服務在跑");
	assert.equal(element.querySelector("[data-b-intro]").closest("details").open, true, "a part with text starts open");
	assert.equal(element.querySelector("[data-b-outro]").closest("details").open, false, "an empty part stays folded away");
});

test("the level field rides the title row rather than a row of its own", () => {
	const element = card({ type: "command", title: "run", contents: ["ls"] });
	const level = element.querySelector("[data-blevel]");
	const header = element.querySelector(".field-header");
	assert.equal(level.closest(".field-header"), header, "所在層級 belongs with the heading it deepens");
	assert.ok(header.querySelector("[data-b-showtitle]"), "beside the title-line switch");
	assert.ok(header.textContent.includes(t("block.level")));
	assert.equal(element.querySelectorAll(".grid-2").length, 0, "which frees the body field to a full row");
});

test("default titles still follow the resolved body", () => {
	assert.equal(defaultTitle("implementation"), "api.c");
	assert.equal(defaultTitle("command"), t("blocktitle.command"));
	assert.equal(defaultTitle("mermaid"), t("blocktitle.mermaid"));
	assert.equal(defaultTitle("image"), "");
	assert.equal(defaultTitle("no-such-body"), "");
});
