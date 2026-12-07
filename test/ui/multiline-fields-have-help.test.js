import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname, relative } from "node:path";
import { JSDOM } from "jsdom";
import { makeDom } from "../_dom.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { w, errors } = makeDom('<div id="sections"></div><div id="env"></div>');
const { createFormRenderer } = await import("../../src/ui/editor/form-renderer.js");
const { createBlockRenderer } = await import("../../src/ui/editor/block-renderer.js");
const { createSectionRenderer } = await import("../../src/ui/editor/section-renderer.js");
const { FIELD_HELP_KEYS } = await import("../../src/ui/editor/field-help.js");
const { formFieldHelpZh } = await import("../../src/content/form-field-help-zh.js");
const { block, createImplementationBlock, createSection, makeState } = await import("../../src/core/state.js");

const BOXES = [
	{ key: "ref", selector: "#ref", producer: "index.html" },
	{ key: "change", selector: "#change", producer: "index.html" },
	{ key: "summary", selector: "#summary", producer: "index.html" },
	{ key: "sectionDesc", selector: "[data-description]", producer: "src/ui/editor/section-renderer.js" },
	{ key: "blockWork", selector: "[data-work]", producer: "src/ui/editor/block-view.js" },
	{ key: "blockIntro", selector: "[data-b-intro]", producer: "src/ui/editor/block-view.js" },
	{ key: "blockOutro", selector: "[data-b-outro]", producer: "src/ui/editor/block-view.js" },
	{ key: "blockContent", selector: "[data-cont-index]", producer: "src/ui/editor/block-view.js" },
	{ key: "envValue", selector: "#env textarea", producer: "src/ui/editor/form-renderer.js" },
];

const KEY_OF = BOXES.map(({ selector, key }) => [selector, key]);
const BUILT_BY = Object.fromEntries(BOXES.map(({ key, producer }) => [key, producer]));

const EXEMPT = {
	"src/ui/dialogs/add-block-dialog.js": "新增區塊的對話框不是互動式表單，它那列已經有主體的 ?",
	"src/ui/dialogs/block-help-dialog.js": "那個 textarea 只是複製說明的暫存框",
	"src/app/copy-sections.js": "那個 textarea 只是複製段落的暫存框",
};

