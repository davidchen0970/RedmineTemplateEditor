import { createId, DEFAULT_CODE_LANG } from "../../core/state.js";
import { ensureBlockContents } from "../../textile/generator.js";
import { applyDefaults, canFold, createBlockElement, renderContents } from "./block-view.js";
import { applyChoice, choiceOf, choiceSignature } from "./body-choice.js";
import { bodyLang } from "./block-view.js";
import { attachBodyCombo, labelHelpButton } from "./body-combo.js";
import { openBlockHelp } from "../dialogs/block-help-dialog.js";
import { getMaxBlockLevel, normalizeBlockLevel } from "./ui-state.js";
import { slideReorder } from "../motion/card-slide.js";
import { markEntering, markLeaving } from "../motion/card-stage.js";
import { confirmDelete } from "../dialogs/confirm-dialog.js";
import { blockCard } from "../dom/card.js";
import { createAnchoredPopup } from "../dom/anchored-popup.js";
import { t } from "../../i18n.js";

// A stored fold is the only fold there is now, and the annotation box takes it away: both are
// {{collapse()}} and a body can only carry one. Returns whether a fold was dropped, which is the
// one case that needs a repaint — the row itself disappears with the flag.
function syncFoldSwitch(element, block) {
	const fold = element.querySelector("[data-b-fold]");
	if (!fold || canFold(block)) return false;
	fold.checked = false;
	block.fold = false;
	return true;
}

