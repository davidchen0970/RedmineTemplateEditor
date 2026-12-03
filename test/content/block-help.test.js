import { test } from "node:test";
import assert from "node:assert/strict";
import { blockHelpZh } from "../../src/content/block-help-zh.js";
import { blockHelpEn } from "../../src/content/block-help-en.js";
import { HELP_BODIES, sampleBlockFor } from "../../src/content/block-samples.js";
import { blocksTextile } from "../../src/textile/generator.js";
import { defaultTitle } from "../../src/ui/editor/block-view.js";
import { LOCALES, getLocale } from "../../src/i18n.js";

const DICTIONARIES = { zh: blockHelpZh, en: blockHelpEn };

const OUTPUT_MARKERS = {
	none: "* Check the UART routing first",
	image: "!sol-uart-routing.png!",
	mermaid: '<pre><code class="mermaid">',
	command: '<pre><code class="shell">',
	diff: '<pre><code class="diff">',
	log: '<pre><code class="log">',
	implementation: "{{collapse(",
};

test("every body the help dialog can open is documented in both languages", () => {
	for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
		assert.deepEqual(
			Object.keys(dictionary).sort(),
			[...HELP_BODIES].sort(),
			`${locale}: the help covers exactly the bodies the picker offers`,
		);
		for (const type of HELP_BODIES) {
			const entry = dictionary[type];
			assert.ok(entry.why && entry.why.length > 20, `${locale}/${type}: says what it is for`);
			assert.ok(entry.fields.length > 0, `${locale}/${type}: has field hints`);
			assert.ok(entry.tips.length > 0, `${locale}/${type}: has at least one tip`);
			for (const field of entry.fields) {
				assert.ok(field.key && field.hint.trim(), `${locale}/${type}: a field row with both cells filled`);
			}
		}
	}
});

test("every field the help names is a real dictionary key in both languages", () => {
	for (const type of HELP_BODIES) {
		const keys = new Set([
			...blockHelpZh[type].fields.map((field) => field.key),
			...blockHelpEn[type].fields.map((field) => field.key),
		]);
		for (const key of keys) {
			for (const locale of ["zh", "en"]) {
				const value = LOCALES[locale][key];
				assert.ok(typeof value === "string" && value.trim(), `${type}: ${key} resolves in ${locale}`);
				assert.notEqual(value, key, `${type}: ${key} is not a typo rendering as itself in ${locale}`);
			}
		}
	}
});

test("each body's example is the outputer's own answer, and says what the body is for", () => {
	for (const type of HELP_BODIES) {
		const help = (getLocale() === "en" ? blockHelpEn : blockHelpZh)[type];
		const output = blocksTextile([sampleBlockFor(type, help.sample, defaultTitle(type))]);
		assert.ok(output.includes(OUTPUT_MARKERS[type]), `${type}: example should contain ${OUTPUT_MARKERS[type]}\n${output}`);
	}
});

test("the sample wears the heading the dialog prefills, and none where there is none", () => {
	const command = sampleBlockFor("command", {}, defaultTitle("command"));
	assert.equal(command.title, defaultTitle("command"), "the command body's default heading");
	const image = blocksTextile([sampleBlockFor("image", blockHelpZh.image.sample, defaultTitle("image"))]);
	assert.equal(image.trim(), "!sol-uart-routing.png!");
});

test("no article explains a control the editor no longer has", () => {
	const removed = [/可收闔區塊/, /Collapse this block/];
	for (const [name, help] of [["zh", blockHelpZh], ["en", blockHelpEn]]) {
		for (const [body, article] of Object.entries(help)) {
			if (!article || !article.fields) continue;
			const prose = [article.why, ...article.fields.map((f) => f.hint), ...(article.tips || [])].join("\n");
			for (const phrase of removed) {
				assert.ok(!phrase.test(prose), `${name}/${body} still explains ${phrase}`);
			}
		}
	}
	const help = (getLocale() === "en" ? blockHelpEn : blockHelpZh).log;
	const output = blocksTextile([sampleBlockFor("log", help.sample, defaultTitle("log"))]);
	assert.ok(!output.includes("{{collapse("), `the log example is not folded:\n${output}`);
});
