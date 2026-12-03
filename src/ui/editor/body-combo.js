import { createAnchoredPopup } from "../dom/anchored-popup.js";
import { bodyChoices, CHOICE_GROUPS } from "./body-choice.js";
import { escapeHtml } from "../../core/state.js";
import { t } from "../../i18n.js";

const POPUP_CLASS = "body-combo";
const LIST_ID = "bodyComboList";
const OPTION_ID = (index) => `${LIST_ID}-opt${index}`;

let shared = null;

function stateOf() {
	if (!shared || shared.doc !== document) {
		shared = {
			doc: document,
			popup: createAnchoredPopup({ className: POPUP_CLASS }),
			input: null,
			filter: "",
			active: -1,
			wired: false,
		};
	}
	return shared;
}

function rowsFor(state) {
	const query = state.filter.trim().toLowerCase();
	const rows = bodyChoices().filter((row) => {
		if (!query) return true;
		return row.value.toLowerCase().includes(query) || row.hint.toLowerCase().includes(query);
	});
	const current = (state.input?.value || "").trim();
	if (query && !rows.some((row) => row.value.toLowerCase() === query)) {
		rows.push({ group: "custom", value: current, hint: "", custom: true });
	}
	return rows;
}

function render(state) {
	const node = state.popup.element();
	node.id = LIST_ID;
	node.setAttribute("role", "listbox");
	node.setAttribute("aria-label", t("block.type"));
	const rows = rowsFor(state);
	const children = [];
	let group = null;
	let wrap = null;
	rows.forEach((row, index) => {
		const custom = row.group === "custom";
		if (!custom && row.group !== group) {
			group = row.group;
			const label = t(CHOICE_GROUPS[group]);
			wrap = document.createElement("div");
			wrap.setAttribute("role", "group");
			wrap.setAttribute("aria-label", label);
			const heading = document.createElement("div");
			heading.className = "combo-group";
			heading.setAttribute("aria-hidden", "true");
			heading.textContent = label;
			wrap.appendChild(heading);
			children.push(wrap);
		}
		const option = document.createElement("div");
		option.className = "combo-option";
		option.id = OPTION_ID(index);
		option.setAttribute("role", "option");
		option.setAttribute("aria-selected", String(index === state.active));
		option.dataset.index = String(index);
		if (row.custom) option.classList.add("combo-custom");
		if (index === state.active) option.classList.add("is-active");
		const value = document.createElement("span");
		value.className = "combo-value";
		value.textContent = row.custom ? t("bodysuggest.useWord", { word: row.value }) : row.value;
		option.appendChild(value);
		if (row.hint) {
			const hint = document.createElement("span");
			hint.className = "combo-hint";
			hint.textContent = row.hint;
			option.appendChild(hint);
		}
		if (custom) children.push(option);
		else wrap.appendChild(option);
	});
	node.replaceChildren(...children);
	state.rows = rows;
	if (state.active >= rows.length) state.active = rows.length - 1;
	if (state.active < 0) {
		state.input?.removeAttribute("aria-activedescendant");
	} else {
		state.input?.setAttribute("aria-activedescendant", OPTION_ID(state.active));
		const active = node.querySelector(`#${OPTION_ID(state.active)}`);
		if (active && typeof active.scrollIntoView === "function") active.scrollIntoView({ block: "nearest" });
	}
	return rows;
}

function isOpen(state) {
	return Boolean(state.popup.current && !state.popup.current.hidden);
}

function open(state, input) {
	state.input = input;
	state.filter = "";
	state.active = -1;
	render(state);
	const node = state.popup.show(input);
	node.style.minWidth = `${input.offsetWidth}px`;
	state.popup.place();
	input.setAttribute("aria-expanded", "true");
	input.parentElement?.querySelector(".combo-toggle")?.setAttribute("aria-expanded", "true");
	return node;
}

function close(state) {
	if (!isOpen(state)) return;
	const input = state.input;
	const node = state.popup.current;
	state.popup.hide();
	if (node) node.replaceChildren();
	state.rows = [];
	state.active = -1;
	if (input?.isConnected) {
		input.setAttribute("aria-expanded", "false");
		input.removeAttribute("aria-activedescendant");
		input.parentElement?.querySelector(".combo-toggle")?.setAttribute("aria-expanded", "false");
	}
	state.input = null;
}

