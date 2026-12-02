// The body/language picker's list. The field stays a plain free-text input — type dts and dts is
// the language — and the ▾ beside it opens a list of what the app already understands, with a
// one-line note on the entries whose name does not say what they produce.
//
// Why not <datalist>: three things, one of which is a bug and two are not.
//   - Inside a modal <dialog> the browser's own popup did not land under the field. It is the
//     engine that positions it and nothing in CSS or ARIA exposes that position, so it is not
//     ours to fix — and the dialog is where a block is usually added.
//   - It filters by the value already in the field, so a field holding "c" offered only c and cpp.
//     Correct behaviour, and it looked exactly like a broken list.
//   - Its colours are the browser's.
// Owning the list also lets it say "shell — a terminal command box", which is the one thing the
// nine-entry card grid it replaced was better at.
import { createAnchoredPopup } from "../dom/anchored-popup.js";
import { bodyChoices, CHOICE_GROUPS } from "./body-choice.js";
import { escapeHtml } from "../../core/state.js";
import { t } from "../../i18n.js";

const POPUP_CLASS = "body-combo";
const LIST_ID = "bodyComboList";
const OPTION_ID = (index) => `${LIST_ID}-opt${index}`;

// One list for the whole document: the dialog and every block card share it, so opening it in one
// place closes it in another and no card leaves one behind. Keyed on the live document rather than
// captured at import time, because each jsdom test file boots its own.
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

// Opening shows everything; only typing narrows it. Matching the note as well as the word means
// searching "patch" finds diff.
function rowsFor(state) {
	const query = state.filter.trim().toLowerCase();
	const rows = bodyChoices().filter((row) => {
		if (!query) return true;
		return row.value.toLowerCase().includes(query) || row.hint.toLowerCase().includes(query);
	});
	const current = (state.input?.value || "").trim();
	// Any word is a language, so the list has to offer the one just typed even when nothing here
	// matches it — otherwise typing dts looks like it was rejected.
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
		// The typed-word row is not part of a group: a listbox may hold options directly, and
		// filing it under 主體 or 語言 would claim the app knows a word it has only just been told.
		const custom = row.group === "custom";
		if (!custom && row.group !== group) {
			group = row.group;
			const label = t(CHOICE_GROUPS[group]);
			wrap = document.createElement("div");
			// role="group" is what a listbox is allowed to hold besides options; the visible
			// heading is the group's name, so the text is hidden from AT and carried by aria-label.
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
		// jsdom has no scrollIntoView; in a browser this keeps the highlighted row inside the
		// list's own scrollbar when the user arrows past its edge.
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
	// A field near the right edge of a narrow column would push a content-sized list off-screen;
	// the shared popup clamps it back inside, but it should at least be as wide as its field.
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
	// Empty it. The rows were built for one field in one locale, and a hidden list still holding
	// them keeps nodes alive and makes anything that queries the document count rows nobody can
	// see — including these tests.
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

// The row click and Enter both end here. Committing means firing change — the same event the
// browser fires when someone types and tabs out — so nothing about the card or dialog handlers
// had to learn that this list exists. It fires even when the text is unchanged: an explicit pick
// is worth announcing, and deciding that a body it already has needs no rebuild is the handler's
// job (add-block-dialog.js and block-renderer.js both guard against it), which is the same guard
// that makes a redundant blur-commit harmless. Not tracking this in the list is deliberate — the
// moment it remembers values, a caller that resets the field behind its back is wrong.
function commit(state, value) {
	const input = state.input;
	const refocus = refocusers.get(input);
	close(state);
	if (!input) return;
	input.value = value;
	input.dispatchEvent(new Event("change", { bubbles: true }));
	// Picking rebuilds the card the field belongs to, so the field that should hold focus next is
	// a different node than the one that had it.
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

// The field that should hold focus after a pick. Per input, not per list: the dialog and every
// card share one list, and only the picker that was used knows how to find its field again after
// its own container was rebuilt.
const refocusers = new WeakMap();

// The markup, in one place, so a card and the dialog cannot drift apart: a free-text field that
// carries the ARIA combobox pattern itself, the ▾ that opens the shared list, and the `?` that
// explains the body. The `?` sits in the same row rather than in the field's caption because the
// caption is what names the input — moving it out of the <label> would leave the field unnamed.
// The role and its relations live here rather than in attachBodyCombo so a field is correctly
// described even before its behaviour is wired up. `attributes` holds the caller's own attributes
// (its id or data hook).
export function bodyComboField(value, attributes) {
	const label = escapeHtml(t("bodysuggest.openList"));
	return `<span class="combo">
	<input type="text" ${attributes} value="${escapeHtml(value)}" role="combobox" aria-expanded="false" aria-haspopup="listbox" aria-controls="${LIST_ID}" aria-autocomplete="list" autocomplete="off" spellcheck="false">
	<button type="button" class="combo-toggle" aria-expanded="false" aria-label="${label}" title="${label}" data-i18n-aria="bodysuggest.openList" data-i18n-title="bodysuggest.openList">▾</button>
	<button type="button" class="body-help-btn" data-body-help aria-haspopup="dialog">?</button>
</span>`;
}

// The `?`'s accessible name names the body it explains, so it has to be set where the current
// choice is known — and refreshed whenever that choice changes.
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
		// Swallow mousedown so the field keeps focus. Without this the click blurs the field first,
		// the blur handler closes the list, and the click handler below then sees a closed list and
		// opens it again — so the toggle could open the list but never close it. jsdom cannot show
		// this (a dispatched click does not move focus), which is why the browser spec pins it:
		// e2e/sections/block-body-picker.spec.js, "the toggle closes it again".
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
		// The list changed height, so its flip decision may have too.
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
			// The dialog closes on Escape too; while the list is up, Escape belongs to the list.
			if (!isOpen(state) || state.input !== input) return;
			event.preventDefault();
			close(state);
			return;
		}
		if (event.key === "Enter") {
			if (!isOpen(state) || state.input !== input) return;
			// Inside the add-block dialog Enter means "add the block", so swallowing it here has
			// to be deliberate: with the list up it means "take this row".
			event.preventDefault();
			const rows = state.rows || [];
			const row = state.active >= 0 ? rows[state.active] : null;
			commit(state, row ? row.value : input.value.trim());
		}
	});

	// Leaving the field closes the list. The value is already committed by the browser's own
	// change event, which is what the card and dialog listen for.
	input.addEventListener("blur", () => {
		if (isOpen(state) && state.input === input) close(state);
	});

	const node = state.popup.element();
	node.addEventListener("mousedown", (event) => {
		// Keep the caret in the field: without this, clicking a row moves focus away, the blur
		// handler closes the list, and the click never lands.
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
			// A click that does not land on an element (dispatched at the document, or on a text
			// node) has nothing to match against, and closest() is not there to ask.
			if (typeof event.target?.closest !== "function") return;
			if (node.contains(event.target) || event.target.closest(".combo-toggle")) return;
			close(state);
		});
		// A language picker whose list is open is the one thing a locale switch cannot leave
		// behind: the rows are translated words.
		document.addEventListener("i18n:change", () => close(state));
	}
}

// Test and lifecycle hook: a caller that throws away the DOM around an open list.
export function closeBodyCombo() {
	close(stateOf());
}
