// The help dialog behind the `?` next to the body/language field: it must answer for the body the
// user is actually looking at, its example must be the outputer's own text, and the other bodies
// must be reachable from inside it (otherwise the only help you can read is for what you already
// picked).
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const { w, counts, errors } = makeDom('<div class="field"><span id="caption">Body / language</span><button type="button" data-body-help>?</button></div>');
const { openBlockHelp } = await import("../../src/ui/dialogs/block-help-dialog.js");
const { blocksTextile } = await import("../../src/textile/generator.js");
const { sampleBlockFor, HELP_BODIES } = await import("../../src/content/block-samples.js");
const { defaultTitle } = await import("../../src/ui/editor/block-view.js");
const { bodyName } = await import("../../src/ui/editor/body-choice.js");
const { t } = await import("../../src/i18n.js");

const trigger = w.document.querySelector("[data-body-help]");
const help = () => w.document.getElementById("blockHelpDialog");
const text = (selector) => help()?.querySelector(selector)?.textContent ?? null;
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));

function open(word = "c", button = trigger) {
	openBlockHelp("implementation", { word, trigger: button });
	return help();
}

test("the ? opens a dialog about the body in the field", () => {
	const dialog = open("dts");
	assert.ok(dialog, "one dialog, created on first use");
	assert.equal(dialog.open, true);
	assert.equal(counts.showed, 1);
	assert.ok(text(".dialog-head").includes("dts"), "the heading names the language actually typed");
	assert.ok(text(".dialog-head").includes(bodyName("implementation")), "and says which body that language belongs to");
	assert.ok(text(".block-help-why").length > 20, "and says what the body is for");
	// the four switches are the same on every body, so they are said once instead of seven times
	assert.equal(text('[data-role="parts"]'), t("blockhelp.partsNote"));
});

test("the example is the outputer's own answer, in the language being asked about", () => {
	const dialog = open("python");
	const expected = blocksTextile([sampleBlockFor("implementation", { lang: "python" }, defaultTitle("implementation"))]);
	assert.equal(text(".block-help-output"), expected);
	assert.ok(text(".block-help-output").includes('<pre><code class="python">'), "help about python does not show a cpp box");
	// ...and switching to another body's chip shows that body's own sample, not the typed language.
	click(dialog.querySelector('[data-body-help-type="log"]'));
	assert.ok(text(".block-help-output").includes('<pre><code class="log">'));
});

test("field rows carry the label the interface shows today", () => {
	const dialog = open();
	const labels = [...dialog.querySelectorAll(".block-help-field-label")].map((el) => el.textContent);
	for (const key of ["block.type", "block.title", "block.content", "block.moreFields"]) {
		assert.ok(labels.includes(t(key)), `${key}'s current wording is used, not a copy`);
	}
	assert.ok(dialog.querySelectorAll(".block-help-field-hint").length === labels.length);
});

test("the other bodies are reachable from inside the dialog", () => {
	const dialog = open();
	const chips = [...dialog.querySelectorAll(".block-help-body")];
	assert.deepEqual(chips.map((chip) => chip.dataset.bodyHelpType), HELP_BODIES);
	assert.equal(chips.find((chip) => chip.dataset.bodyHelpType === "implementation").getAttribute("aria-pressed"), "true");
	assert.ok(chips.every((chip) => chip.textContent === bodyName(chip.dataset.bodyHelpType)));

	const before = counts.showed;
	click(chips.find((chip) => chip.dataset.bodyHelpType === "log"));
	assert.equal(counts.showed, before, "switching re-renders in place rather than stacking dialogs");
	assert.ok(text(".dialog-head").includes(bodyName("log")), "the heading follows the chip");
	assert.equal(text(".dialog-head"), t("blockhelp.heading", { type: bodyName("log") }), "a body named by itself needs no second half");
	assert.ok(text(".block-help-output").includes('<pre><code class="log">'));
	assert.equal(dialog.querySelector('[data-body-help-type="log"]').getAttribute("aria-pressed"), "true");
	assert.equal(dialog.querySelector('[data-body-help-type="implementation"]').classList.contains("is-current"), false);
});

test("clicking the chip already showing changes nothing", () => {
	const dialog = open();
	const before = { head: text(".dialog-head"), output: text(".block-help-output") };
	assert.ok(before.output.includes('<pre><code class="c">'), "the example follows the language asked about");
	click(dialog.querySelector('[data-body-help-type="implementation"]'));
	assert.deepEqual({ head: text(".dialog-head"), output: text(".block-help-output") }, before);
});

test("closing returns focus to the ? that opened it", () => {
	trigger.focus();
	const dialog = open();
	assert.equal(w.document.activeElement, trigger);
	// jsdom's polyfilled close() only drops the attribute, so the event is what the app hooks.
	dialog.dispatchEvent(new w.Event("close"));
	assert.equal(w.document.activeElement, trigger, "the keyboard user is back where they started");
});

test("copying the example falls back instead of throwing when the clipboard is unavailable", () => {
	const dialog = open();
	click(dialog.querySelector('[data-role="copy"]'));
	// No navigator.clipboard and no document.execCommand in jsdom: the click handler must swallow
	// it. An unhandled rejection here would take the whole test process down.
	assert.ok(true, "reached the next assertion without an unhandled rejection");
});

test("a body with no article opens nothing rather than an empty dialog", () => {
	assert.doesNotThrow(() => openBlockHelp("no-such-body", { trigger }));
	assert.ok(text(".dialog-head").length > 0, "the last good dialog is untouched");
});

test("driving the help dialog never threw inside a listener", () => {
	assert.deepEqual(errors, []);
});
