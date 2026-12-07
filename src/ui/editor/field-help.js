import { escapeHtml } from "../../core/state.js";
import { sampleBlockFor } from "../../content/block-samples.js";
import { formFieldHelpZh } from "../../content/form-field-help-zh.js";
import { formFieldHelpEn } from "../../content/form-field-help-en.js";
import { blocksTextile, envTextileLines, sectionsTextile, textile } from "../../textile/generator.js";
import { textileOptions } from "../../textile/output-options.js";
import { createAnchoredPopup } from "../dom/anchored-popup.js";
import { bodyKeepsMarkupLiteral } from "./body-choice.js";
import { toast } from "../shell/notifications.js";
import { getLocale, t } from "../../i18n.js";

export const FIELD_HELP_KEYS = Object.keys(formFieldHelpZh);

const BASE_SAMPLE = {
	noteType: "porting",
	status: "PASS",
	summary: "",
	changeContent: "",
	relatedRef: "",
	environmentEnabled: false,
	environment: [],
	sections: [],
};

const helpFor = () => (getLocale() === "en" ? formFieldHelpEn : formFieldHelpZh);

const popup = createAnchoredPopup({ className: "field-help-pop" });
let trigger = null;
let owner = null;
let openBodyHelp = null;
let openFullHelp = null;

function entryOf(button) {
	return helpFor()[button.dataset.fieldHelp] || null;
}

function wordOf(button) {
	const entry = entryOf(button);
	return button.dataset.helpName || (entry ? t(entry.labelKey) : button.dataset.fieldHelp);
}

function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

function helpMarkup(key, { name = "", body = "", word = "" } = {}) {
	const entry = helpFor()[key];
	const field = name || (entry ? t(entry.labelKey) : key);
	const label = escapeHtml(t("formhelp.open", { field }));
	return `<button type="button" class="field-help-btn" data-field-help="${escapeHtml(key)}"`
		+ (body ? ` data-help-body="${escapeHtml(body)}"` : "")
		+ (word ? ` data-help-word="${escapeHtml(word)}"` : "")
		+ (name ? ` data-help-name="${escapeHtml(name)}"` : "")
		+ ` aria-haspopup="dialog" aria-expanded="false" title="${label}" aria-label="${label}">?</button>`;
}

export function fieldHelpButton(key, options = {}) {
	return helpMarkup(key, options);
}

export function fieldHelpNode(key, options = {}) {
	const wrap = document.createElement("span");
	wrap.innerHTML = helpMarkup(key, options);
	return wrap.firstElementChild;
}

function labelButton(button) {
	const label = t("formhelp.open", { field: wordOf(button) });
	button.title = label;
	button.setAttribute("aria-label", label);
}

function labelAll() {
	document.querySelectorAll?.("[data-field-help]").forEach(labelButton);
}

export function fieldSampleTextile(sample, body) {
	if (!sample) return "";
	switch (sample.source) {
		case "env":
			return envTextileLines(sample.label, sample.input).join("\n");
		case "sections": {
			const section = { title: sample.title, enabled: true, description: sample.input, blocks: [] };
			return sectionsTextile([section], textileOptions()).trim();
		}
		case "block": {
			const type = sample.part === "workPath" ? "implementation" : body || sample.type;
			const overrides = sample.input === undefined ? {} : { [sample.part]: sample.input };
			return blocksTextile([sampleBlockFor(type, overrides, sample.title || "")], undefined, textileOptions()).trim();
		}
		default: {
			const note = { ...BASE_SAMPLE, title: t("formhelp.sampleTitle"), [sample.field]: sample.input };
			return textile(note, textileOptions()).trim();
		}
	}
}

function copyButton(output, pre) {
	const copy = el("button", "small", t("copy"));
	copy.type = "button";
	copy.onclick = async () => {
		try {
			await navigator.clipboard.writeText(output);
			toast(t("formhelp.copied"));
		} catch {
			const selection = window.getSelection?.();
			if (selection) {
				const range = document.createRange();
				range.selectNodeContents(pre);
				selection.removeAllRanges();
				selection.addRange(range);
			}
			toast(t("formhelp.copyFail"));
		}
	};
	return copy;
}

function keepsMarkupLiteral(entry, body) {
	const sample = entry.sample;
	if (sample?.source !== "block") return false;
	if (sample.part === "content") return bodyKeepsMarkupLiteral(body || sample.type || "none");
	if (sample.part === "workPath") return true;
	return false;
}

