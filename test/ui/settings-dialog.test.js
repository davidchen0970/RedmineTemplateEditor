import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

test("settings: builds rows, opens from #settingsOpen, closes on backdrop", async () => {
	const { w, counts } = makeDom(`
		<button id="langToggle" type="button"></button>
		<button id="themeToggle" type="button"></button>
		<button id="shortcutHelp" type="button"></button>
		<button id="helpToggle" type="button"></button>
		<button id="settingsOpen" type="button">設定</button>
	`);
	const { setupSettingsDialog } = await import("../../src/ui/dialogs/settings-dialog.js");

	const dialog = setupSettingsDialog();

	assert.ok(w.document.body.contains(dialog));
	assert.ok(dialog.classList.contains("settings-dialog"));
	assert.equal(dialog.querySelectorAll(".settings-row").length, 4);
	assert.ok(dialog.querySelector('[data-settings-key="settings.lang"]'));
	assert.ok(dialog.querySelector('[data-settings-key="settings.theme"]'));
	assert.ok(dialog.querySelector('[data-settings-key="settings.shortcuts"]'));
	assert.ok(dialog.querySelector('[data-settings-key="settings.help"]'), "the ? switch belongs in settings, not in the header");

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

test("settings: the way out leaves the caret where the reader can keep tabbing", async () => {
	const { w } = makeDom(`
		<div class="header-action-group" data-header-action-group="more">
			<button class="header-action-group-toggle" type="button">更多</button>
			<div class="header-action-group-panel"><button id="settingsOpen" type="button">設定</button></div>
		</div>
		<button id="langToggle" type="button"></button>
		<button id="themeToggle" type="button"></button>
		<button id="helpToggle" type="button"></button>
	`);
	const { setupSettingsDialog } = await import(`../../src/ui/dialogs/settings-dialog.js?case=settings-focus`);
	const dialog = setupSettingsDialog();

	w.document.querySelector("#settingsOpen").dispatchEvent(new w.Event("click", { bubbles: true }));
	assert.equal(dialog.getAttribute("open"), "");

	w.document.querySelector("#settingsOpen").disabled = true;
	dialog.dispatchEvent(new w.Event("close"));

	assert.equal(
		w.document.activeElement,
		w.document.querySelector(".header-action-group-toggle"),
		"settings opens from a menu row that is hidden by the time it closes; leaving the caret nowhere leaves the page without a Tab anchor",
	);
});
