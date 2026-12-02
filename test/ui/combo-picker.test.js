// The body/language picker's list: what it offers, how a pick reaches the app, and where the
// popup ends up. It replaces <datalist>, whose popup the browser positioned (wrongly, inside a
// modal dialog), filtered by the field's own value, and painted in the browser's colours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

// The two hosts are filled in below with the app's own markup builder, so these tests exercise
// the attributes a real field carries rather than a hand-written approximation of them.
const { w, errors } = makeDom(`
	<div class="field" id="host1"></div>
	<dialog id="other"><div id="host2"></div></dialog>
`);
const { attachBodyCombo, bodyComboField, closeBodyCombo } = await import("../../src/ui/editor/body-combo.js");
const { applyStaticText, getLocale, LOCALES, setLocale, t } = await import("../../src/i18n.js");

const dialog = w.document.getElementById("other");
w.document.getElementById("host1").innerHTML = bodyComboField("c", 'id="field"');
w.document.getElementById("host2").innerHTML = bodyComboField("log", 'id="field2"');

const field = w.document.getElementById("field");
const field2 = w.document.getElementById("field2");
const toggle = w.document.querySelector("#host1 .combo-toggle");
const toggle2 = w.document.querySelector("#host2 .combo-toggle");

let commits = [];
for (const input of [field, field2]) {
	input.addEventListener("change", () => commits.push(`${input.id}:${input.value}`));
}
attachBodyCombo(field, toggle);
attachBodyCombo(field2, toggle2);

const list = () => w.document.querySelector(".body-combo");
const open = () => Boolean(list() && !list().hidden);
// The rows the list already knew, and the row offering the word just typed, asserted apart: which
// of the two a query produces is the behaviour under test.
const offered = () => [...w.document.querySelectorAll(".combo-option:not(.combo-custom)")]
	.map((el) => el.querySelector(".combo-value").textContent);
const customRow = () => w.document.querySelector(".combo-custom .combo-value");
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
function key(target, name) {
	const event = new w.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
	target.dispatchEvent(event);
	return event;
}
function type(input, text) {
	input.value = text;
	input.dispatchEvent(new w.Event("input", { bubbles: true }));
}
function reset() {
	closeBodyCombo();
	commits = [];
	field.value = "c";
	field2.value = "log";
}

// Emulate the browser's mouse behaviour, which jsdom does not have: pressing a button whose
// mousedown is not prevented moves focus out of the field, and losing focus is what commits and
// closes things. Without this rule applied by hand, the unit tests pass against code that is broken
// the moment a real pointer touches the toggle.
function mousePress(el, { from = null } = {}) {
	const down = new w.MouseEvent("mousedown", { bubbles: true, cancelable: true });
	el.dispatchEvent(down);
	if (!down.defaultPrevented && from && w.document.activeElement === from) {
		from.dispatchEvent(new w.FocusEvent("blur"));
	}
	el.dispatchEvent(new w.MouseEvent("mouseup", { bubbles: true, cancelable: true }));
	const click = new w.MouseEvent("click", { bubbles: true, cancelable: true });
	el.dispatchEvent(click);
	return click;
}

test("the field describes itself before anything is opened", () => {
	assert.equal(field.getAttribute("role"), "combobox");
	assert.equal(field.getAttribute("aria-expanded"), "false");
	assert.equal(field.getAttribute("aria-haspopup"), "listbox");
	assert.equal(field.getAttribute("aria-controls"), "bodyComboList", "points at the list it will open");
	assert.equal(field.getAttribute("aria-autocomplete"), "list");
});

