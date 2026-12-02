// The help dialog behind the `?` next to the body/language field.
//
// Same lazy-singleton shape as shortcut-help-dialog.js: one <dialog> for the whole app, re-rendered
// on open and on i18n:change so a language switch while it is open repaints it.
//
// "What it outputs" is not copy — it is the generator's real answer for one sample block of that
// body (blocksTextile), so the example cannot drift from the outputer. That is the whole reason this
// dialog exists instead of six sentences in a dictionary.
import { blocksTextile } from "../../textile/generator.js";
import { textileToPreviewHtml } from "../../textile/preview.js";
import { textileOptions } from "../../textile/output-options.js";
import { sampleBlockFor, HELP_BODIES } from "../../content/block-samples.js";
import { blockHelpZh } from "../../content/block-help-zh.js";
import { blockHelpEn } from "../../content/block-help-en.js";
import { bodyName, parseChoice } from "../editor/body-choice.js";
import { defaultTitle } from "../editor/block-view.js";
import { toast } from "../shell/notifications.js";
import { dismissOnBackdrop } from "./dismiss-on-backdrop.js";
import { getLocale, t } from "../../i18n.js";

let dialog = null;
let pendingType = null;
let pendingWord = null;
let pendingLang = "";
let pendingOutput = "";
let sourceButton = null;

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
	dialog.querySelector('[data-role="close"]').onclick = () => dialog.close();
	// Backdrop click closes it like Cancel; focus goes back to the "?" that opened it.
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

// The chips that let you read about the bodies you did not pick. Without them the only help
// reachable is the body already in the field, which is the less useful half of the question.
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
				// The heading follows the chip, not the field: reading about another body must not
				// pretend the user chose it. The sample reverts to the body's generic language too,
				// because "c" means nothing for a body that has no language.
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
	// "Using python" alone reads as if python were a fourth body; the chip row highlights 程式碼,
	// so the heading has to say which is which.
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
			// Resolved here rather than copied into the articles: renaming a button cannot then leave
			// the help describing the old name.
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

	// Generated example: exactly what one block of this body turns into — in the language the field
	// holds, so help about python does not show a cpp box.
	const sample = type === "implementation" && pendingLang ? { ...help.sample, lang: pendingLang } : help.sample;
	pendingOutput = blocksTextile([sampleBlockFor(type, sample, defaultTitle(type))], undefined, textileOptions());
	dialog.querySelector(".block-help-output").textContent = pendingOutput;
	// The same module and the same class the preview panel renders with, so this is what the note will
	// look like rather than a second guess at it: asked "會輸出成什麼", markup alone does not answer.
	dialog.querySelector('[data-role="preview"]').innerHTML = textileToPreviewHtml(pendingOutput);
	// One body cannot be drawn here: a diagram needs the chart library, which the document preview
	// loads and this dialog deliberately does not. Say so, instead of showing monospace text and
	// leaving the reader to wonder why the one thing they asked about is missing.
	const note = dialog.querySelector('[data-role="previewNote"]');
	note.textContent = t("blockhelp.mermaidNote");
	note.hidden = type !== "mermaid";
	hideMissingSampleImages(dialog);
}

/*
 * A sample's image path is an example, not a file uploaded in this session, so the browser would put
 * a broken-image icon exactly where the reader is trying to see how an image block looks. The name in
 * a frame says the same thing without the error. An image the user did upload is registered and
 * arrives as a data URL, so it still renders for real.
 */
function hideMissingSampleImages(root) {
	for (const image of root.querySelectorAll('[data-role="preview"] img.preview-image')) {
		if ((image.getAttribute("src") || "").startsWith("data:")) continue;
		const note = document.createElement("span");
		note.className = "preview-image-missing";
		note.textContent = image.getAttribute("data-preview-name") || image.getAttribute("alt") || "";
		image.replaceWith(note);
	}
}

async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		// No clipboard API (http, older Safari) or the user denied access — fall back.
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
	// Nothing worked: select the example so Ctrl/⌘ + C still copies it by hand. This too can fail
	// (no selection API in this engine), and it must not throw out of an async click handler — an
	// unhandled rejection there takes the test process down with it.
	try {
		const selection = typeof window !== "undefined" ? window.getSelection?.() : null;
		if (selection) {
			const range = document.createRange();
			range.selectNodeContents(pre);
			selection.removeAllRanges();
			selection.addRange(range);
		}
	} catch {
		/* nothing else to try; the text is still on screen to select by hand */
	}
	toast(t("blockhelp.copyFail"));
}

// `word` is what the field currently holds ("c", "shell", 「只有文字」…), so the heading names the
// choice the user is looking at rather than a category name. For a code body the example is built in
// that same language too — reading help about "python" and being shown a cpp sample is how
// documentation starts lying.
export function openBlockHelp(type, { word = "", lang = "", trigger = null } = {}) {
	if (!helpFor(type)) return;
	pendingType = type;
	pendingWord = word || bodyName(type);
	// The card knows its segment's language exactly; the dialog only has the word in the field, in
	// which case the picker's own parser decides whether it is a code body and which language.
	pendingLang = lang || (parseChoice(word)?.type === "implementation" ? parseChoice(word).lang : "");
	sourceButton = trigger;
	const root = ensureDialog();
	render();
	root.showModal();
}
