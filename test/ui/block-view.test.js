// The body/language picker as it appears on a block card: one free-text field backed by a
// single shared datalist, plus the part switches around it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canFold, createBlockElement, defaultTitle, renderContents } from "../../src/ui/editor/block-view.js";
import { CODE_LANGUAGES } from "../../src/ui/editor/body-choice.js";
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
	assert.equal(picker.getAttribute("list"), "bodyChoiceList", "with suggestions attached");
});

test("the suggestion list is created once and offers the languages", () => {
	makeDom();
	createBlockElement({ id: "a", type: "command", title: "", contents: ["ls"], level: 1, ...parts }, 1, {});
	const second = createBlockElement({ id: "b", type: "log", title: "", contents: ["x"], level: 1, ...parts }, 1, {});
	assert.ok(second.querySelector("[data-btype]"), "a second card renders");
	const lists = document.querySelectorAll("datalist#bodyChoiceList");
	assert.equal(lists.length, 1, "one shared datalist, not one per card");
	const offered = [...lists[0].options].map((option) => option.value);
	for (const language of CODE_LANGUAGES) assert.ok(offered.includes(language), `${language} is suggested`);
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

test("a body that already carries a box cannot be folded", () => {
	assert.equal(canFold({ type: "command" }), true);
	assert.equal(canFold({ type: "none" }), true);
	assert.equal(canFold({ type: "image" }), true);
	assert.equal(canFold({ type: "mermaid" }), false);
	assert.equal(canFold({ type: "implementation", showWorkPath: true }), false);
	assert.equal(canFold({ type: "implementation", showWorkPath: undefined }), false, "the working path shows by default");
	assert.equal(canFold({ type: "implementation", showWorkPath: false }), true, "hidden path, boxable body");

	const element = card({ type: "mermaid", contents: ["graph TD;"] });
	assert.ok(element.querySelector("[data-b-fold]").disabled, "the card disables the switch");
	assert.ok(element.querySelector("[data-b-fold]").title.length > 0, "and says why");
});

test("the card shows the parts, opening only the ones with text", () => {
	const element = card({ type: "command", title: "run", intro: "先確認服務在跑" });
	assert.equal(element.querySelector("[data-b-showtitle]").checked, true);
	assert.equal(element.querySelector("[data-b-intro]").value, "先確認服務在跑");
	assert.equal(element.querySelector("[data-b-intro]").closest("details").open, true, "a part with text starts open");
	assert.equal(element.querySelector("[data-b-outro]").closest("details").open, false, "an empty part stays folded away");
});

test("default titles still follow the resolved body", () => {
	assert.equal(defaultTitle("implementation"), "api.c");
	assert.equal(defaultTitle("command"), t("blocktitle.command"));
	assert.equal(defaultTitle("mermaid"), t("blocktitle.mermaid"));
	assert.equal(defaultTitle("image"), "");
	assert.equal(defaultTitle("no-such-body"), "");
});
