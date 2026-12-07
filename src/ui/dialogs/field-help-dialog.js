import { formFieldHelpZh } from "../../content/form-field-help-zh.js";
import { formFieldHelpEn } from "../../content/form-field-help-en.js";
import { renderHelpBody } from "../editor/field-help.js";
import { textileToPreviewHtml } from "../../textile/preview.js";
import { createMermaidRenderer } from "../output/mermaid-render.js";
import { openBlockHelp } from "./block-help-dialog.js";
import { closeDialog } from "./animated-close.js";
import { dismissOnBackdrop } from "./dismiss-on-backdrop.js";
import { escapeHtml } from "../../core/state.js";
import { getLocale, t } from "../../i18n.js";

let dialog = null;
let current = null;
let source = null;

const helpFor = () => (getLocale() === "en" ? formFieldHelpEn : formFieldHelpZh);
const drawDiagrams = createMermaidRenderer();

function previewNodes(output) {
	const wrap = document.createElement("div");
	wrap.innerHTML = `<div class="field-help-label">${escapeHtml(t("formhelp.preview"))}</div>
		<div class="field-help-preview redmine-preview" data-role="preview"></div>
		<p class="field-help-preview-note" data-role="previewNote" hidden>${escapeHtml(t("blockhelp.mermaidNote"))}</p>
		<p class="field-help-preview-note" data-role="fidelityNote">${escapeHtml(t("formhelp.previewNote"))}</p>`;
	wrap.querySelector('[data-role="preview"]').innerHTML = textileToPreviewHtml(output);
	return [...wrap.childNodes];
}

function paintDiagrams() {
	const preview = dialog.querySelector('[data-role="preview"]');
	if (!preview) return;
	const note = dialog.querySelector('[data-role="previewNote"]');
	const diagrams = [...preview.querySelectorAll(".mermaid")];
	note.hidden = diagrams.length === 0;
	if (!diagrams.length) return;
	drawDiagrams(preview).then(() => {
		if (!dialog || !dialog.open) return;
		note.hidden = [...preview.querySelectorAll(".mermaid")].every((host) => host.querySelector("svg"));
	});
}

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

	dialog.querySelector(".dialog-body").replaceChildren(
		...renderHelpBody(entry, { body: current.body, onArticle, preview: previewNodes, view: "dialog" }),
	);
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
		if (!dialog || !dialog.open) return;
		if (render()) paintDiagrams();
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
	paintDiagrams();
	return root;
}
