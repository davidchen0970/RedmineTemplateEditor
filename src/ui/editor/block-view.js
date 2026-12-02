import { escapeHtml } from "../../core/state.js";
import { choiceOf } from "./body-choice.js";
import { bodyComboField } from "./body-combo.js";
import { t } from "../../i18n.js";

export function canFold(block) {
	// A collapse box is closed by the first "}}" it meets, so a body that already ends one — a
	// diagram, or code whose annotation box will print — cannot be wrapped in a second box.
	if (block.type === "mermaid") return false;
	if (block.type === "implementation") return !hasAnnotation(block);
	return true;
}

// Whether this block's annotation box reaches the output: it needs text, and a note saved with the
// old "do not show" switch stays hidden until its owner clears or re-enables it.
export function hasAnnotation(block) {
	if (block.showWorkPath === false) return false;
	return String(block.workPath || "").trim() !== "";
}

// The language of a code body's first segment, "" for bodies that have none. The help dialog needs
// it so the example it generates is the language of the block being asked about.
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

export function applyDefaults(block) {
	if (block.type === "implementation") {
		block.title ||= "api.c";
		// No placeholder path is filled in any more: an empty annotation means "no annotation", and
		// the field shows the example as a placeholder instead of as content.
		block.workPathTitle ||= t("block.workPath");
	}
}

export function createBlockElement(block, maxLevel, { open = false, onToggle = null, showLevel = true } = {}) {
	const element = document.createElement("div");
	element.className = "block";
	const workTitle = escapeHtml(block.workPathTitle || t("block.workPath"));
	const workPath = escapeHtml(block.workPath || "");
	// Notes saved while the switch existed can hold text that is deliberately not printed. Those
	// keep one visible way back; every other block has no switch, because typing text is what turns
	// the box on and clearing it is what turns the box off.
	const legacyHidden = block.showWorkPath === false;

	// The annotation group. A <div>, not a <label>: as a label it wrapped the whole group, so
	// clicking the caption text toggled the checkbox. Each field carries its own caption, which is
	// also why the group no longer repeats the annotation's title in a heading of its own — that
	// heading and the 附記標題 field below it were the same word twice.
	// The hide switch only ever appears for a note that recorded showWorkPath:false, and it needs a
	// row to sit in; everyone else's annotation is switched on and off by its own text.
	const implementation = block.type === "implementation" ? `
		<div class="field">
			${legacyHidden ? `<div class="field-header"><label class="inline-check"><input type="checkbox" data-show-work><span>${t("block.showWorkPath")}</span></label></div>` : ""}
			<div class="work-path-fields" data-work-fields>
				<label class="field"><span>${t("block.workPathTitle")}</span><input data-work-title value="${workTitle}"></label>
				<label class="field"><span>${t("block.workPath")}</span><textarea data-work placeholder="(docker)$ pwd">${workPath}</textarea></label>
			</div>
		</div>
	` : "";
	const blockLevel = block.level || 1;
	const blockTitle = escapeHtml(block.title || "");
	const intro = escapeHtml(block.intro || "");
	const outro = escapeHtml(block.outro || "");
	const foldable = canFold(block);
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
		<label class="field"><input data-btitle value="${blockTitle}"></label>
		${implementation}
		<details class="block-part" ${intro ? "open" : ""}>
			<summary class="field-collapse">${t("block.intro")}</summary>
			<textarea data-b-intro class="content-editor" placeholder="${t("block.narrationHint")}">${intro}</textarea>
		</details>
		<div data-contents></div>
		<button class="small primary" data-add-content>${t("block.addContent")}</button>
		<label class="field block-part-switch">
			<input type="checkbox" data-b-fold ${block.fold ? "checked" : ""} ${foldable ? "" : `disabled title="${escapeHtml(t("block.foldNa"))}"`}>
			<span>${t("block.fold")}</span>
		</label>
		<details class="block-part" ${outro ? "open" : ""}>
			<summary class="field-collapse">${t("block.outro")}</summary>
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
		// The first segment's language is the body field above; later segments each keep
		// their own ("新增內容" exists so one file can hold C and its header side by side).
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
			<label class="field">
				${t("block.content")}
				<textarea data-cont-index="${index}" class="${contentClass}">${contentText}</textarea>
			</label>
		`;

		root.appendChild(item);
	});
}
