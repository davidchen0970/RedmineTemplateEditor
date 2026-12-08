import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { makeDom } from "../_dom.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const KEY = "settings.helpVisible";
const TOGGLE = `<button id="helpToggle" type="button"></button>`;

async function setup(body = TOGGLE, stored) {
	const { w } = makeDom(body);
	if (stored !== undefined) w.localStorage.setItem(KEY, stored);
	const { setupHelpVisibility } = await import("../../src/ui/theme/help-visibility.js");
	const { t } = await import("../../src/i18n.js");
	return { w, button: w.document.getElementById("helpToggle"), api: setupHelpVisibility(KEY), t };
}

test("the switch offers to hide the ? while they are showing", async () => {
	const { w, button, api, t } = await setup();
	assert.equal(api.isVisible(), true, "nothing stored means the ? are showing");
	assert.equal(button.textContent, t("help.hide"));
	assert.equal(w.document.body.dataset.help, "on", "the page says out loud what the switch decided");
});

test("a stored 0 comes back as hidden, and the switch offers to show them", async () => {
	const { w, button, api, t } = await setup(TOGGLE, "0");
	assert.equal(api.isVisible(), false);
	assert.equal(button.textContent, t("help.show"));
	assert.equal(w.document.body.dataset.help, "off", "hidden from the first paint, not a frame after it");
});

test("one click flips the setting, writes it down and tells whoever asked", async () => {
	const { w, button, api, t } = await setup();
	const seen = [];
	api.onChange((visible) => seen.push(visible));

	button.click();
	assert.equal(api.isVisible(), false);
	assert.equal(w.localStorage.getItem(KEY), "0", "the choice has to survive a reload");
	assert.equal(button.textContent, t("help.show"));
	assert.equal(w.document.body.dataset.help, "off");
	assert.deepEqual(seen, [false]);

	button.click();
	assert.equal(api.isVisible(), true);
	assert.equal(w.localStorage.getItem(KEY), "1");
	assert.equal(button.textContent, t("help.hide"));
	assert.equal(w.document.body.dataset.help, "on");
	assert.deepEqual(seen, [false, true], "the second click is a real flip, not a repeat");
});

test("the switch re-labels itself when the language changes under it", async () => {
	const { w, button, api } = await setup(TOGGLE, "0");
	const { setLocale, getLocale, t } = await import("../../src/i18n.js");
	const before = getLocale();
	const other = before === "zh" ? "en" : "zh";

	try {
		button.textContent = "stale words";
		setLocale(other);

		assert.equal(getLocale(), other);
		assert.equal(button.textContent, t("help.show"), "the new language's words, same setting");
		assert.equal(api.isVisible(), false, "re-labelling does not touch the preference");
		assert.equal(w.document.body.dataset.help, "off", "nor does it let the ? back in");
	} finally {
		setLocale(before);
		w.localStorage.setItem("redmine.locale", before);
	}
});

test("every subscriber hears the flip, in the order they asked", async () => {
	const { button, api } = await setup();
	const order = [];
	api.onChange(() => order.push("first"));
	api.onChange(() => order.push("second"));
	button.click();
	assert.deepEqual(order, ["first", "second"]);
});

test("a shell without the switch still gets a usable handle", async () => {
	const { api } = await setup(`<div>no switch here</div>`);
	assert.equal(api.isVisible(), true, "with nothing to switch by, the ? count as shown");
	assert.doesNotThrow(() => api.onChange(() => {}));
});

test("the off switch hides both kinds of ?, whichever file drew them", async () => {
	const css = readFileSync(join(ROOT, "assets/styles/forms-components.css"), "utf8");
	const hidden = /body\[data-help="off"\]\s+\.field-help-btn,\s*body\[data-help="off"\]\s+\.body-help-btn\s*\{[^}]*display:\s*none/.test(css);
	assert.ok(
		hidden,
		"one body[data-help=off] rule has to cover the field's ? (.field-help-btn) and the body picker's ? (.body-help-btn) together - the second lives in editor-blocks.css, so a rule for one class alone silently leaves the other behind",
	);

	const picker = readFileSync(join(ROOT, "src/ui/editor/body-combo.js"), "utf8");
	assert.match(picker, /class="body-help-btn" data-body-help/, "the body picker's ? still carries the class that rule hides");
});
