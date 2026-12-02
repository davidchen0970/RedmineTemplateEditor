import { block, createImplementationBlock, DEFAULT_CODE_LANG } from "../../core/state.js";
import { applyChoice, bodyName, parseChoice } from "../editor/body-choice.js";
import { attachBodyCombo, bodyComboField, closeBodyCombo, labelHelpButton } from "../editor/body-combo.js";
import { openBlockHelp } from "./block-help-dialog.js";
import { canFold, defaultTitle } from "../editor/block-view.js";
import { markEntering } from "../motion/card-stage.js";
import { dismissOnBackdrop } from "./dismiss-on-backdrop.js";
import { blockCard } from "../dom/card.js";
import { splitPatch } from "../../app/import-actions.js";
import { applyStaticText, t } from "../../i18n.js";

// The collapsible group. Description is gone from the editor: the paragraph it produced sits
// between the annotation box and the code, which is what 前面加一段說明 is for — and a field nobody
// sees is worse than a field nobody has. The generator still emits `description` for notes saved
// while it existed (see the byte-compatibility pin), so no stored text disappears.
// "Show annotation" is gone with it: leaving the field empty is what means "no annotation" now.
const IMPL_EXTRAS = [
	{ n: "workPathTitle", label: "block.workPathTitle", kind: "text", def: "" },
	{ n: "workPath", label: "block.workPath", kind: "textarea", def: "" },
];

// Per body: `main` fields render fully, `extra` folds behind a "block.more" collapsible. A
// code body has no language field of its own — the body picker IS the first segment's
// language, and only later segments (added with "新增內容") carry one each.
const TYPE_FIELDS = {
	implementation: {
		main: [{ n: "content", label: "block.content", kind: "textarea", def: "" }],
		extra: IMPL_EXTRAS,
	},
	image: {
		main: [{ n: "content", label: "block.imageUrl", kind: "text", def: "" }],
		extra: [],
	},
	diff: {
		main: [
			{ n: "diffFile", label: "block.diffFile", kind: "file", accept: ".diff,.patch,.txt", def: "" },
			{ n: "content", label: "block.diffFallback", kind: "textarea", def: "" },
		],
		extra: [],
	},
};

const DEFAULT_FIELDS = {
	main: [{ n: "content", label: "block.content", kind: "textarea", def: "" }],
	extra: [],
};

// What the picker holds when the dialog opens. Not "shell": that word resolves to the
// command body, and the default block has always been a code unit.
const DEFAULT_CHOICE = "c";

function fieldsFor(type) {
	return TYPE_FIELDS[type] || DEFAULT_FIELDS;
}

