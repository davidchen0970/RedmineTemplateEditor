import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

let fresh = 0;
const freshModule = (path) => import(`../../src/ui/dialogs/${path}.js?case=${++fresh}`);
const freshAppModule = (path) => import(`../../src/app/${path}.js?case=${++fresh}`);

const DIALOGS = [
	{
		what: "new-document dialog",
		async open(w) {
			const { openNewDocDialog } = await freshModule("new-doc-dialog");
			openNewDocDialog("documento");
			return { dialog: w.document.getElementById("ndDialog"), dismiss: () => w.document.getElementById("ndCancel").click() };
		},
	},
	{
		what: "confirm dialog",
		async open(w) {
			const { confirmDelete } = await freshModule("confirm-dialog");
			confirmDelete({ heading: "刪除", text: "確定？", onConfirm: () => {} });
			const dialog = w.document.querySelector("dialog");
			return { dialog, dismiss: () => dialog.querySelector("[data-cancel]").click() };
		},
	},
	{
		what: "prompt dialog",
		async open(w) {
			const { openPrompt } = await freshModule("prompt-dialog");
			openPrompt({ heading: "改名", label: "名稱", value: "x", onConfirm: () => {} });
			const dialog = w.document.querySelector("dialog");
			return { dialog, dismiss: () => dialog.querySelector("[data-cancel]").click() };
		},
	},
	{
		what: "add-block dialog",
		async open(w) {
			const { createAddBlockDialog } = await freshModule("add-block-dialog");
			const section = { id: "s1", title: "段落", blocks: [] };
			createAddBlockDialog({ findSection: () => section, changed: () => {}, renderAll: () => {} }).add("s1");
			return { dialog: w.document.getElementById("abDialog"), dismiss: () => w.document.getElementById("abCancel").click() };
		},
	},
	{
		what: "block help dialog",
		async open(w) {
			const { openBlockHelp } = await freshModule("block-help-dialog");
			openBlockHelp("implementation", { word: "c" });
			const dialog = w.document.getElementById("blockHelpDialog");
			return { dialog, dismiss: () => dialog.querySelector('[data-role="close"]').click() };
		},
	},
	{
		what: "field help dialog",
		async open(w) {
			const { openFieldHelpDialog } = await freshModule("field-help-dialog");
			openFieldHelpDialog({ key: "summary", name: "總結備註" });
			const dialog = w.document.getElementById("fieldHelpDialog");
			return { dialog, dismiss: () => dialog.querySelector('[data-role="close"]').click() };
		},
	},
	{
		what: "shortcut help dialog",
		markup: '<button id="shortcutHelp" type="button">快捷鍵</button>',
		async open(w) {
			const { setupShortcutHelp } = await freshModule("shortcut-help-dialog");
			setupShortcutHelp();
			w.document.getElementById("shortcutHelp").click();
			const dialog = w.document.getElementById("shortcutDialog");
			return { dialog, dismiss: () => dialog.querySelector("#shortcutClose").click() };
		},
	},
	{
		what: "settings dialog",
		markup: `
			<button id="langToggle" type="button"></button>
			<button id="themeToggle" type="button"></button>
			<button id="shortcutHelp" type="button"></button>
			<button id="settingsOpen" type="button">設定</button>`,
		async open(w) {
			const { setupSettingsDialog } = await freshModule("settings-dialog");
			setupSettingsDialog();
			w.document.getElementById("settingsOpen").dispatchEvent(new w.Event("click", { bubbles: true }));
			const dialog = w.document.querySelector("dialog.settings-dialog");
			return { dialog, dismiss: () => dialog.querySelector("form").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })) };
		},
	},
	{
		what: "copy-sections dialog",
		markup: '<button id="copySections" type="button">複製段落</button>',
		async open(w) {
			const { setupCopySections } = await freshAppModule("copy-sections");
			const state = { sections: [{ id: "s1", title: "段落", enabled: true, blocks: [] }] };
			setupCopySections({ getState: () => state, renderer: { toast: () => {} } });
			w.document.getElementById("copySections").click();
			const dialog = w.document.querySelector("dialog");
			return { dialog, dismiss: () => dialog.querySelector("[data-cancel]").click() };
		},
	},
];

for (const { what, markup = "", open } of DIALOGS) {
	test(`the ${what} leaves with an animation instead of vanishing`, async () => {
		const { w, counts } = makeDom(markup);
		const { setupAnimatedDialogClose } = await import("../../src/ui/dialogs/animated-close.js");
		setupAnimatedDialogClose(w.document);
		Object.defineProperty(w.HTMLDialogElement.prototype, "getAnimations", { configurable: true, value: () => [] });

		const { dialog, dismiss } = await open(w);
		assert.ok(dialog, `the ${what} opened`);
		assert.equal(dialog.hasAttribute("open"), true, "and is on screen to begin with");

		dismiss();

		assert.equal(dialog.hasAttribute("open"), true, `${what} stays while it leaves`);
		assert.equal(counts.closed, 0, "the close waits for the exit animation");
		assert.ok(dialog.classList.contains("closing"), "and carries the class the keyframes run off");

		dialog.dispatchEvent(new w.Event("animationend", { bubbles: true }));

		assert.equal(counts.closed, 1, `${what} closes once its exit has been seen`);
		assert.equal(dialog.hasAttribute("open"), false);
		assert.equal(dialog.classList.contains("closing"), false, "with nothing left behind for the next opening");
	});
}
