import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

let fresh = 0;
const freshModule = (path) => import(`../../src/ui/${path}.js?case=${++fresh}`);

const MARKUP = `
	<span class="field-help-host"><label class="field"><span>Summary</span><textarea id="summary"></textarea></label>
		<button type="button" class="field-help-btn" data-field-help="summary" aria-haspopup="dialog">?</button></span>
	<span class="field-help-host"><label class="field"><span>Content</span><textarea data-cont-index="0"></textarea></label>
		<button type="button" class="field-help-btn" data-field-help="blockContent" data-help-body="log" data-help-word="log">?</button></span>
	<div id="toast"></div>`;

async function harness() {
	const { w, counts, errors } = makeDom(MARKUP);
	const help = await freshModule("editor/field-help");
	const dialogModule = await freshModule("dialogs/field-help-dialog");
	const { openBlockHelp } = await freshModule("dialogs/block-help-dialog");
	help.installFieldHelp({
		openBodyHelp: (type, trigger, word) => openBlockHelp(type, { word, trigger }),
		openFullHelp: (field) => dialogModule.openFieldHelpDialog(field),
	});
	const doc = w.document;
	const pop = () => doc.querySelector(".field-help-pop");
	return {
		w, doc, counts, errors, open: dialogModule.openFieldHelpDialog, fieldSampleTextile: help.fieldSampleTextile,
		pop,
		dialog: () => doc.getElementById("fieldHelpDialog"),
		article: () => doc.getElementById("blockHelpDialog"),
		btn: (key) => doc.querySelector(`[data-field-help="${key}"]`),
		popIsOpen: () => Boolean(pop()) && !pop().hidden,
		click: (node) => node.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })),
		event: (name) => new w.Event(name, { bubbles: true }),
		expand: () => pop().querySelector('[data-role="expand"]'),
	};
}

const { formFieldHelpZh } = await import("../../src/content/form-field-help-zh.js");
const { formFieldHelpEn } = await import("../../src/content/form-field-help-en.js");
const { textileToPreviewHtml } = await import("../../src/textile/preview.js");
const { FIELD_HELP_KEYS } = await import("../../src/ui/editor/field-help.js");
const { getLocale, setLocale, t } = await import("../../src/i18n.js");
const entry = (key) => (getLocale() === "en" ? formFieldHelpEn : formFieldHelpZh)[key];

test("the popover offers to expand every field it explains", async () => {
	const h = await harness();
	for (const key of FIELD_HELP_KEYS) {
		const host = h.doc.createElement("span");
		host.className = "field-help-host";
		host.innerHTML = `<label class="field"><span>x</span><textarea></textarea></label>`
			+ `<button type="button" class="field-help-btn" data-field-help="${key}">?</button>`;
		h.doc.body.appendChild(host);
		h.click(host.querySelector("[data-field-help]"));
		assert.ok(h.expand(), `${key}: its help cannot be expanded into a dialog`);
		h.doc.body.removeChild(host);
	}
});

test("expanding opens the same article in a dialog", async () => {
	const h = await harness();
	h.click(h.btn("summary"));
	h.click(h.expand());

	const dialog = h.dialog();
	assert.ok(dialog, "the expanded view is a real dialog");
	assert.equal(dialog.open, true);
	assert.equal(h.counts.showed, 1, "showModal() was called once");
	assert.equal(dialog.querySelector(".dialog-head").textContent, t("formhelp.heading", { field: t(entry("summary").labelKey) }));
	assert.equal(dialog.querySelector(".field-help-why").textContent, entry("summary").why);
	assert.deepEqual(
		[...dialog.querySelectorAll(".field-help-tips li")].map((li) => li.textContent),
		entry("summary").tips,
	);
	assert.equal(dialog.querySelector(".field-help-output").textContent, h.fieldSampleTextile(entry("summary").sample, ""));
	assert.equal(dialog.querySelector('[data-role="close"]').textContent, t("close"));
	assert.ok(!h.popIsOpen(), "the popover stepped aside for the dialog");
});

test("the expanded dialog is one node for the whole application", async () => {
	const h = await harness();
	h.click(h.btn("summary"));
	h.click(h.expand());
	const first = h.dialog();
	h.click(h.btn("blockContent"));
	h.click(h.expand());
	assert.equal(h.dialog(), first, "the next field reuses it instead of stacking another");
	assert.equal(h.doc.querySelectorAll("dialog#fieldHelpDialog").length, 1);
	assert.match(h.dialog().querySelector(".field-help-output").textContent, /<pre><code class="log">/);
});

test("closing the dialog hands focus back to the ? it came from", async () => {
	const h = await harness();
	Object.defineProperty(h.w.HTMLDialogElement.prototype, "getAnimations", { configurable: true, value: () => [] });
	const button = h.btn("summary");
	button.focus();
	h.click(button);
	h.click(h.expand());
	h.dialog().querySelector('[data-role="close"]').click();
	assert.ok(h.dialog().classList.contains("closing"), "it leaves by the animated exit, not by vanishing");
	assert.equal(h.counts.closed, 0, "the close waits for the exit animation, like every other dialog");
	h.dialog().dispatchEvent(h.event("animationend"));
	assert.equal(h.counts.closed, 1, "and it really closed once the exit was seen");
	h.dialog().dispatchEvent(h.event("close"));
	assert.equal(h.doc.activeElement, button, "focus went back to the ? that opened it");
});

