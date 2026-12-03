import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const KEY = "settings.blockLevelVisible";

async function setup(body = `<button id="blockLevelToggle" type="button"></button>`, stored) {
	const { w } = makeDom(body);
	if (stored !== undefined) w.localStorage.setItem(KEY, stored);
	const { setupBlockLevelToggle } = await import("../../src/ui/theme/block-level.js");
	const { t } = await import("../../src/i18n.js");
	return { w, button: w.document.getElementById("blockLevelToggle"), api: setupBlockLevelToggle(KEY), t };
}

test("the level toggle offers to hide the levels while they are showing", async () => {
	const { button, api, t } = await setup();
	assert.equal(api.isVisible(), true, "nothing stored means the levels are visible");
	assert.equal(button.textContent, t("blockLevel.hide"));
});

test("a stored 0 comes back as hidden, and the button offers to show them", async () => {
	const { button, api, t } = await setup(`<button id="blockLevelToggle" type="button"></button>`, "0");
	assert.equal(api.isVisible(), false);
	assert.equal(button.textContent, t("blockLevel.show"));
});

test("one click flips the setting, writes it down and tells whoever asked", async () => {
	const { w, button, api, t } = await setup();
	const seen = [];
	api.onChange((visible) => seen.push(visible));

	button.click();
	assert.equal(api.isVisible(), false);
	assert.equal(w.localStorage.getItem(KEY), "0", "the choice has to survive a reload");
	assert.equal(button.textContent, t("blockLevel.show"));
	assert.deepEqual(seen, [false]);

	button.click();
	assert.equal(api.isVisible(), true);
	assert.equal(w.localStorage.getItem(KEY), "1");
	assert.equal(button.textContent, t("blockLevel.hide"));
	assert.deepEqual(seen, [false, true], "the second click is a real flip, not a repeat");
});

test("the toggle re-labels itself when the language changes under it", async () => {
	const { w, button, api, t } = await setup();
	const { setLocale, getLocale } = await import("../../src/i18n.js");
	const before = getLocale();
	const other = before === "zh" ? "en" : "zh";

	try {
		button.textContent = "stale words";
		setLocale(other);

		assert.equal(getLocale(), other);
		assert.equal(button.textContent, t("blockLevel.hide"), "the new language's words, same setting");
		assert.equal(api.isVisible(), true, "re-labelling does not touch the preference");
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

test("a shell without the button still gets a usable handle", async () => {
	const { api } = await setup(`<div>no toggle here</div>`);
	assert.equal(api.isVisible(), true, "with nothing to hide behind, the levels count as shown");
	assert.doesNotThrow(() => api.onChange(() => {}));
});