const ROW = ".field-help-host, details.block-part, .section";
const MAKES_A_BOX = /<textarea|createElement\(\s*"textarea"|kind:\s*"textarea"/;
const doc = w.document;
const source = (file) => readFileSync(join(ROOT, file), "utf8");
const expected = (textarea) => KEY_OF.find(([selector]) => textarea.matches(selector))?.[1] || null;

function boxName(where_, textarea) {
	const key = expected(textarea);
	const row = textarea.closest(ROW);
	const label = row?.querySelector("label span, .section-title-btn")?.textContent?.trim() || textarea.id;
	return `the "${label}" box in ${where_} (${key || "unnamed field"}, built by ${BUILT_BY[key] || "?"})`;
}

function staticForm() {
	return new JSDOM(source("index.html")).window.document.querySelector("#panel-form");
}

function renderEnv(state) {
	createFormRenderer({
		getState: () => state,
		changed: () => {},
		renderAll: () => {},
		findSection: () => null,
	}).renderFields();
	return doc.getElementById("env");
}

function renderSections(state) {
	const noop = () => {};
	const blocks = createBlockRenderer({
		getState: () => state,
		findSection: (id) => state.sections.find((section) => section.id === id),
		changed: noop,
		renderAll: noop,
		addBlock: noop,
		getShowLevel: () => true,
	});
	createSectionRenderer({
		getState: () => state,
		changed: noop,
		renderAll: noop,
		renderToggles: noop,
		renderOutput: noop,
		blockRenderer: blocks,
		addBlock: noop,
	}).render();
	return doc.getElementById("sections");
}

function blockOfType(type) {
	return type === "implementation"
		? createImplementationBlock("api.c", "(docker)$ pwd", "c", "int x;")
		: block(type, "note", "content");
}

const state = makeState("porting");
state.environment = [
	{ id: "a", label: "System Model", value: "DVT2", enabled: true, custom: false },
	{ id: "b", label: "BIOS", value: "1.02", enabled: true, custom: true },
];
const BODIES = ["none", "command", "image", "mermaid", "diff", "log", "implementation"];
state.sections = BODIES.map((type) => createSection(`${type} 段`, true, [blockOfType(type)], `這段在做 ${type}`));

const roots = [
	["the static form", staticForm()],
	["the environment panel", renderEnv(state)],
	["the section and block cards", renderSections(state)],
];

const eachBox = (run) => {
	for (const [where_, root] of roots) {
		for (const textarea of root.querySelectorAll("textarea")) run(where_, textarea);
	}
};

test("every multi-line box in the form is named by this net", () => {
	const unnamed = [];
	eachBox((where_, textarea) => {
		if (!expected(textarea)) unnamed.push(`${where_}: ${textarea.outerHTML.slice(0, 60)}`);
	});
	assert.deepEqual(
		unnamed,
		[],
		"nobody recognises these multi-line boxes. Is one a field of the interactive form? Then add it to KEY_OF (with its "
		+ `selector) and BUILT_BY (which file builds it) and write its copy in src/content/form-field-help-zh.js and -en.js; if it is `
		+ `not, say why in EXEMPT.\n${unnamed.join("\n")}`,
	);
});

test("every multi-line box carries exactly one ? in its own row", () => {
	eachBox((where_, textarea) => {
		const key = expected(textarea);
		const row = textarea.closest(ROW);
		assert.ok(row, `${boxName(where_, textarea)} has no row to belong to`);
		const buttons = [...row.querySelectorAll(".field-help-btn")];
		assert.equal(buttons.length, 1, `${boxName(where_, textarea)} has ${buttons.length} ? in its row, and it should have one`);
		assert.equal(
			buttons[0].dataset.fieldHelp,
			key,
			`the ? next to ${boxName(where_, textarea)} explains "${buttons[0].dataset.fieldHelp}" `
			+ ` when it should carry data-field-help="${key}"`,
		);
		assert.equal(buttons[0].getAttribute("aria-haspopup"), "dialog", `${boxName(where_, textarea)}: its ? must say it opens content`);
	});
});

test("a content box's ? knows which body that box is using", () => {
	const cards = [...doc.querySelectorAll("#sections .section")];
	assert.equal(cards.length, BODIES.length, "every body should have one card in this net");
	cards.forEach((card, index) => {
		const type = BODIES[index];
		for (const button of card.querySelectorAll('[data-field-help="blockContent"], [data-field-help="blockIntro"]')) {
			assert.equal(button.dataset.helpBody, type, `${type}: its ? did not follow, so the copy would sample the wrong box`);
		}
	});
});

test("no ? was placed inside a <label>", () => {
	eachBox((where_, textarea) => {
		const button = textarea.closest(ROW)?.querySelector(".field-help-btn");
		if (!button) return;
		assert.equal(
			button.closest("label"),
			null,
			`${boxName(where_, textarea)}: a button inside a <label> becomes that label's control - clicking the field's name `
			+ "would open the help and the box would lose its accessible name. Move it outside the label, as a direct child of .field-help-host.",
		);
	});
});

test("the field a help names is the field that file still draws", () => {
	const named = { sectionDesc: "section.descLabel", blockContent: "block.content", ref: "form.ref", change: "form.change", summary: "form.summary" };
	for (const [key, labelKey] of Object.entries(named)) {
		assert.equal(formFieldHelpZh[key].labelKey, labelKey, `${key}: the copy points at another field key, and the interface did not follow`);
		const quoted = labelKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const stillDrawn = new RegExp(`["'\`]${quoted}["'\`]`);
		assert.ok(
			stillDrawn.test(source(BUILT_BY[key])),
			`${BUILT_BY[key]} no longer names "${labelKey}" anywhere, yet the copy still explains that field`,
		);
	}
});

test("the boxes this net knows are the boxes the copy is written for", () => {
	assert.deepEqual(
		BOXES.map(({ key }) => key).sort(),
		[...FIELD_HELP_KEYS].sort(),
		"an article in src/content with no row here is an unguarded box, and a row here with no article fails the copy tests",
	);
	for (const { key, selector, producer } of BOXES) {
		assert.ok(selector.trim(), `${key}: a row needs a selector to find its box`);
		assert.ok(producer.trim(), `${key}: a row needs the file that builds its box`);
	}
});

test("the fields the copy covers are the fields the DOM really grows", () => {
	const found = new Set();
	eachBox((where_, textarea) => {
		const button = textarea.closest(ROW)?.querySelector(".field-help-btn");
		if (button) found.add(button.dataset.fieldHelp);
	});
	assert.deepEqual(
		[...found].sort(),
		[...FIELD_HELP_KEYS].sort(),
		"copy written for no box (delete it), or a box with no copy (add the ? button and both language articles)",
	);
});

test("every file that grows a multi-line box is caught by this net", () => {
	const files = ["index.html", ...walk(join(ROOT, "src"))];
	const makers = files.filter((file) => MAKES_A_BOX.test(readFileSync(join(ROOT, file), "utf8")));
	const unknown = makers.filter((file) => !Object.values(BUILT_BY).includes(file) && !EXEMPT[file]);
	assert.deepEqual(
		unknown,
		[],
		`these files grow a multi-line box and this net does not know them: ${unknown.join(", ")}. `
		+ "Is one a field of the interactive form? Then add it to KEY_OF and BUILT_BY; if it is not, add it to EXEMPT with a reason.",
	);
	for (const producer of new Set(Object.values(BUILT_BY))) {
		assert.ok(makers.includes(producer), `${producer} is still listed as a box producer, yet it no longer grows one`);
	}
});

test("the selection menus still target every box, so the copy may vouch for them", () => {
	const menus = ["text-color-menu.js", "text-background-menu.js", "text-code-menu.js"];
	for (const file of menus) {
		const path = join(ROOT, "src", "ui", "formatting", file);
		const code = readFileSync(path, "utf8");
		assert.match(code, /TEXTAREA/, `${file} no longer treats a textarea as its target, yet every field's copy promises a selection opens its menu`);
		assert.match(code, /selectionStart/, `${file} no longer looks at the selection, so "select the text, then right-click" is no longer true`);
	}
});

test("loading these renderers threw inside no listener", () => {
	assert.deepEqual(errors, []);
});

function walk(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path) : [relative(ROOT, path)];
	});
}