test("opening lists every choice, not the ones matching what is already typed", () => {
	reset();
	click(toggle);
	assert.ok(open(), "the list is up");
	assert.equal(list().getAttribute("role"), "listbox");
	const shown = offered();
	for (const word of ["c", "cpp", "python", "shell", "diff", "log", "json", "yaml"]) {
		assert.ok(shown.includes(word), `${word} is offered even though the field holds "c"`);
	}
	for (const word of [t("blocktype.none"), t("blocktype.image"), t("blocktype.mermaid")]) {
		assert.ok(shown.includes(word), `the ${word} body is offered`);
	}
	const groups = [...list().querySelectorAll('[role="group"]')].map((el) => el.getAttribute("aria-label"));
	assert.deepEqual(groups, [t("bodysuggest.groupBody"), t("bodysuggest.groupLang")]);
	assert.equal(field.getAttribute("aria-expanded"), "true");
	click(toggle);
	assert.ok(!open(), "the toggle closes it again");
});

// The reason this is a separate test rather than a second click(toggle) in the one above: a real
// press moves focus, and the resulting blur closes the list before the click handler runs. If the
// toggle's mousedown is not swallowed, the click then sees a closed list and opens it again — so
// the button can open the list but never shut it.
test("pressing ▾ again closes the list, in the browser's blur-then-click order", () => {
	reset();
	field.focus();
	mousePress(toggle, { from: field });
	assert.ok(open(), "the first press opens it");
	assert.equal(w.document.activeElement, field, "and the caret stays where it was");
	mousePress(toggle, { from: field });
	assert.ok(!open(), "the second press closes it instead of opening it a second time");
});

test("the entries that are not self-explanatory carry a one-line note", () => {
	reset();
	click(toggle);
	const rowOf = (word) => [...w.document.querySelectorAll(".combo-option")]
		.find((el) => el.querySelector(".combo-value").textContent === word);
	assert.equal(rowOf("shell").querySelector(".combo-hint").textContent, t("bodysuggest.shell"));
	assert.equal(rowOf("diff").querySelector(".combo-hint").textContent, t("bodysuggest.diff"));
	assert.equal(rowOf("c").querySelector(".combo-hint"), null, "a language needs no note: it is a code box in that language");
});

test("typing narrows the list, and a word it has never heard is still offered", () => {
	reset();
	click(toggle);
	type(field, "sh");
	assert.deepEqual(offered(), ["shell"], "only shell matches");
	assert.equal(customRow().textContent, t("bodysuggest.useWord", { word: "sh" }), "and the word typed is still usable");
	type(field, "dts");
	assert.deepEqual(offered(), [], "nothing in the list matches");
	assert.equal(customRow().textContent, t("bodysuggest.useWord", { word: "dts" }), "unknown words are languages, not mistakes");
	click(w.document.querySelector(".combo-custom"));
	assert.equal(field.value, "dts");
	assert.deepEqual(commits, ["field:dts"], "one commit, the same change event a tab-out would fire");
	assert.ok(!open(), "picking closes the list");
});

test("clicking a row commits it, closes the list and keeps the caret", () => {
	reset();
	click(toggle);
	type(field, "py");
	const python = w.document.querySelector(".combo-option");
	assert.ok(python.querySelector(".combo-value").textContent.includes("python"));
	// Focus must not move to the list, or the blur handler would close it before the click lands.
	const down = new w.MouseEvent("mousedown", { bubbles: true, cancelable: true });
	list().dispatchEvent(down);
	assert.ok(down.defaultPrevented, "the list never steals the caret");
	click(python);
	assert.equal(field.value, "python");
	assert.deepEqual(commits, ["field:python"]);
	assert.ok(!open());
});

test("picking the body that is already there announces it exactly once", () => {
	reset();
	click(toggle);
	const c = [...w.document.querySelectorAll(".combo-option")]
		.find((el) => el.querySelector(".combo-value").textContent === "c");
	click(c);
	// One change event, no more: whether a body the block already has needs any rebuild at all is
	// the handler's call, and both of them guard against it (block-renderer, add-block-dialog).
	assert.deepEqual(commits, ["field:c"]);
	assert.ok(!open());
});

