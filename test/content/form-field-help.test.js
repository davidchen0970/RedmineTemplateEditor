import { test } from "node:test";
import assert from "node:assert/strict";
import { formFieldHelpZh } from "../../src/content/form-field-help-zh.js";
import { formFieldHelpEn } from "../../src/content/form-field-help-en.js";
import { BACKGROUND_PROP, COLOR_PROP, buildStyleSpan } from "../../src/ui/formatting/inline-styles.js";
import { applyCodeWrap } from "../../src/ui/formatting/code-markers.js";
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
		assert.deepEqual(Object.keys(dictionary).sort(), [...KEYS].sort(), `${locale}: its list of explained boxes differs from the other language`);
	}
});

test("every box is told what belongs in it and what to watch out for", () => {
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		for (const [key, entry] of Object.entries(dictionary)) {
			assert.ok(entry.why && entry.why.trim().length > 20, `${locale}/${key}: nothing tells the reader what belongs in this box`);
			assert.ok(Array.isArray(entry.tips) && entry.tips.length > 0, `${locale}/${key}: not a single tip`);
			entry.tips.forEach((tip, index) => assert.ok(tip.trim(), `${locale}/${key}: tip ${index + 1} is empty`));
		}
	}
});

test("every box promises a sample the outputer can actually produce", () => {
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		for (const [key, entry] of Object.entries(dictionary)) {
			const required = SAMPLE_SHAPES[entry.sample?.source];
			assert.ok(required, `${locale}/${key}: no idea how to render sample.source "${entry.sample?.source}"`);
			for (const part of required) {
				assert.ok(entry.sample[part] !== undefined, `${locale}/${key}: sample.${part} is gone`);
			}
		}
	}
});

test("the two languages describe the same box, with the same sample", () => {
	for (const key of KEYS) {
		const zh = formFieldHelpZh[key];
		const en = formFieldHelpEn[key];
		assert.equal(zh.labelKey, en.labelKey, `${key}: the two languages describe a different field`);
		assert.equal(zh.sample.source, en.sample.source, `${key}: the two languages sample a different kind of output`);
		assert.equal(zh.sample.part, en.sample.part, `${key}: the two languages sample a different part of the block`);
		assert.equal(zh.sample.bodyHelp, en.sample.bodyHelp, `${key}: only one language offers the body article`);
	}
});

test("every field a help names is a real dictionary key in both languages", () => {
	for (const key of KEYS) {
		for (const labelKey of new Set([formFieldHelpZh[key].labelKey, formFieldHelpEn[key].labelKey])) {
			for (const locale of Object.keys(LOCALES)) {
				const value = LOCALES[locale][labelKey];
				assert.ok(typeof value === "string" && value.trim(), `${key}: ${labelKey} does not exist in ${locale}`);
				assert.notEqual(value, labelKey, `${key}: ${labelKey} prints the key itself in ${locale} - a typo, surely`);
			}
		}
	}
});

test("the selection note quotes the markup the menu really builds", () => {
	const colour = buildStyleSpan(`${COLOR_PROP}:red`, "…");
	const background = buildStyleSpan(`${BACKGROUND_PROP}:yellow`, "…");
	const wrapped = applyCodeWrap("see the note", 8, 12).value;
	assert.equal(wrapped, "see the @note@", "the inline-code item wraps in @…@");
	for (const locale of Object.keys(LOCALES)) {
		const note = LOCALES[locale]["formhelp.selectionNote"];
		assert.ok(note.includes(colour), `${locale}: the note no longer shows the colour markup the menu inserts (${colour})`);
		assert.ok(note.includes(background), `${locale}: the note no longer shows the background markup (${background})`);
		assert.ok(note.includes("@…@"), `${locale}: the note no longer shows the inline-code marker`);
		assert.match(note, /Textile/, `${locale}: the note must say the inserted text is Textile, not styling`);
	}
});

test("the selection menu is explained once, not in every article too", () => {
	const repeated = [/右鍵/, /right-click/i];
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		for (const [key, entry] of Object.entries(dictionary)) {
			const prose = [entry.why, ...entry.tips].join("\n");
			for (const phrase of repeated) {
				assert.ok(!phrase.test(prose), `${locale}/${key} repeats the right-click story; the shared note covers every box`);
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
				assert.ok(!phrase.test(prose), `${locale}/${key} still explains ${phrase}`);
			}
		}
	}
});