export function createBlockRenderer({
	getState,
	findSection,
	changed,
	renderAll,
	addBlock,
	getShowLevel
}) {
	function move(sectionId, blockId, direction) {
		const section = findSection(sectionId);
		const index = section.blocks.findIndex((item) => item.id === blockId);
		const target = index + direction;
		if (index < 0 || target < 0 || target >= section.blocks.length) return;
		const locate = blockCard;
		const play = slideReorder([section.blocks[index].id, section.blocks[target].id], locate);
		[section.blocks[index], section.blocks[target]] = [section.blocks[target], section.blocks[index]];
		changed();
		renderAll();
		play();
	}

	// The per-block "more" menu hangs on document.body (see anchored-popup.js) so it escapes
	// .block's transform stacking and clipping context. One popup is shared by every card; the
	// id of the block it is open for is tracked here so clicking its toggle again closes it.
	const more = createAnchoredPopup({ className: "more-popup" });
	let moreAnchorId = null;
	// The popup node outlives every open/close, so its outside-click listener must be attached
	// exactly once — the old code got that for free from a "created yet?" check that no longer
	// exists now that mounting lives in the shared module.
	let dismissWired = false;

	function hideMore() {
		moreAnchorId = null;
		more.hide();
		if (more.current) more.current.replaceChildren();
	}

	function getMorePopup() {
		const popup = more.element();
		if (!dismissWired) {
			dismissWired = true;
			document.addEventListener("click", (event) => {
				if (!popup.hidden && !event.target.closest("[data-block-more]") && !popup.contains(event.target)) {
					hideMore();
				}
			});
		}
		return popup;
	}

	function moreItem(label, danger, onClick) {
		const button = document.createElement("button");
		button.type = "button";
		if (danger) button.className = "danger";
		button.textContent = label;
		button.onclick = () => { onClick(); hideMore(); };
		return button;
	}

	function showLabel(sectionId, blockId) {
		const found = (findSection(sectionId)?.blocks || []).find((item) => item.id === blockId);
		return found ? (found.title || found.type || "") : "";
	}

	function doDelete(sectionId, blockId) {
		markLeaving(blockId, blockCard, () => {
			findSection(sectionId).blocks = findSection(sectionId).blocks.filter((item) => item.id !== blockId);
			changed();
			renderAll();
		});
	}

	function askDelete(sectionId, blockId) {
		confirmDelete({
			heading: t("block.delete"),
			text: t("block.delText", { name: showLabel(sectionId, blockId) }),
			confirmLabel: t("delete"),
			onConfirm: () => doDelete(sectionId, blockId),
		});
	}

	function openMore(toggle, sectionId, blockId) {
		const popup = getMorePopup();
		if (!popup.hidden && moreAnchorId === blockId) {
			hideMore();
			return;
		}
		moreAnchorId = blockId;
		const section = findSection(sectionId);
		const index = section ? section.blocks.findIndex((item) => item.id === blockId) : -1;
		popup.replaceChildren(
			moreItem(t("block.before"), false, () => addBlock(sectionId, index)),
			moreItem(t("block.after"), false, () => addBlock(sectionId, index + 1)),
			moreItem(t("block.copy"), false, () => duplicate(sectionId, findSection(sectionId).blocks.find((b) => b.id === blockId))),
			moreItem(t("block.delete"), true, () => askDelete(sectionId, blockId)),
		);
		more.show(toggle);
		// Replay the pop-in: the animation only runs when the class is (re)applied.
		popup.classList.remove("mo-pop");
		void popup.offsetWidth;
		popup.classList.add("mo-pop");
	}

	function duplicate(sectionId, source) {
		const section = findSection(sectionId);
		const index = section.blocks.findIndex((item) => item.id === source.id);
		const copy = JSON.parse(JSON.stringify(source));
		copy.id = createId();
		if (getState().ui?.collapsed?.blocks) delete getState().ui.collapsed.blocks[copy.id];
		if (copy.showTitle !== false && copy.type !== "image") copy.title = (copy.title || "") + " copy";
		section.blocks.splice(index + 1, 0, copy);
		changed();
		renderAll();
		markEntering(copy.id, blockCard);
	}

	function bind(element, sectionId, block, maxLevel, index = 0) {
		element.querySelector("[data-block-more]").onclick = (event) => openMore(event.currentTarget, sectionId, block.id);
		const bodyField = element.querySelector("[data-btype]");
		attachBodyCombo(bodyField, element.querySelector(".combo-toggle"), {
			// Choosing a body rebuilds this card, so the field worth focusing is the one in the
			// card that replaces it — not the node being thrown away.
			refocus: () => blockCard(block.id)?.querySelector("[data-btype]"),
		});
		// The ? explains the body this block has, not a generic category: the same button on two
		// cards reads "怎麼用「c」？" and "怎麼用「只有文字」？".
		const help = element.querySelector("[data-body-help]");
		labelHelpButton(help, choiceOf(block));
		help.onclick = () => openBlockHelp(block.type, {
			word: choiceOf(block),
			lang: bodyLang(block),
			trigger: help,
		});
		// change, not input: the field is free text, and rebuilding the card on every
		// keystroke while someone types "dts" would throw away their caret and half-typed word.
		bodyField.onchange = (event) => {
			const before = choiceSignature(block);
			if (!applyChoice(block, event.target.value)) {
				event.target.value = choiceOf(block);
				return;
			}
			applyDefaults(block);
			changed();
			if (choiceSignature(block) === before) {
				// The same body, only written differently ("C" for c): the block and the field
				// should agree, and that is all that has to happen. Rebuilding the card here would
				// discard the caret and any half-typed text in its other fields.
				event.target.value = choiceOf(block);
				return;
			}
			renderAll({
				openBlockId: block.id
			});
		};
		element.querySelector("[data-btitle]").oninput = (event) => {
			block.title = event.target.value;
			changed();
		};
		element.querySelector("[data-b-showtitle]").onchange = (event) => {
			block.showTitle = event.target.checked;
			changed();
		};
		// Only rendered for a block that is already folded (block-view.js), and switching it off is
		// what removes the row — so this is the rare case where a repaint is the point.
		const foldSwitch = element.querySelector("[data-b-fold]");
		if (foldSwitch) foldSwitch.onchange = (event) => {
			block.fold = event.target.checked;
			changed();
			renderAll({ openBlockId: block.id });
		};
		element.querySelector("[data-b-intro]").oninput = (event) => {
			block.intro = event.target.value;
			changed();
		};
		element.querySelector("[data-b-outro]").oninput = (event) => {
			block.outro = event.target.value;
			changed();
		};
		element.querySelector("[data-blevel]").oninput = (event) => {
			block.level = normalizeBlockLevel(event.target.value, maxLevel);
			event.target.value = block.level;
			changed();
			renderAll();
		};
		element.querySelector("[data-bup]").onclick = () => move(sectionId, block.id, -1);
		element.querySelector("[data-bdown]").onclick = () => move(sectionId, block.id, 1);
		element.querySelector("[data-add-content]").onclick = () => {
			block.contents.push(block.type === "implementation" ? { content: "", lang: DEFAULT_CODE_LANG } : "");
			changed();
			renderAll();
		};
		const showWork = element.querySelector("[data-show-work]");
		if (showWork) showWork.onchange = (event) => {
			// Only notes saved while the switch existed render it. Ticking it back on forgets the
			// flag entirely so the block follows the rule everyone else is under from then on;
			// unticking it keeps the text and stops the box printing.
			if (event.target.checked) delete block.showWorkPath;
			else block.showWorkPath = false;
			syncFoldSwitch(element, block);
			changed();
		};
		element.querySelectorAll("[data-cont-index]").forEach((input) => input.oninput = (event) => {
			const index = Number(input.dataset.contIndex);
			if (block.type === "implementation") block.contents[index] = { ...block.contents[index], content: event.target.value };
			else block.contents[index] = event.target.value;
			ensureBlockContents(block);
			changed();
		});
		element.querySelectorAll("[data-del-content]").forEach((button) => button.onclick = () => {
			const index = Number(button.dataset.delContent);
			if (block.contents.length <= 1) {
				block.contents[0] = block.type === "implementation" ? { content: "", lang: DEFAULT_CODE_LANG } : "";
			} else {
				block.contents.splice(index, 1);
			}
			ensureBlockContents(block);
			changed();
			renderAll();
		});
		element.querySelectorAll("[data-dup-content]").forEach((button) => button.onclick = () => {
			const index = Number(button.dataset.dupContent);
			const source = block.contents[index];
			const copy = (typeof source === "object" ? { content: source.content, lang: source.lang } : source);
			block.contents.splice(index + 1, 0, copy);
			ensureBlockContents(block);
			changed();
			renderAll();
		});
		element.querySelectorAll("[data-cont-lang]").forEach((input) => input.oninput = (event) => {
			const index = Number(input.dataset.contLang);
			if (block.type === "implementation") block.contents[index] = { ...block.contents[index], lang: event.target.value };
			changed();
		});
		const map = {
			work: "workPath",
			"work-title": "workPathTitle",
		};
		const workTitleInput = element.querySelector("[data-work-title]");
		if (workTitleInput) workTitleInput.oninput = (event) => {
			block.workPathTitle = event.target.value;
			changed();
		};
		Object.entries(map).forEach(([name, key]) => {
			if (name === "work-title") return;
			const input = element.querySelector(`[data-${name}]`);
			if (!input) return;
			input.oninput = (event) => {
				block[key] = event.target.value;
				// Typing the first character of an annotation adds a collapse box to the body, which
				// takes away the block's own fold; clearing it gives the fold back. The switch is
				// updated in place — a repaint per keystroke is the stutter this file already fixed
				// once for the old show/hide switch.
				if (key === "workPath" && syncFoldSwitch(element, block)) {
					changed();
					renderAll({ openBlockId: block.id });
					return;
				}
				changed();
			};
		});
	}

	function render(sectionId, block, index = 0, { open = false, onToggle = null } = {}) {
		ensureBlockContents(block);
		const section = findSection(sectionId);
		const maxLevel = getMaxBlockLevel(section, index);
		block.level = normalizeBlockLevel(block.level, maxLevel);
		applyDefaults(block);
		const element = createBlockElement(block, maxLevel, {
			open,
			onToggle,
			showLevel: getShowLevel ? getShowLevel() : true,
		});
		element.dataset.block = block.id;
		renderContents(element, block);
		bind(element, sectionId, block, maxLevel, index);
		return element;
	}
	return {
		render
	};
}
