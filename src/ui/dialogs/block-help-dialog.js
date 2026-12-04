import { blocksTextile } from "../../textile/generator.js";
import { textileToPreviewHtml } from "../../textile/preview.js";
import { textileOptions } from "../../textile/output-options.js";
import { sampleBlockFor, HELP_BODIES } from "../../content/block-samples.js";
import { blockHelpZh } from "../../content/block-help-zh.js";
import { blockHelpEn } from "../../content/block-help-en.js";
import { createMermaidRenderer } from "../output/mermaid-render.js";
import { bodyName, parseChoice } from "../editor/body-choice.js";
import { defaultTitle } from "../editor/block-view.js";
import { toast } from "../shell/notifications.js";
import { closeDialog } from "./animated-close.js";
import { dismissOnBackdrop } from "./dismiss-on-backdrop.js";
import { getLocale, t } from "../../i18n.js";

let dialog = null;
let pendingType = null;
let pendingWord = null;
let pendingLang = "";
let pendingOutput = "";
let pendingPaint = false;
let sourceButton = null;
const drawPreview = createMermaidRenderer();

const helpFor = (type) => (getLocale() === "en" ? blockHelpEn : blockHelpZh)[type];

function ensureDialog() {
	if (dialog) return dialog;
	dialog = document.createElement("dialog");
	dialog.id = "blockHelpDialog";
	dialog.className = "add-block-dialog block-help-dialog";
	dialog.innerHTML = `
		<div class="dialog-head"></div>
		<div class="dialog-body">
			<div class="block-help-bodies" data-role="bodies"></div>
			<p class="block-help-parts" data-role="parts"></p>
			<div class="section-label" data-role="why"></div>
			<p class="block-help-why"></p>
			<div class="section-label" data-role="fields"></div>
			<div class="block-help-fields"></div>
			<div class="block-help-output-head">
				<span class="section-label" data-role="output"></span>
			</div>
			<div class="block-help-preview redmine-preview" data-role="preview"></div>
			<p class="block-help-preview-note" data-role="previewNote" hidden></p>
			<div class="block-help-output-head">
				<span class="section-label" data-role="outputSource"></span>
				<button type="button" class="small" data-role="copy"></button>
			</div>
			<pre class="block-help-output" tabindex="0" spellcheck="false"></pre>
			<div class="section-label" data-role="tips"></div>
			<ul class="block-help-tips"></ul>
		</div>
		<div class="dialog-actions">
			<button type="button" class="primary" data-role="close"></button>
		</div>`;
	dialog.querySelector('[data-role="copy"]').onclick = () => copyOutput(dialog);
	dialog.querySelector('[data-role="close"]').onclick = () => closeDialog(dialog);
	dismissOnBackdrop(dialog);
	dialog.addEventListener("close", () => {
		if (sourceButton && document.contains(sourceButton)) sourceButton.focus();
		sourceButton = null;
	});
	document.addEventListener("i18n:change", () => {
		if (dialog && dialog.open) render();
	});
	document.body.appendChild(dialog);
	return dialog;
}

function renderBodies() {
	const root = dialog.querySelector('[data-role="bodies"]');
	root.replaceChildren(
		...HELP_BODIES.map((type) => {
			const chip = document.createElement("button");
			chip.type = "button";
			chip.className = "block-help-body" + (type === pendingType ? " is-current" : "");
			chip.setAttribute("aria-pressed", String(type === pendingType));
			chip.dataset.bodyHelpType = type;
			chip.textContent = bodyName(type);
			chip.onclick = () => {
				if (type === pendingType) return;
				pendingType = type;
				pendingWord = bodyName(type);
				pendingLang = "";
				render();
			};
			return chip;
		}),
	);
}

