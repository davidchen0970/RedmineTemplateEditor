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

const KEY_OF = [
	["#ref", "ref"],
	["#change", "change"],
	["#summary", "summary"],
	["[data-description]", "sectionDesc"],
	["[data-work]", "blockWork"],
	["[data-b-intro]", "blockIntro"],
	["[data-b-outro]", "blockOutro"],
	["[data-cont-index]", "blockContent"],
	["#env textarea", "envValue"],
];

const BUILT_BY = {
	ref: "index.html",
	change: "index.html",
	summary: "index.html",
	sectionDesc: "src/ui/editor/section-renderer.js",
	blockWork: "src/ui/editor/block-view.js",
	blockIntro: "src/ui/editor/block-view.js",
	blockOutro: "src/ui/editor/block-view.js",
	blockContent: "src/ui/editor/block-view.js",
	envValue: "src/ui/editor/form-renderer.js",
};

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
	return `${where_}的「${label}」框（${key || "不明欄位"}，由 ${BUILT_BY[key] || "?"} 建立）`;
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
	["靜態表單", staticForm()],
	["測試環境", renderEnv(state)],
	["段落與區塊卡片", renderSections(state)],
];

const eachBox = (run) => {
	for (const [where_, root] of roots) {
		for (const textarea of root.querySelectorAll("textarea")) run(where_, textarea);
	}
};

test("表單裡每一個多行框都被點名了", () => {
	const unnamed = [];
	eachBox((where_, textarea) => {
		if (!expected(textarea)) unnamed.push(`${where_}: ${textarea.outerHTML.slice(0, 60)}`);
	});
	assert.deepEqual(
		unnamed,
		[],
		"這些多行框沒人認識它。是互動式表單裡的欄位嗎？是的話加進 KEY_OF（附選擇器）、BUILT_BY（哪個檔案建的），"
		+ `並在 src/content/form-field-help-zh.js 與 -en.js 補上那個 key；不是的話在 EXEMPT 寫清楚理由。\n${unnamed.join("\n")}`,
	);
});

test("每一個多行框都在同一列剛好一個 ? 說明", () => {
	eachBox((where_, textarea) => {
		const key = expected(textarea);
		const row = textarea.closest(ROW);
		assert.ok(row, `${boxName(where_, textarea)} 找不到隸屬的那一列`);
		const buttons = [...row.querySelectorAll(".field-help-btn")];
		assert.equal(buttons.length, 1, `${boxName(where_, textarea)} 這一列有 ${buttons.length} 個 ?，應該剛剛好一個`);
		assert.equal(
			buttons[0].dataset.fieldHelp,
			key,
			`${boxName(where_, textarea)} 旁邊那個 ? 說的是「${buttons[0].dataset.fieldHelp}」。`
			+ ` 應該是 data-field-help="${key}"`,
		);
		assert.equal(buttons[0].getAttribute("aria-haspopup"), "dialog", `${boxName(where_, textarea)} 的 ? 要說明會開啟內容`);
	});
});

test("內容框的 ? 認得自己是哪一種主體", () => {
	const cards = [...doc.querySelectorAll("#sections .section")];
	assert.equal(cards.length, BODIES.length, "每個主體都該有一張卡片在這一網裡");
	cards.forEach((card, index) => {
		const type = BODIES[index];
		for (const button of card.querySelectorAll('[data-field-help="blockContent"], [data-field-help="blockIntro"]')) {
			assert.equal(button.dataset.helpBody, type, `${type} 主體的 ? 沒跟上，說明會示範錯一種框`);
		}
	});
});

test("沒有 ? 被放進 <label> 裡", () => {
	eachBox((where_, textarea) => {
		const button = textarea.closest(ROW)?.querySelector(".field-help-btn");
		if (!button) return;
		assert.equal(
			button.closest("label"),
			null,
			`${boxName(where_, textarea)}: <label> 裡的 button 會變成這個 label 的標控件 — 點欄位名稱會誤開說明，`
			+ "文字框也會失去它的無障礙名稱。把它移到 label 外面、當 .field-help-host 的直接子元素。",
		);
	});
});

test("說明講的欄位名稱，就是那個檔案現在畫的欄位名稱", () => {
	const named = { sectionDesc: "section.descLabel", blockContent: "block.content", ref: "form.ref", change: "form.change", summary: "form.summary" };
	for (const [key, labelKey] of Object.entries(named)) {
		assert.equal(formFieldHelpZh[key].labelKey, labelKey, `${key}: 說明指的欄位鍵變了，介面卻沒跟著改`);
		assert.ok(
			source(BUILT_BY[key]).includes(`"${labelKey}"`) || source(BUILT_BY[key]).includes(`data-i18n="${labelKey}"`),
			`${BUILT_BY[key]} 已經不再用 t("${labelKey}") 畫這個欄位了，說明卻還在講它`,
		);
	}
});

test("說明覆蓋的欄位，就是 DOM 裡真的長出來的欄位", () => {
	const found = new Set();
	eachBox((where_, textarea) => {
		const button = textarea.closest(ROW)?.querySelector(".field-help-btn");
		if (button) found.add(button.dataset.fieldHelp);
	});
	assert.deepEqual(
		[...found].sort(),
		[...FIELD_HELP_KEYS].sort(),
		"寫了說明卻沒有對應的框（刪掉文案），或有框卻沒說明（補 ? 按鈕與兩份文案）",
	);
});

test("會產出多行框的檔案都被這張網抓住了", () => {
	const files = ["index.html", ...walk(join(ROOT, "src"))];
	const makers = files.filter((file) => MAKES_A_BOX.test(readFileSync(join(ROOT, file), "utf8")));
	const unknown = makers.filter((file) => !Object.values(BUILT_BY).includes(file) && !EXEMPT[file]);
	assert.deepEqual(
		unknown,
		[],
		`這些檔案會產出多行框，但這張網不認識它：${unknown.join(", ")}。`
		+ "是互動式表單裡的欄位嗎？是的話加進 KEY_OF 與 BUILT_BY，不是的話加進 EXEMPT 並寫好理由。",
	);
	for (const producer of new Set(Object.values(BUILT_BY))) {
		assert.ok(makers.includes(producer), `${producer} 還被列為多行框的來源，但它現在已经不產多行框了`);
	}
});

test("右鍵選單還是掛在每一種框上，說明才敢保證它", () => {
	const menus = ["text-color-menu.js", "text-background-menu.js", "text-code-menu.js"];
	for (const file of menus) {
		const path = join(ROOT, "src", "ui", "formatting", file);
		const code = readFileSync(path, "utf8");
		assert.match(code, /TEXTAREA/, `${file} 不再把 textarea 當成目標，但每個欄位的說明都保證選字按右鍵會開選單`);
		assert.match(code, /selectionStart/, `${file} 不再看選取範圍，說明的「選好文字再按右鍵」就不對了`);
	}
});

test("載入這些渲染器沒有在監聽器裡丟出錯誤", () => {
	assert.deepEqual(errors, []);
});

function walk(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path) : [relative(ROOT, path)];
	});
}
