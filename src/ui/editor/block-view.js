import { escapeHtml } from "../../core/state.js";
import { annotationWords, choiceOf } from "./body-choice.js";
import { bodyComboField } from "./body-combo.js";
import { fieldHelpButton } from "./field-help.js";
import { t } from "../../i18n.js";

export function canFold(block) {
	if (block.type === "mermaid") return false;
	if (block.type === "implementation") return !hasAnnotation(block);
	return true;
}

export function hasAnnotation(block) {
	if (block.showWorkPath === false) return false;
	return String(block.workPath || "").trim() !== "";
}

export function bodyLang(block) {
	const first = block.contents?.[0];
	return typeof first === "object" ? String(first.lang || "") : "";
}

export function defaultTitle(type) {
	return ({
		implementation: "api.c",
		command: t("blocktitle.command"),
		diff: "",
		log: t("blocktitle.log"),
		mermaid: t("blocktitle.mermaid"),
		image: "",
		none: "",
	})[type] ?? "";
}

export function createBlockElement(block, maxLevel, { open = false, onToggle = null, showLevel = true } = {}) {
	const element = document.createElement("div");
	element.className = "block";
	const words = annotationWords(block);
	const workTitle = escapeHtml(block.workPathTitle || "");
	const workPath = escapeHtml(block.workPath || "");
	const legacyHidden = block.showWorkPath === false;

	const annotationShown = legacyHidden || String(block.workPath || "").trim() !== "";
	const implementation = block.type === "implementation" ? `
		<details class="block-part" data-work-part ${annotationShown ? "open" : ""}>
			<summary class="field-collapse">${t("block.moreFields")}</summary>
			${legacyHidden ? `<label class="field checkbox-field"><input type="checkbox" data-show-work><span>${t(words.showKey)}</span></label>` : ""}
			<label class="field"><span>${t(words.titleKey)}</span><input data-work-title value="${workTitle}" placeholder="${escapeHtml(t(words.headingKey))}"></label>
			<span class="field-help-host"><label class="field"><span>${t(words.bodyKey)}</span><textarea data-work placeholder="(docker)$ pwd">${workPath}</textarea></label>${fieldHelpButton("blockWork", { name: t(words.bodyKey), body: "implementation" })}</span>
		</details>
	` : "";
	const foldable = canFold(block);
	const foldRow = block.fold ? `
		<label class="field block-part-switch">
			<input type="checkbox" data-b-fold checked ${foldable ? "" : `title="${escapeHtml(t("block.foldNa"))}"`}>
			<span>${t("block.fold")}</span>
		</label>` : "";
	const blockLevel = block.level || 1;
	const blockTitle = escapeHtml(block.title || "");
	const intro = escapeHtml(block.intro || "");
	const outro = escapeHtml(block.outro || "");
	element.innerHTML = `
		<div class="actions block-actions block-summary">
			<button class="block-collapse-toggle" type="button" data-block-toggle aria-expanded="${String(open)}">
				<span class="block-collapse-icon" aria-hidden="true">▾</span>
				<span class="block-summary-title" title="${blockTitle || t("block.untitled")}">${blockTitle || t("block.untitled")}</span>
				<span class="block-summary-meta">
					<span class="block-summary-separator" aria-hidden="true">|</span>
					<span class="block-type-label">${escapeHtml(choiceOf(block))}</span>
				</span>
				${block.fold ? `<span class="block-fold-label">${t("block.foldBadge")}</span>` : ""}
				${showLevel ? `<span class="block-level-label">L${blockLevel}</span>` : ""}
			</button>
			<span>
				<button class="small" data-bup>${t("up")}</button>
				<button class="small" data-bdown>${t("down")}</button>
				<button class="small" data-block-more>${t("block.more")} ▾</button>
			</span>
		</div>
		<div class="block-collapsible" data-block-collapsible>
		<label class="field">
			<span>${t("block.type")}</span>
			${bodyComboField(choiceOf(block), "data-btype")}
		</label>
		<div class="field-header">
			<span>${t("block.title")}</span>
			<label class="inline-check"><input type="checkbox" data-b-showtitle ${block.showTitle !== false ? "checked" : ""}>${t("block.showTitle")}</label>
			<label class="block-level-field">${t("block.level")}<input data-blevel type="number" min="1" max="${maxLevel}" step="1" value="${blockLevel}"></label>
		</div>
		<label class="field"><input data-btitle value="${blockTitle}" placeholder="${escapeHtml(defaultTitle(block.type))}"></label>
		<details class="block-part" ${intro ? "open" : ""}>
			<summary class="field-collapse">${t("block.intro")}${fieldHelpButton("blockIntro", { body: block.type, word: choiceOf(block) })}</summary>
			<textarea data-b-intro class="content-editor" placeholder="${t("block.narrationHint")}">${intro}</textarea>
		</details>
		${implementation}
		<div data-contents></div>
		<button class="small primary" data-add-content>${t("block.addContent")}</button>
		${foldRow}
		<details class="block-part" ${outro ? "open" : ""}>
			<summary class="field-collapse">${t("block.outro")}${fieldHelpButton("blockOutro", { body: block.type, word: choiceOf(block) })}</summary>
			<textarea data-b-outro class="content-editor" placeholder="${t("block.narrationHint")}">${outro}</textarea>
		</details>
		</div>
	`;

	const toggle = element.querySelector("[data-block-toggle]");
	const collapsible = element.querySelector("[data-block-collapsible]");

	function setOpen(nextOpen) {
		element.classList.toggle("is-collapsed", !nextOpen);
		collapsible.hidden = !nextOpen;
		toggle.setAttribute("aria-expanded", String(nextOpen));
	}

	setOpen(open);
	toggle.addEventListener("click", () => {
		const nextOpen = toggle.getAttribute("aria-expanded") !== "true";
		setOpen(nextOpen);
		if (onToggle) onToggle(nextOpen);
	});

	return element;
}

export function renderContents(element, block) {
	const root = element.querySelector("[data-contents]");
	root.replaceChildren();
	const isImpl = block.type === "implementation";
	block.contents.forEach((content, index) => {
		const item = document.createElement("div");
		item.className = "block block-content";
		const contentClass = isImpl ? "content-editor-large" : "content-editor";
		const contentText = isImpl ? escapeHtml(content?.content ?? "") : escapeHtml(content);
		const langField = isImpl && index > 0
			? `<label class="field content-lang-field">${t("block.lang")}<input data-cont-lang="${index}" value="${escapeHtml(content?.lang || "")}"></label>`
			: "";

		item.innerHTML = `
			<div class="actions block-actions">
				<span class="note">${t("block.contentLabel")} #${index + 1}</span>
				<span>
					<button class="small" data-dup-content="${index}">${t("copy")}</button>
					<button class="small danger" data-del-content="${index}">${t("delete")}</button>
				</span>
			</div>
			${langField}
			<span class="field-help-host">
				<label class="field">
					<span>${t("block.content")}</span>
					<textarea data-cont-index="${index}" class="${contentClass}">${contentText}</textarea>
				</label>
				${fieldHelpButton("blockContent", { body: block.type, word: choiceOf(block) })}
			</span>
		`;

		root.appendChild(item);
	});
}