test("the content field's dialog still reaches the body article", async () => {
	const h = await harness();
	h.click(h.btn("blockContent"));
	h.click(h.expand());
	const article = h.dialog().querySelector('[data-role="article"]');
	assert.ok(article, "the expanded content help keeps the article link");
	h.click(article);
	assert.ok(h.article(), "the body article opened");
	assert.match(h.article().querySelector(".dialog-head").textContent, /log/, "for the body the box is using");
});

test("the expanded dialog shows the note as Redmine will render it", async () => {
	const h = await harness();
	h.click(h.btn("summary"));
	h.click(h.expand());

	const sample = h.fieldSampleTextile(entry("summary").sample, "");
	const preview = h.dialog().querySelector('[data-role="preview"]');
	assert.ok(preview, "the expanded help shows the rendered result, not only its Textile");
	assert.equal(preview.innerHTML, textileToPreviewHtml(sample), "rendered by the app's own preview, not a second parser");
	assert.ok(preview.querySelectorAll("li").length >= 2, "the bullets really came out as a list");

	const fidelity = h.dialog().querySelector('[data-role="fidelityNote"]');
	assert.ok(fidelity, "a rendered preview says whose rendering it is");
	assert.equal(fidelity.textContent, t("formhelp.previewNote"));
	assert.equal(fidelity.hidden, false, "and it says so whether or not a diagram is on screen");
});

test("the popover stays the quick look: source only, no rendered block", async () => {
	const h = await harness();
	h.click(h.btn("summary"));
	assert.ok(h.pop().querySelector(".field-help-output"), "the popover keeps the Textile");
	assert.equal(h.pop().querySelector(".field-help-preview"), null, "and leaves the picture for the expanded view");
});

test("a diagram box's preview says the chart is drawn by the CDN component", async () => {
	const h = await harness();
	h.open({ key: "blockContent", body: "mermaid" });
	const preview = h.dialog().querySelector('[data-role="preview"]');
	assert.ok(preview.querySelector(".mermaid"), "the mermaid body reaches the preview as a diagram host");
	const note = h.dialog().querySelector('[data-role="previewNote"]');
	assert.equal(note.hidden, false, "while it is still the diagram's own source, the reader is told why");
});

test("the expanded dialog shows the selection menu too", async () => {
	const h = await harness();
	h.click(h.btn("summary"));
	h.click(h.expand());
	assert.equal(h.dialog().querySelectorAll(".field-help-selection").length, 1);
	assert.equal(h.dialog().querySelector(".field-help-selection").textContent, t("formhelp.selectionNote"));
});

test("the expanded dialog only vouches for markup where the frame reads it", async () => {
	const h = await harness();
	const promised = { none: true, command: false, diff: false, log: false, mermaid: false, image: false, implementation: false };
	for (const [body, vouched] of Object.entries(promised)) {
		h.open({ key: "blockContent", body });
		assert.equal(
			h.dialog().querySelectorAll(".field-help-selection").length,
			vouched ? 1 : 0,
			`a ${body} box: ${vouched ? "Redmine reads the markup, so the copy may say so" : "the frame keeps it literal, so the copy must not offer it"}`,
		);
	}
	h.open({ key: "blockWork" });
	assert.equal(
		h.dialog().querySelectorAll(".field-help-selection").length,
		0,
		"the annotation grows a shell frame whatever body the block uses",
	);
});

test("an unknown field has nothing to expand", async () => {
	const h = await harness();
	assert.equal(h.open({ key: "no-such-field" }), null);
	assert.equal(h.dialog(), null, "no empty dialog was built for a field with no copy");
});

test("the expanded dialog changes language with the interface while it is open", async () => {
	const h = await harness();
	h.click(h.btn("summary"));
	h.click(h.expand());
	const previous = getLocale();
	const next = previous === "en" ? "zh" : "en";
	try {
		setLocale(next);
		assert.equal(
			h.dialog().querySelector(".field-help-why").textContent,
			(next === "en" ? formFieldHelpEn : formFieldHelpZh).summary.why,
			"the open dialog redraws in the new language",
		);
		assert.equal(h.dialog().querySelector('[data-role="close"]').textContent, t("close"));
	} finally {
		setLocale(previous);
	}
});

test("a field's own name wins over the dictionary label in the heading", async () => {
	const h = await harness();
	h.open({ key: "envValue", name: "BIOS Version" });
	assert.equal(
		h.dialog().querySelector(".dialog-head").textContent,
		t("formhelp.heading", { field: "BIOS Version" }),
		"an environment item is named by the user, not by a dictionary",
	);
});

test("driving the expanded help never threw inside a listener", async () => {
	const h = await harness();
	h.click(h.btn("summary"));
	h.click(h.expand());
	assert.deepEqual(h.errors, []);
});
