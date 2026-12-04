import { formFieldHelpZh } from "../../content/form-field-help-zh.js";
import { formFieldHelpEn } from "../../content/form-field-help-en.js";
import { renderHelpBody } from "../editor/field-help.js";
import { openBlockHelp } from "./block-help-dialog.js";
import { closeDialog } from "./animated-close.js";
import { dismissOnBackdrop } from "./dismiss-on-backdrop.js";
import { getLocale, t } from "../../i18n.js";

let dialog = null;
let current = null;
let source = null;

const helpFor = () => (getLocale() === "en" ? formFieldHelpEn : formFieldHelpZh);

function render() {
	const entry = helpFor()[current.key];
	if (!entry) return false;
	const word = current.name || t(entry.labelKey);
	dialog.querySelector(".dialog-head").textContent = t("formhelp.heading", { field: word });
	dialog.querySelector('[data-role="close"]').textContent = t("close");

	const onArticle = current.body
		? () => {
			const from = source;
			const body = current.body;
			const choice = current.word;
			closeDialog(dialog);
			openBlockHelp(body, { word: choice, trigger: from });
		}
		: null;

	dialog.querySelector(".dialog-body").replaceChildren(...renderHelpBody(entry, { body: current.body, onArticle }));
	return true;
}

function ensureDialog() {
	if (dialog) return dialog;
	dialog = document.createElement("dialog");
	dialog.id = "fieldHelpDialog";
	dialog.className = "add-block-dialog field-help-dialog";
	dialog.innerHTML = `
		<div class="dialog-head"></div>
		<div class="dialog-body"></div>
		<div class="dialog-actions">
			<button type="button" class="primary" data-role="close"></button>
		</div>`;
	dialog.querySelector('[data-role="close"]').onclick = () => closeDialog(dialog);
	dismissOnBackdrop(dialog);
	dialog.addEventListener("close", () => {
		if (source && document.contains(source)) source.focus();
		source = null;
	});
	document.addEventListener("i18n:change", () => {
		if (dialog && dialog.open) render();
	});
	document.body.appendChild(dialog);
	return dialog;
}

export function openFieldHelpDialog({ key, name = "", body = "", word = "", trigger = null } = {}) {
	if (!helpFor()[key]) return null;
	current = { key, name, body, word };
	source = trigger;
	const root = ensureDialog();
	if (!render()) return null;
	root.showModal();
	return root;
}