export function renderHelpBody(entry, { body = "", onArticle = null, preview = null, view = "popover" } = {}) {
	const parts = [];
	parts.push(el("div", "field-help-label", t("formhelp.why")));
	parts.push(el("p", "field-help-why", entry.why));

	if (entry.tips?.length) {
		parts.push(el("div", "field-help-label", t("formhelp.tips")));
		const list = el("ul", "field-help-tips");
		list.append(...entry.tips.map((tip) => el("li", "", tip)));
		parts.push(list);
	}

	if (view === "dialog" && !keepsMarkupLiteral(entry, body)) {
		parts.push(el("div", "field-help-label", t("formhelp.selection")));
		parts.push(el("p", "field-help-selection", t("formhelp.selectionNote")));
	}

	const output = fieldSampleTextile(entry.sample, body);
	if (output) {
		parts.push(el("div", "field-help-label", t("formhelp.output")));
		const pre = el("pre", "field-help-output", output);
		pre.tabIndex = 0;
		parts.push(pre);
		const head = el("div", "field-help-output-head");
		head.appendChild(copyButton(output, pre));
		parts.push(head);
	}

	if (output && preview) parts.push(...preview(output));

	if (entry.sample?.bodyHelp && onArticle && body) {
		const toArticle = el("button", "small", t("formhelp.bodyHelp"));
		toArticle.type = "button";
		toArticle.dataset.role = "article";
		toArticle.onclick = onArticle;
		parts.push(toArticle);
	}
	return parts;
}

function articleOpener(button) {
	if (!openBodyHelp || !button?.dataset?.helpBody) return null;
	return () => {
		const from = trigger;
		const choice = from?.dataset?.helpWord || "";
		close();
		openBodyHelp(button.dataset.helpBody, from, choice);
	};
}

function expandButton(button) {
	if (!openFullHelp) return null;
	const node = el("button", "field-help-expand", t("formhelp.expand"));
	node.type = "button";
	node.dataset.role = "expand";
	node.onclick = () => {
		openFullHelp({
			key: button.dataset.fieldHelp,
			name: wordOf(button),
			body: button.dataset.helpBody || "",
			word: button.dataset.helpWord || "",
			trigger: button,
		});
		close();
	};
	return node;
}

function buildNode(node, button, entry) {
	const word = wordOf(button);
	node.replaceChildren();
	node.dataset.fieldHelpKey = button.dataset.fieldHelp;
	node.setAttribute("role", "dialog");
	node.setAttribute("aria-label", t("formhelp.heading", { field: word }));
	const top = el("div", "field-help-top");
	top.appendChild(el("div", "field-help-head", t("formhelp.heading", { field: word })));
	const expand = expandButton(button);
	if (expand) top.appendChild(expand);
	node.appendChild(top);
	node.append(...renderHelpBody(entry, { body: button.dataset.helpBody, onArticle: articleOpener(button) }));
}

function isOpen() {
	return Boolean(trigger && popup.current && !popup.current.hidden);
}

function gone() {
	return !trigger || owner !== document || !trigger.isConnected || !document.contains(trigger);
}

function open(button) {
	const entry = entryOf(button);
	if (!entry) return;
	close();
	owner = document;
	trigger = button;
	labelButton(button);
	const node = popup.show(button);
	buildNode(node, button, entry);
	popup.place();
	button.setAttribute("aria-expanded", "true");
}

function close() {
	if (!trigger) return;
	const button = trigger;
	popup.hide();
	trigger = null;
	if (button.setAttribute) button.setAttribute("aria-expanded", "false");
}

function repaint() {
	if (!isOpen()) return;
	const entry = entryOf(trigger);
	if (gone() || !entry) {
		close();
		return;
	}
	buildNode(popup.current, trigger, entry);
	popup.place();
}

export function syncFieldHelp() {
	if (trigger && gone()) close();
	else if (isOpen()) repaint();
}

export function closeFieldHelp() {
	close();
}

export function installFieldHelp({ openBodyHelp: openBody, openFullHelp: openFull } = {}) {
	if (openBody) openBodyHelp = openBody;
	if (openFull) openFullHelp = openFull;
	owner = document;
	labelAll();
	document.addEventListener("click", (event) => {
		if (gone()) close();
		const button = event.target.closest?.("[data-field-help]");
		if (button) {
			event.preventDefault();
			event.stopPropagation();
			if (button === trigger && isOpen()) {
				close();
				button.focus?.();
				return;
			}
			open(button);
			return;
		}
		if (!isOpen()) return;
		if (popup.current?.contains?.(event.target)) return;
		close();
	}, true);
	document.addEventListener("change", () => {
		if (gone()) close();
	});
	document.addEventListener("keydown", (event) => {
		if (event.key !== "Escape" || !isOpen()) return;
		if (document.querySelector("dialog[open]")) return;
		const button = trigger;
		close();
		button.focus?.();
	});
	document.addEventListener("i18n:change", () => {
		labelAll();
		repaint();
	});
}