function commit(state, value) {
	const input = state.input;
	const refocus = refocusers.get(input);
	close(state);
	if (!input) return;
	input.value = value;
	input.dispatchEvent(new Event("change", { bubbles: true }));
	const next = refocus ? refocus() : input;
	if (next && typeof next.focus === "function") next.focus();
}

function move(state, delta) {
	const rows = state.rows || render(state);
	if (!rows.length) return;
	const count = rows.length;
	const from = state.active < 0 ? (delta > 0 ? -1 : 0) : state.active;
	let next = from + delta;
	if (next < 0) next = count - 1;
	if (next >= count) next = 0;
	state.active = next;
	render(state);
}

const refocusers = new WeakMap();

export function bodyComboField(value, attributes) {
	const label = escapeHtml(t("bodysuggest.openList"));
	return `<span class="combo">
	<input type="text" ${attributes} value="${escapeHtml(value)}" role="combobox" aria-expanded="false" aria-haspopup="listbox" aria-controls="${LIST_ID}" aria-autocomplete="list" autocomplete="off" spellcheck="false">
	<button type="button" class="combo-toggle" aria-expanded="false" aria-label="${label}" title="${label}" data-i18n-aria="bodysuggest.openList" data-i18n-title="bodysuggest.openList">▾</button>
	<button type="button" class="body-help-btn" data-body-help aria-haspopup="dialog">?</button>
</span>`;
}

export function labelHelpButton(button, word) {
	if (!button) return;
	const text = t("blockhelp.open", { type: word });
	button.title = text;
	button.setAttribute("aria-label", text);
}

export function attachBodyCombo(input, toggle, { refocus = null } = {}) {
	if (!input) return;
	const state = stateOf();
	refocusers.set(input, refocus);

	if (toggle) {
		toggle.addEventListener("mousedown", (event) => event.preventDefault());
		toggle.onclick = () => {
			if (isOpen(state) && state.input === input) close(state);
			else open(state, input);
			input.focus();
		};
	}

	input.addEventListener("input", () => {
		if (!isOpen(state) || state.input !== input) return;
		state.filter = input.value;
		state.active = -1;
		render(state);
		state.popup.place();
	});

	input.addEventListener("keydown", (event) => {
		const keys = { ArrowDown: 1, ArrowUp: -1 };
		if (keys[event.key]) {
			event.preventDefault();
			if (!isOpen(state) || state.input !== input) open(state, input);
			move(state, keys[event.key]);
			return;
		}
		if (event.key === "Home" || event.key === "End") {
			if (!isOpen(state) || state.input !== input) return;
			event.preventDefault();
			state.active = event.key === "Home" ? 0 : Math.max(0, (state.rows?.length || 1) - 1);
			render(state);
			return;
		}
		if (event.key === "Escape") {
			if (!isOpen(state) || state.input !== input) return;
			event.preventDefault();
			close(state);
			return;
		}
		if (event.key === "Enter") {
			if (!isOpen(state) || state.input !== input) return;
			event.preventDefault();
			const rows = state.rows || [];
			const row = state.active >= 0 ? rows[state.active] : null;
			commit(state, row ? row.value : input.value.trim());
		}
	});

	input.addEventListener("blur", () => {
		if (isOpen(state) && state.input === input) close(state);
	});

	const node = state.popup.element();
	node.addEventListener("mousedown", (event) => {
		event.preventDefault();
	});
	if (!state.wired) {
		state.wired = true;
		node.addEventListener("click", (event) => {
			const option = event.target?.closest?.(".combo-option");
			if (!option) return;
			const row = (state.rows || [])[Number(option.dataset.index)];
			if (row) commit(state, row.value);
		});
		document.addEventListener("click", (event) => {
			if (!isOpen(state)) return;
			if (typeof event.target?.closest !== "function") return;
			if (node.contains(event.target) || event.target.closest(".combo-toggle")) return;
			close(state);
		});
		document.addEventListener("i18n:change", () => close(state));
	}
}

export function closeBodyCombo() {
	close(stateOf());
}
