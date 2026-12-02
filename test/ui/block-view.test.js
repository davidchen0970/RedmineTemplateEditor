import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_TYPES, canFold, createBlockElement, defaultTitle, label } from "../../src/ui/editor/block-view.js";
import { makeDom } from "../_dom.js";

test("the picker lists bodies only — the parts are switches, not extra types", () => {
	assert.deepEqual(BLOCK_TYPES, ["implementation", "command", "diff", "log", "mermaid", "image", "none"]);
});

test("every body has a translated label and a default title", () => {
	for (const type of BLOCK_TYPES) {
		assert.notEqual(label(type), type, `${type} resolves to a dictionary label`);
		assert.equal(typeof defaultTitle(type), "string", `${type} has a default title`);
	}
});

test("unknown types fall back to their own name instead of throwing", () => {
	assert.equal(label("no-such-body"), "no-such-body");
	assert.equal(defaultTitle("no-such-body"), "");
});

function card(block) {
	makeDom();
	return createBlockElement(block, 1, { open: true });
}

test("the card shows the four parts around the body", () => {
	const element = card({
		id: "b", type: "command", title: "run", contents: ["ls"], level: 1,
		showTitle: true, fold: false, intro: "先確認服務在跑", outro: "",
	});
	assert.ok(element.querySelector("[data-b-showtitle]"), "the title-line switch is there");
	assert.equal(element.querySelector("[data-b-showtitle]").checked, true);
	assert.equal(element.querySelector("[data-b-fold]").checked, false, "not folded by default");
	assert.equal(element.querySelector("[data-b-intro]").value, "先確認服務在跑");
	assert.equal(element.querySelector("[data-b-intro]").closest("details").open, true, "a part with text starts open");
	assert.equal(element.querySelector("[data-b-outro]").closest("details").open, false, "an empty part stays folded away");
});

test("a folded block says so on its summary line", () => {
	const element = card({
		id: "b", type: "log", title: "L", contents: ["x"], level: 1,
		showTitle: true, fold: true, intro: "", outro: "",
	});
	assert.ok(element.querySelector("[data-block-toggle] .block-fold-label"), "the summary carries a folded badge");
});

test("a mermaid body gets no fold switch", () => {
	const element = card({
		id: "b", type: "mermaid", title: "flow", contents: ["graph TD;"], level: 1,
		showTitle: true, fold: false, intro: "", outro: "",
	});
	assert.ok(element.querySelector("[data-b-fold]").disabled, "diagrams cannot be boxed");
	assert.ok(element.querySelector("[data-b-fold]").title.length > 0, "and the disabled switch says why");
});

// A collapse box closes at the first "}}", so a body carrying one of its own cannot be
// boxed: a diagram always does, code does while its working path is shown.
test("canFold refuses to box a body that already contains a box", () => {
	assert.equal(canFold({ type: "command" }), true);
	assert.equal(canFold({ type: "none" }), true);
	assert.equal(canFold({ type: "image" }), true);
	assert.equal(canFold({ type: "mermaid" }), false);
	assert.equal(canFold({ type: "implementation", showWorkPath: true }), false);
	assert.equal(canFold({ type: "implementation", showWorkPath: undefined }), false, "the working path shows by default");
	assert.equal(canFold({ type: "implementation", showWorkPath: false }), true, "hidden path, boxable body");
});