test("the keyboard drives it without the mouse", () => {
	reset();
	const first = () => list().querySelector(".combo-option .combo-value").textContent;
	const down = key(field, "ArrowDown");
	assert.ok(down.defaultPrevented, "the page does not scroll instead");
	assert.ok(open(), "ArrowDown opens it");
	assert.equal(field.getAttribute("aria-activedescendant"), "bodyComboList-opt0", "the first row is active");
	key(field, "ArrowDown");
	assert.equal(field.getAttribute("aria-activedescendant"), "bodyComboList-opt1");
	const expected = first();
	key(field, "ArrowUp");
	assert.equal(field.getAttribute("aria-activedescendant"), "bodyComboList-opt0");
	assert.ok(list().querySelector(".combo-option.is-active"), "the active row is marked");
	const enter = key(field, "Enter");
	assert.ok(enter.defaultPrevented, "Enter takes the row instead of submitting the dialog");
	assert.equal(field.value, expected);
	assert.deepEqual(commits, [`field:${expected}`]);
	assert.ok(!open());
});

test("Enter with nothing highlighted accepts what was typed", () => {
	reset();
	click(toggle);
	type(field, "dts");
	// No arrowing: the word in the field is already the answer, and Enter should not make the
	// user reach for the mouse to keep it.
	key(field, "Enter");
	assert.equal(field.value, "dts");
	assert.deepEqual(commits, ["field:dts"]);
	assert.ok(!open());
});

test("Escape closes the list and keeps whatever was typed", () => {
	reset();
	click(toggle);
	type(field, "cfg");
	const escape = key(field, "Escape");
	assert.ok(escape.defaultPrevented, "and does not close the dialog behind it");
	assert.ok(!open());
	assert.equal(field.value, "cfg", "the word is still there to carry on with");
	assert.deepEqual(commits, [], "Escape alone commits nothing");
});

test("clicking anywhere else closes it", () => {
	reset();
	click(toggle);
	w.document.body.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
	assert.ok(!open());
});

test("one list serves every field, mounted where its field lives", () => {
	reset();
	click(toggle);
	assert.equal(w.document.querySelectorAll(".body-combo").length, 1, "not one per card");
	dialog.showModal();
	click(toggle2);
	assert.equal(w.document.querySelectorAll(".body-combo").length, 1, "the same node, re-anchored");
	assert.equal(list().parentElement, dialog, "inside the dialog: a modal dialog paints over anything outside it");
	const second = list().querySelectorAll(".combo-option")[1].querySelector(".combo-value").textContent;
	click(list().querySelectorAll(".combo-option")[1]);
	assert.equal(field2.value, second, "the row clicked is the row that lands in the field");
	assert.deepEqual(commits, [`field2:${second}`]);
});

test("the list is built in the language the interface is in", () => {
	const before = getLocale();
	const other = before === "zh" ? "en" : "zh";
	setLocale(other);
	try {
		reset();
		click(toggle);
		const groups = [...list().querySelectorAll('[role="group"]')].map((el) => el.getAttribute("aria-label"));
		assert.deepEqual(groups, [LOCALES[other]["bodysuggest.groupBody"], LOCALES[other]["bodysuggest.groupLang"]]);
		assert.ok(offered().includes(LOCALES[other]["blocktype.mermaid"]), "the body rows use this locale's word");
	} finally {
		setLocale(before);
	}
});

test("an icon-only toggle gets its accessible name from the dictionary", () => {
	const holder = w.document.createElement("div");
	holder.innerHTML = bodyComboField("c", "data-btype");
	assert.ok(holder.innerHTML.includes('data-i18n-aria="bodysuggest.openList"'));
	const toggleNode = holder.querySelector(".combo-toggle");
	toggleNode.setAttribute("aria-label", "");
	applyStaticText(holder);
	assert.equal(toggleNode.getAttribute("aria-label"), t("bodysuggest.openList"));
});

// Last on purpose: everything above drives the picker through its listeners, and a listener that
// throws is something jsdom hides rather than something it fails the test on.
test("driving the picker never threw inside a listener", () => {
	assert.deepEqual(errors, []);
});