function render() {
	const type = pendingType;
	const help = helpFor(type);
	if (!help) return;

	const name = bodyName(type);
	const word = pendingWord || name;
	dialog.querySelector(".dialog-head").textContent = word === name
		? t("blockhelp.heading", { type: word })
		: t("blockhelp.headingBody", { word, body: name });
	dialog.querySelector('[data-role="parts"]').textContent = t("blockhelp.partsNote");
	dialog.querySelector('[data-role="why"]').textContent = t("blockhelp.why");
	dialog.querySelector(".block-help-why").textContent = help.why || "";
	dialog.querySelector('[data-role="fields"]').textContent = t("blockhelp.fields");
	dialog.querySelector('[data-role="output"]').textContent = t("blockhelp.output");
	dialog.querySelector('[data-role="outputSource"]').textContent = t("blockhelp.outputSource");
	dialog.querySelector('[data-role="tips"]').textContent = t("blockhelp.tips");
	dialog.querySelector('[data-role="copy"]').textContent = t("blockhelp.copySample");
	dialog.querySelector('[data-role="close"]').textContent = t("close");
	renderBodies();

	const fields = dialog.querySelector(".block-help-fields");
	fields.replaceChildren(
		...(help.fields || []).map((field) => {
			const row = document.createElement("div");
			row.className = "block-help-field";
			const labelElement = document.createElement("span");
			labelElement.className = "block-help-field-label";
			labelElement.textContent = t(field.key);
			const hint = document.createElement("span");
			hint.className = "block-help-field-hint";
			hint.textContent = field.hint;
			row.append(labelElement, hint);
			return row;
		}),
	);

	const tips = dialog.querySelector(".block-help-tips");
	tips.replaceChildren(
		...(help.tips || []).map((tip) => {
			const item = document.createElement("li");
			item.textContent = tip;
			return item;
		}),
	);

	const sample = type === "implementation" && pendingLang ? { ...help.sample, lang: pendingLang } : help.sample;
	pendingOutput = blocksTextile([sampleBlockFor(type, sample, defaultTitle(type))], undefined, textileOptions());
	dialog.querySelector(".block-help-output").textContent = pendingOutput;
	dialog.querySelector('[data-role="preview"]').innerHTML = textileToPreviewHtml(pendingOutput);
	const note = dialog.querySelector('[data-role="previewNote"]');
	note.textContent = t("blockhelp.mermaidNote");
	note.hidden = type !== "mermaid";
	paintDiagram(type);
}

function paintDiagram(type) {
	if (!dialog || !dialog.open) {
		pendingPaint = true;
		return;
	}
	pendingPaint = false;
	const preview = dialog.querySelector('[data-role="preview"]');
	drawPreview(preview).then(() => {
		if (pendingType !== type || !dialog || !dialog.open) return;
		dialog.querySelector('[data-role="previewNote"]').hidden =
			type !== "mermaid" || Boolean(preview.querySelector(".mermaid svg"));
	});
}

export function refreshBlockHelp() {
	if (dialog && dialog.open) render();
}

async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
	}
	try {
		const box = document.createElement("textarea");
		box.value = text;
		box.style.position = "fixed";
		box.style.opacity = "0";
		document.body.appendChild(box);
		box.focus();
		box.select();
		document.execCommand("copy");
		box.remove();
		return true;
	} catch {
		return false;
	}
}

async function copyOutput(target) {
	const pre = target.querySelector(".block-help-output");
	if (await copyText(pendingOutput)) {
		toast(t("blockhelp.copied"));
		return;
	}
	try {
		const selection = typeof window !== "undefined" ? window.getSelection?.() : null;
		if (selection) {
			const range = document.createRange();
			range.selectNodeContents(pre);
			selection.removeAllRanges();
			selection.addRange(range);
		}
	} catch {
	}
	toast(t("blockhelp.copyFail"));
}

export function openBlockHelp(type, { word = "", lang = "", trigger = null } = {}) {
	if (!helpFor(type)) return;
	pendingType = type;
	pendingWord = word || bodyName(type);
	pendingLang = lang || (parseChoice(word)?.type === "implementation" ? parseChoice(word).lang : "");
	sourceButton = trigger;
	const root = ensureDialog();
	render();
	root.showModal();
	if (pendingPaint) paintDiagram(pendingType);
}
