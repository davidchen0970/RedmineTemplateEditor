import { test } from "node:test";
import assert from "node:assert/strict";
import { formFieldHelpZh } from "../../src/content/form-field-help-zh.js";
import { formFieldHelpEn } from "../../src/content/form-field-help-en.js";
import { LOCALES } from "../../src/i18n.js";

const DICTIONARIES = { zh: formFieldHelpZh, en: formFieldHelpEn };
const SAMPLE_SHAPES = {
	textile: ["field", "input"],
	env: ["label", "input"],
	sections: ["title", "input"],
	block: ["part"],
};
const KEYS = Object.keys(formFieldHelpZh);

test("both languages explain exactly the same boxes", () => {
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		assert.deepEqual(Object.keys(dictionary).sort(), [...KEYS].sort(), `${locale}: 說明的欄位清單和另一邊不一樣`);
	}
});

test("every box is told what belongs in it and what to watch out for", () => {
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		for (const [key, entry] of Object.entries(dictionary)) {
			assert.ok(entry.why && entry.why.trim().length > 20, `${locale}/${key}: 沒有說明這個框要放什麼`);
			assert.ok(Array.isArray(entry.tips) && entry.tips.length > 0, `${locale}/${key}: 沒有一條小提醒`);
			entry.tips.forEach((tip, index) => assert.ok(tip.trim(), `${locale}/${key}: 第 ${index + 1} 條小提醒是空的`));
		}
	}
});

test("every box promises a sample the outputer can actually produce", () => {
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		for (const [key, entry] of Object.entries(dictionary)) {
			const required = SAMPLE_SHAPES[entry.sample?.source];
			assert.ok(required, `${locale}/${key}: 不知道 sample.source「${entry.sample?.source}」要怎麼渲染`);
			for (const part of required) {
				assert.ok(entry.sample[part] !== undefined, `${locale}/${key}: sample.${part} 不见了`);
			}
		}
	}
});

test("the two languages describe the same box, with the same sample", () => {
	for (const key of KEYS) {
		const zh = formFieldHelpZh[key];
		const en = formFieldHelpEn[key];
		assert.equal(zh.labelKey, en.labelKey, `${key}: 兩種語言講的不是同一個欄位`);
		assert.equal(zh.sample.source, en.sample.source, `${key}: 兩種語言的範例不是同一種輸出`);
		assert.equal(zh.sample.part, en.sample.part, `${key}: 兩種語言的範例不是同一個部位`);
		assert.equal(zh.sample.bodyHelp, en.sample.bodyHelp, `${key}: 只有一種語言提供主體說明`);
	}
});

test("every field a help names is a real dictionary key in both languages", () => {
	for (const key of KEYS) {
		for (const labelKey of new Set([formFieldHelpZh[key].labelKey, formFieldHelpEn[key].labelKey])) {
			for (const locale of Object.keys(LOCALES)) {
				const value = LOCALES[locale][labelKey];
				assert.ok(typeof value === "string" && value.trim(), `${key}: ${labelKey} 在 ${locale} 裡不存在`);
				assert.notEqual(value, labelKey, `${key}: ${labelKey} 在 ${locale} 裡原樣吐出鍵名，是打錯了吧`);
			}
		}
	}
});

test("no article explains a control the editor no longer has", () => {
	const removed = [/可收闔區塊/, /Collapse this block/];
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		for (const [key, entry] of Object.entries(dictionary)) {
			const prose = [entry.why, ...entry.tips].join("\n");
			for (const phrase of removed) {
				assert.ok(!phrase.test(prose), `${locale}/${key} 還在解釋 ${phrase}`);
			}
		}
	}
});
