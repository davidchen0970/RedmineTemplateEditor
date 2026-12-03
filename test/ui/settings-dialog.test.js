import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

test("settings: builds rows, opens from #settingsOpen, closes on backdrop", async () => {
	const { w, counts } = makeDom(`
		<button id="langToggle" type="button"></button>
		<button id="themeToggle" type="button"></button>
		<button id="shortcutHelp" type="button"></button>
		<button id="settingsOpen" type="button">設定</button>
	`);
	const { setupSettingsDialog } = await import("../../src/ui/dialogs/settings-dialog.js");

	const dialog = setupSettingsDialog();

	assert.ok(w.document.body.contains(dialog));
	assert.ok(dialog.classList.contains("settings-dialog"));
	assert.equal(dialog.querySelectorAll(".settings-row").length, 3);
	assert.ok(dialog.querySelector('[data-settings-key="settings.lang"]'));
	assert.ok(dialog.querySelector('[data-settings-key="settings.theme"]'));
	assert.ok(dialog.querySelector('[data-settings-key="settings.shortcuts"]'));

	w.document.querySelector("#settingsOpen").dispatchEvent(new w.Event("click", { bubbles: true }));
	assert.equal(counts.showed, 1);
	assert.equal(dialog.getAttribute("open"), "");

	dialog.dispatchEvent(new w.Event("click", { bubbles: true }));
	assert.equal(counts.closed, 1);

	const head = dialog.querySelector(".dialog-head");
	head.textContent = "dirty";
	w.document.dispatchEvent(new w.CustomEvent("i18n:change"));
	assert.ok(head.textContent.length > 0 && head.textContent !== "dirty");
});