export function createAddBlockDialog({ findSection, changed, renderAll }) {
	let pendingSectionId = null;
	let pendingIndex;
	let selectedChoice = DEFAULT_CHOICE;
	let pendingDiffFiles = [];

	function selectedType() {
		return (parseChoice(selectedChoice) || { type: "implementation" }).type;
	}

	function insertionIndex(section) {
		if (typeof pendingIndex !== "number") return section.blocks.length;
		return Math.max(0, Math.min(pendingIndex, section.blocks.length));
	}

	function makeField(field) {
		const wrapper = document.createElement("label");
		// .field alone would give a checkbox display:block; width:100% (forms-components.css:14),
		// which is what made the switch float on a row of its own, far from the words it belongs to.
		wrapper.className = field.kind === "checkbox" ? "field checkbox-field" : "field";
		const caption = document.createElement("span");
		caption.textContent = t(field.label);
		const control = document.createElement(field.kind === "textarea" ? "textarea" : "input");
		if (field.kind === "checkbox") {
			control.type = "checkbox";
			if (field.def) control.checked = true;
		} else if (field.kind === "file") {
			control.type = "file";
			control.accept = field.accept || "";
		} else if (field.kind !== "textarea") {
			control.type = "text";
		}
		if (field.kind !== "checkbox" && field.kind !== "file") control.value = field.def || "";
		if (field.kind === "textarea") control.className = "content-editor";
		control.setAttribute("data-ab", field.n);
		wrapper.appendChild(caption);
		wrapper.appendChild(control);
		return wrapper;
	}

	function reads(dialog, name) {
		const control = dialog.querySelector(`[data-ab="${name}"]`);
		if (!control) return undefined;
		if (control.type === "checkbox") return control.checked;
		return control.value.trim();
	}

	// The parts that wrap any body. Text areas are read untrimmed: a paragraph's own line
	// breaks are part of what the user wrote.
	function readParts(dialog) {
		return {
			showTitle: dialog.querySelector("#abShowTitle").checked,
			intro: dialog.querySelector("#abIntro").value,
			outro: dialog.querySelector("#abOutro").value,
			fold: dialog.querySelector("#abFold").checked,
		};
	}

	function resetParts(dialog) {
		dialog.querySelector("#abShowTitle").checked = true;
		dialog.querySelector("#abIntro").value = "";
		dialog.querySelector("#abOutro").value = "";
		dialog.querySelector("#abFold").checked = false;
		dialog.querySelector("#abIntroWrap").open = false;
		dialog.querySelector("#abOutroWrap").open = false;
	}

	// Whether the chosen body can be wrapped in a collapse box at all. A body that already
	// ends one — a diagram, or code with its working path — would be closed by its own "}}".
	function applyFoldAvailability(dialog) {
		// The annotation is a collapse box too, so one that will actually print takes the block's own
		// fold away — and it is the text in the field that decides, not a switch.
		const annotation = dialog.querySelector('[data-ab="workPath"]');
		const foldable = canFold({ type: selectedType(), workPath: annotation ? annotation.value : "" });
		const foldWrap = dialog.querySelector("#abFoldWrap");
		foldWrap.hidden = !foldable;
		foldWrap.title = foldable ? "" : t("block.foldNa");
		if (!foldable) dialog.querySelector("#abFold").checked = false;
	}

	function renderFields(dialog) {
		const fields = fieldsFor(selectedType());

		const mainRoot = dialog.querySelector("#abMain");
		mainRoot.replaceChildren();
		for (const field of fields.main) mainRoot.appendChild(makeField(field));

		const extraWrap = dialog.querySelector("#abExtraWrap");
		const extraRoot = dialog.querySelector("#abExtra");
		extraRoot.replaceChildren();
		extraWrap.hidden = fields.extra.length === 0;
		for (const field of fields.extra) extraRoot.appendChild(makeField(field));

		const annotation = dialog.querySelector('[data-ab="workPath"]');
		if (annotation) annotation.oninput = () => applyFoldAvailability(dialog);
		applyFoldAvailability(dialog);
		// renderFields runs on open, on a locale change and on every body change, which is exactly
		// when the ? needs re-naming.
		labelHelpButton(dialog.querySelector("[data-body-help]"), dialog.querySelector("#abBody").value.trim() || bodyName(selectedType()));

		const fileInput = dialog.querySelector('[data-ab="diffFile"]');
		if (fileInput) {
			fileInput.onchange = () => {
				const file = fileInput.files && fileInput.files[0];
				if (!file) return;
				const reader = new FileReader();
				reader.onload = () => {
					pendingDiffFiles = splitPatch(reader.result).map((item) => ({ ...item, selected: true }));
					renderDiffPreview(dialog);
				};
				reader.readAsText(file);
				fileInput.value = "";
			};
		}
		renderDiffPreview(dialog);
	}

	// The picker drives the fields, the default title and the fold availability. Only on
	// change: the control is free text, and repainting while someone types "dts" would throw
	// away their caret mid-word.
	function applyBodyChoice(dialog) {
		const input = dialog.querySelector("#abBody");
		const next = input.value.trim().toLowerCase();
		// Committing the word that is already chosen changes nothing, and rebuilding the fields
		// around them throws away what was typed into them. Browsers fire change on blur even when
		// the value only moved because a pick in the list set it, so this happens on the normal
		// path, not only by accident.
		if (next === selectedChoice.trim().toLowerCase()) return;
		selectedChoice = input.value;
		const type = selectedType();
		const title = dialog.querySelector("#abTitle");
		title.value = defaultTitle(type);
		input.value = type === "implementation" ? selectedChoice.trim().toLowerCase() : input.value;
		renderFields(dialog);
	}

	function renderDiffPreview(dialog) {
		const root = dialog.querySelector("#abDiffPreview");
		if (!root) return;
		const show = selectedType() === "diff" && pendingDiffFiles.length > 0;
		root.hidden = !show;
		if (!show) { root.replaceChildren(); return; }
		root.replaceChildren();
		for (const item of pendingDiffFiles) {
			const row = document.createElement("div");
			row.className = "note" + (item.selected ? "" : " nd-unused");
			row.dataset.abDiff = item.folder === "." ? item.name : `${item.folder}/${item.name}`;
			const pick = document.createElement("label");
			pick.className = "pick";
			const box = document.createElement("input");
			box.type = "checkbox";
			box.checked = item.selected;
			box.onchange = () => {
				item.selected = box.checked;
				row.classList.toggle("nd-unused", !box.checked);
			};
			const path = document.createElement("span");
			path.className = "path";
			path.textContent = item.name;
			pick.append(box, path);
			const body = document.createElement("div");
			body.className = "diff-body";
			body.textContent = item.folder === "." ? item.name : `${item.folder}/${item.name}`;
			body.title = item.content;
			row.append(pick, body);
			root.appendChild(row);
		}
	}

	function buildBlock(dialog, type, title) {
		if (type === "implementation") {
			return createImplementationBlock(
				title,
				// an empty annotation means no box, so no placeholder path is invented here
				reads(dialog, "workPath") || "",
				reads(dialog, "lang") || DEFAULT_CODE_LANG,
				reads(dialog, "content") || "",
				"", // description: no longer editable here — see IMPL_EXTRAS
				// the annotation box's caption comes from the interface, so a Chinese note does not
				// print an English "work path" line just because the dialog prefilled one
				reads(dialog, "workPathTitle") || t("block.workPath"),
			);
		}
		return block(type, title, reads(dialog, "content") || "");
	}

	function ensure() {
		let dialog = document.getElementById("abDialog");
		if (dialog) return dialog;
		dialog = document.createElement("dialog");
		dialog.id = "abDialog";
		dialog.className = "add-block-dialog";
		// The questions, in the order the parts come out in the Textile: what fills the block,
		// whether it is headed, what leads into it, what closes it, and whether to fold it.
		dialog.innerHTML = `
			<form method="dialog" id="abForm">
				<div class="dialog-head" data-i18n="section.addBlock"></div>
				<div class="dialog-body">
					<label class="field">
						<span data-i18n="block.type"></span>
						${bodyComboField(DEFAULT_CHOICE, 'id="abBody"')}
					</label>
					<div class="field-header">
						<span data-i18n="block.title"></span>
						<label class="inline-check"><input type="checkbox" id="abShowTitle" checked><span data-i18n="block.showTitle"></span></label>
						<label class="block-level-field"><span data-i18n="block.level"></span><input id="abLevel" type="number" min="1" step="1" value="1"></label>
					</div>
					<label class="field"><input id="abTitle" type="text"></label>
					<details id="abExtraWrap">
						<summary class="field-collapse" data-i18n="block.moreFields"></summary>
						<div id="abExtra"></div>
					</details>
					<details class="block-part" id="abIntroWrap">
						<summary class="field-collapse" data-i18n="block.intro"></summary>
						<textarea id="abIntro" class="content-editor" data-i18n-ph="block.narrationHint"></textarea>
					</details>
					<div id="abMain"></div>
					<div id="abDiffPreview" hidden></div>
					<label class="field block-part-switch" id="abFoldWrap">
						<input type="checkbox" id="abFold"><span data-i18n="block.fold"></span>
					</label>
					<details class="block-part" id="abOutroWrap">
						<summary class="field-collapse" data-i18n="block.outro"></summary>
						<textarea id="abOutro" class="content-editor" data-i18n-ph="block.narrationHint"></textarea>
					</details>
				</div>
				<div class="dialog-actions">
					<button type="button" id="abCancel" data-i18n="cancel"></button>
					<button type="submit" class="primary" data-i18n="add"></button>
				</div>
			</form>`;
		document.body.appendChild(dialog);
		// The list hangs off this dialog rather than the page (see anchored-popup.js: a modal
		// dialog paints over everything outside it), so closing the dialog has to close the list
		// with it — otherwise it stays "open" on a hidden field and the next ▾ click only wastes
		// itself closing something already out of sight.
		attachBodyCombo(dialog.querySelector("#abBody"), dialog.querySelector(".combo-toggle"));
		dialog.addEventListener("close", closeBodyCombo);
		// The ? explains the body currently in the field, so asking about "c" and asking about
		// 「只有文字」 are visibly two different questions.
		dialog.querySelector("[data-body-help]").onclick = (event) => {
			const field = dialog.querySelector("#abBody");
			openBlockHelp(selectedType(), { word: field.value.trim(), trigger: event.currentTarget });
		};
		// Keep a live dialog localised even if the language is toggled while it is open.
		document.addEventListener("i18n:change", () => {
			if (!dialog.open) return;
			applyStaticText(dialog);
			renderFields(dialog);
		});
		dialog.querySelector("#abBody").onchange = () => applyBodyChoice(dialog);
		dialog.querySelector("#abCancel").onclick = () => {
			pendingSectionId = null;
			dialog.close();
		};
		// Clicking the backdrop closes the dialog like Cancel (no block is added).
		dismissOnBackdrop(dialog, () => {
			pendingSectionId = null;
		});
		dialog.querySelector("#abForm").onsubmit = (event) => {
			event.preventDefault();
			if (!pendingSectionId) return;
			const choice = dialog.querySelector("#abBody").value || DEFAULT_CHOICE;
			const type = (parseChoice(choice) || { type: "implementation" }).type;
			const title = dialog.querySelector("#abTitle").value || defaultTitle(type);
			const section = findSection(pendingSectionId);
			const level = Math.max(1, Math.floor(Number(dialog.querySelector("#abLevel").value) || 1));
			const parts = readParts(dialog);
			const chosen = pendingDiffFiles.filter((item) => item.selected);
			if (type === "diff" && chosen.length) {
				let target = insertionIndex(section);
				let openId = null;
				// One body per file: each gets its own fold, while the lead-in and the closing
				// paragraph belong to the group, so they go on the first body only.
				const units = buildDiffUnits(chosen, level).map((unit, index) => Object.assign(unit, {
					showTitle: parts.showTitle,
					fold: parts.fold,
					intro: index === 0 ? parts.intro : "",
					outro: index === 0 ? parts.outro : "",
				}));
				for (const unit of units) {
					section.blocks.splice(target, 0, unit);
					target += 1;
					openId = unit.id;
				}
				pendingDiffFiles = [];
				pendingSectionId = null;
				pendingIndex = undefined;
				dialog.close();
				changed();
				renderAll({ openBlockId: openId });
				markEntering(openId, blockCard);
				return;
			}
			const newBlock = Object.assign(buildBlock(dialog, type, title), parts);
			applyChoice(newBlock, choice);
			newBlock.level = level;
			const target = insertionIndex(section);
			section.blocks.splice(target, 0, newBlock);
			pendingSectionId = null;
			pendingIndex = undefined;
			dialog.close();
			changed();
			renderAll({ openBlockId: newBlock.id });
			markEntering(newBlock.id, blockCard);
		};
		renderFields(dialog);
		return dialog;
	}

	function add(sectionId, atIndex) {
		pendingIndex = typeof atIndex === "number" ? atIndex : undefined;
		pendingDiffFiles = [];
		if (typeof HTMLDialogElement === "undefined") {
			const choice = prompt(`${t("block.type")}（c / shell / diff / log / ${t("blocktype.image")} / ${t("blocktype.mermaid")} / ${t("blocktype.none")}）`, DEFAULT_CHOICE) || DEFAULT_CHOICE;
			const type = (parseChoice(choice) || { type: "implementation" }).type;
			const title = prompt(t("block.title"), defaultTitle(type)) || "";
			const content = prompt(t("block.content")) || "";
			const targetSection = findSection(sectionId);
			const newBlock = type === "implementation"
				? createImplementationBlock(title || "api.c", undefined, DEFAULT_CODE_LANG, content)
				: block(type, title, content);
			applyChoice(newBlock, choice);
			newBlock.level = 1;
			const target = insertionIndex(targetSection);
			targetSection.blocks.splice(target, 0, newBlock);
			changed();
			renderAll({ openBlockId: newBlock.id });
			return;
		}
		pendingSectionId = sectionId;
		const dialog = ensure();
		applyStaticText(dialog);
		selectedChoice = DEFAULT_CHOICE;
		const bodyInput = dialog.querySelector("#abBody");
		bodyInput.value = DEFAULT_CHOICE;
		dialog.querySelector("#abTitle").value = defaultTitle("implementation");
		renderFields(dialog);
		resetParts(dialog);
		dialog.querySelector("#abLevel").value = 1;
		dialog.showModal();
		bodyInput.focus();
		bodyInput.select();
	}

	return { add };
}

// Pure mapping for the new-block "diff" preview: selected patch files become
// one implementation block each (title=file name, workPath=folder, diff content).
export function buildDiffUnits(chosen, level) {
	return chosen.map((item) => {
		const unit = createImplementationBlock(item.name, item.folder, "diff", item.content);
		unit.level = level;
		return unit;
	});
}
