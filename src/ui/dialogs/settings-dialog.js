import { t } from "../../i18n.js";
import { dismissOnBackdrop } from "./dismiss-on-backdrop.js";
import { handFocusBack, rememberOpener } from "./focus-back.js";

const ROWS = [
	{ id: "langToggle", key: "settings.lang" },
	{ id: "themeToggle", key: "settings.theme" },
	{ id: "blockLevelToggle", key: "settings.blockLevel" },
	{ id: "helpToggle", key: "settings.help" },
	{ id: "shortcutHelp", key: "settings.shortcuts" },
];

let dialog = null;

export function setupSettingsDialog(rows = ROWS) {
	if (dialog) return dialog;

	dialog = document.createElement("dialog");
	dialog.className = "settings-dialog add-block-dialog";

	const form = document.createElement("form");
	form.method = "dialog";

	const head = document.createElement("div");
	head.className = "dialog-head";
	head.textContent = t("settings.heading");

	const body = document.createElement("div");
	body.className = "dialog-body";
	body.classList.add("settings-body");

	rows.forEach(({ id, key }) => {
		const el = document.getElementById(id);
		if (!el) return;

		const row = document.createElement("div");
		row.className = "settings-row";

		const title = document.createElement("div");
		title.className = "settings-row-title";
		title.dataset.settingsKey = key;
		title.textContent = t(key);

		const control = document.createElement("div");
		control.className = "settings-row-control";
		control.appendChild(el);

		row.append(title, control);
		body.appendChild(row);
	});

	const actions = document.createElement("div");
	actions.className = "dialog-actions";
	const close = document.createElement("button");
	close.value = "close";
	close.textContent = t("close");
	actions.appendChild(close);

	form.append(head, body, actions);
	dialog.appendChild(form);
	document.body.appendChild(dialog);

	dismissOnBackdrop(dialog);
	handFocusBack(dialog);

	document.addEventListener("click", (event) => {
		const opener = event.target.closest("#settingsOpen");
		if (!opener) return;
		rememberOpener(dialog, opener);
		dialog.showModal();
	});

	const refresh = () => {
		dialog.querySelectorAll(".dialog-head").forEach((h) => {
			h.textContent = t("settings.heading");
		});
		dialog.querySelectorAll(".dialog-actions button").forEach((b) => {
			b.textContent = t("close");
		});
		dialog.querySelectorAll("[data-settings-key]").forEach((titleEl) => {
			titleEl.textContent = t(titleEl.dataset.settingsKey);
		});
		const open = document.getElementById("settingsOpen");
		if (open) open.textContent = t("settings.open");
	};
	document.addEventListener("i18n:change", refresh);
	return dialog;
}
