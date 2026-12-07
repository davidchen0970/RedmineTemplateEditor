import { test } from "node:test";
import assert from "node:assert/strict";
import {
	applyChoice,
	choiceOf,
	parseChoice,
	bodyChoices,
	bodyKeepsMarkupLiteral,
	choiceSignature,
	annotationWords,
	CHOICE_GROUPS,
	CODE_LANGUAGES,
} from "../../src/ui/editor/body-choice.js";
import { blocksTextile } from "../../src/textile/generator.js";
import { textileOptions } from "../../src/textile/output-options.js";
import { LOCALES, getLocale } from "../../src/i18n.js";
import { block, createImplementationBlock } from "../../src/core/state.js";

const storedShapes = [
	["none", () => block("none", "T", "prose")],
	["image", () => block("image", "", "a.png")],
	["mermaid", () => block("mermaid", "flow", "graph TD;")],
	["command", () => block("command", "run", "ls")],
	["diff", () => block("diff", "", "+x")],
	["log", () => block("log", "L", "line")],
	["implementation c", () => createImplementationBlock("api.c", "(docker)$ pwd", "c", "int x;")],
	["implementation diff (a patch import)", () => createImplementationBlock("sol.c", "src", "diff", "diff --git")],
	["implementation several langs", () => {
		const unit = createImplementationBlock("api.c", "(docker)$ pwd", "c", "int x;");
		unit.contents.push({ content: "#include \"api.h\"", lang: "h" });
		return unit;
	}],
];

test("every stored block survives a round trip through the picker", () => {
	for (const [name, make] of storedShapes) {
		const original = make();
		const before = { type: original.type, lang: original.contents?.[0]?.lang };
		const touched = make();
		assert.equal(applyChoice(touched, choiceOf(original)), true, `${name}: the word is accepted`);
		assert.equal(touched.type, before.type, `${name}: same body`);
		const lang = typeof touched.contents[0] === "object" ? touched.contents[0].lang : undefined;
		assert.equal(lang, before.lang, `${name}: same first language`);
	}
});

test("the word picks the body when the block is not already code", () => {
	const expectations = {
		shell: "command",
		diff: "diff",
		log: "log",
		c: "implementation",
		python: "implementation",
		json: "implementation",
	};
	for (const [word, type] of Object.entries(expectations)) {
		const prose = block("none", "T", "");
		applyChoice(prose, word);
		assert.equal(prose.type, type, `${word} from a prose block`);
	}
});

test("an unknown word is a language, not a mistake", () => {
	const deviceTree = block("none", "", "");
	applyChoice(deviceTree, "dts");
	assert.equal(deviceTree.type, "implementation");
	assert.equal(deviceTree.contents[0].lang, "dts");
});

test("a code block keeps being code when its language happens to name another body", () => {
	const unit = createImplementationBlock("sol.c", "src/sol", "diff", "+x");
	applyChoice(unit, "diff");
	assert.equal(unit.type, "implementation");
	assert.equal(unit.contents[0].lang, "diff");
	assert.equal(unit.workPath, "src/sol");

	const shellUnit = createImplementationBlock("boot.sh", "/app", "shell", "./boot.sh");
	applyChoice(shellUnit, "shell");
	assert.equal(shellUnit.type, "implementation", "shell on code stays a code block");
});

test("a diagram is not a language, so its word is never sticky on a code card", () => {
	const unit = createImplementationBlock("flow.mmd", "/app", "mermaid", "graph TD;");
	unit.fold = true;
	applyChoice(unit, "mermaid");
	assert.equal(unit.type, "mermaid");
	assert.equal(unit.fold, false, "and a diagram cannot be wrapped in a collapse box of its own");
	const first = unit.contents[0];
	assert.equal(typeof first === "object" ? first.content : first, "graph TD;", "the source text comes with it");

	const sticky = createImplementationBlock("sol.c", "src", "diff", "+x");
	applyChoice(sticky, "diff");
	assert.equal(sticky.type, "implementation", "diff, by contrast, stays a language");
});

test("only the first segment follows the picker", () => {
	const unit = createImplementationBlock("api.c", "/app", "c", "int x;");
	unit.contents.push({ content: "#include", lang: "h" });
	applyChoice(unit, "python");
	assert.equal(unit.contents[0].lang, "python", "the picker is the first segment's language");
	assert.equal(unit.contents[1].lang, "h", "later segments keep theirs");
});

test("folding is dropped when the body becomes a diagram", () => {
	const log = block("log", "L", "x");
	log.fold = true;
	applyChoice(log, LOCALES.en["blocktype.mermaid"]);
	assert.equal(log.type, "mermaid");
	assert.equal(log.fold, false, "a diagram cannot live inside a collapse box");

	const typed = block("log", "L", "x");
	typed.fold = true;
	applyChoice(typed, "mermaid");
	assert.equal(typed.type, "mermaid", "the word works too, not only the label");
});

test("the non-language bodies are readable in every bundled locale", () => {
	for (const dictionary of Object.values(LOCALES)) {
		const code = createImplementationBlock("api.c", "/app", "c", "int x;");
		applyChoice(code, dictionary["blocktype.image"]);
		assert.equal(code.type, "image", `image label in ${dictionary["brand.title"]}`);

		const command = block("command", "run", "ls");
		applyChoice(command, dictionary["blocktype.none"]);
		assert.equal(command.type, "none", "prose label resolves");

		const byWord = block("none", "", "");
		applyChoice(byWord, dictionary["blocktype.mermaid"]);
		assert.equal(byWord.type, "mermaid", "diagram label resolves");
	}
});

test("empty text changes nothing", () => {
	const original = block("command", "run", "ls");
	assert.equal(applyChoice(original, "   "), false);
	assert.equal(original.type, "command");
	assert.equal(parseChoice(""), null);
});

test("the picker is case and space insensitive", () => {
	const prose = block("none", "", "");
	applyChoice(prose, "  Shell ");
	assert.equal(prose.type, "command");
	const code = block("none", "", "");
	applyChoice(code, "  DTS ");
	assert.equal(code.contents[0].lang, "dts", "the language is stored lower-cased");
	assert.ok(CODE_LANGUAGES.includes("yaml"));
});

test("the picker lists the bodies first and the languages after them", () => {
	const rows = bodyChoices();
	assert.deepEqual([...new Set(rows.map((row) => row.group))], ["body", "lang"], "two groups, in this order");
	assert.equal(rows.filter((row) => row.group === "body").length, 3, "the bodies that are not languages");
	assert.equal(rows.filter((row) => row.group === "lang").length, CODE_LANGUAGES.length);
	for (const row of rows) assert.ok(String(row.value).trim(), "every row has a word to insert");
});

test("only the rows whose word does not say what they print carry a note", () => {
	const hints = new Map(bodyChoices().map((row) => [row.value, row.hint]));
	for (const row of bodyChoices().filter((item) => item.group === "body")) {
		assert.ok(row.hint, `${row.value} is a body, so it has to say what it outputs`);
	}
	for (const language of ["c", "python", "json", "yaml"]) {
		assert.equal(hints.get(language), "", `${language} is already self-explanatory`);
	}
	for (const language of ["shell", "diff", "log"]) {
		assert.ok(hints.get(language), `${language} is also a body of its own, so it needs the line`);
	}
});

test("the picker's words come from the dictionary on screen", () => {
	const words = Object.values(LOCALES[getLocale()]);
	for (const row of bodyChoices().filter((item) => item.group === "body")) {
		assert.ok(words.includes(row.value), `${row.value} is translated, not hardcoded`);
	}
	for (const row of bodyChoices()) {
		assert.ok(row.hint === "" || words.includes(row.hint), `${row.value}'s note is a translated word`);
	}
});

test("both group headings have words in both dictionaries", () => {
	assert.deepEqual(Object.keys(CHOICE_GROUPS).sort(), ["body", "lang"]);
	for (const [group, key] of Object.entries(CHOICE_GROUPS)) {
		for (const [name, dictionary] of Object.entries(LOCALES)) {
			assert.ok(String(dictionary[key] ?? "").trim(), `the ${group} group needs a name in ${name}`);
		}
	}
});

test("annotationWords asks for path words when the body is a diff", () => {
	const diff = annotationWords({ type: "implementation", contents: [{ content: "+x", lang: "diff" }] });
	assert.deepEqual(diff, {
		titleKey: "block.workPathTitleDiff",
		bodyKey: "block.workPathDiff",
		showKey: "block.showWorkPathDiff",
		headingKey: "block.workPathDiff",
	});

	const code = annotationWords({ type: "implementation", contents: [{ content: "int x;", lang: "c" }] });
	assert.deepEqual(code, {
		titleKey: "block.workPathTitle",
		bodyKey: "block.workPath",
		showKey: "block.showWorkPath",
		headingKey: "block.workPathLabel",
	});

	for (const key of [...Object.values(diff), ...Object.values(code)]) {
		for (const [name, dictionary] of Object.entries(LOCALES)) {
			assert.ok(String(dictionary[key] ?? "").trim(), `${key} is missing from ${name}`);
		}
	}
});

test("choiceSignature sees a language change but not a typing change", () => {
	const dts = { type: "implementation", contents: [{ content: "struct s {};", lang: "dts" }] };
	assert.equal(choiceSignature(dts), "implementation/dts");
	assert.equal(
		choiceSignature({ type: "implementation", contents: [{ content: "other words", lang: "dts" }] }),
		choiceSignature(dts),
		"the words are not the choice",
	);
	assert.notEqual(choiceSignature({ type: "implementation", contents: [{ content: "struct s {};", lang: "c" }] }), choiceSignature(dts));
	assert.equal(choiceSignature({ type: "none", contents: ["prose"] }), "none/", "a plain line carries no language");
	assert.equal(choiceSignature({ type: "image" }), "image/", "a block with no lines still has a signature");
	assert.equal(
		choiceSignature({ type: "implementation", contents: [{ content: "x" }] }),
		"implementation/",
		"a line typed before any language was picked",
	);
});

const LITERAL_EXPECTATIONS = [
	["none", false],
	["command", true],
	["diff", true],
	["log", true],
	["mermaid", true],
	["image", true],
	["implementation", true],
	["", false],
	["no-such-body", false],
];

test("only the bodies Redmine reads as markup answer that markup renders", () => {
	for (const [type, expected] of LITERAL_EXPECTATIONS) {
		assert.equal(bodyKeepsMarkupLiteral(type), expected, `${type || "(empty)"}: wrong verdict on what the frame does to markup`);
	}
});

const SENTINEL = "SENTINEL-HERE";

function outputFor(type) {
	const unit = type === "implementation"
		? createImplementationBlock("api.c", "(docker)$ pwd", "c", SENTINEL)
		: block(type, "note", SENTINEL);
	return blocksTextile([unit], undefined, textileOptions());
}

function staysLiteralIn(output) {
	const frames = [...output.matchAll(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g)].map((frame) => frame[1]);
	return frames.some((frame) => frame.includes(SENTINEL)) || new RegExp(`![^!\\n]*${SENTINEL}`).test(output);
}

test("that verdict is the outputer's, not a table kept honest by hand", () => {
	for (const [type, expected] of LITERAL_EXPECTATIONS.filter(([, value]) => value)) {
		const output = outputFor(type);
		assert.ok(output.includes(SENTINEL), `${type}: the sample text never reached the output`);
		assert.equal(staysLiteralIn(output), true, `${type}: the copy says the frame keeps markup literal, the output says otherwise`);
	}
	for (const type of LITERAL_EXPECTATIONS.filter(([, value]) => !value).map(([name]) => name).filter(Boolean)) {
		assert.equal(staysLiteralIn(outputFor(type)), false, `${type}: it prints as a paragraph, so Textile does reach it`);
	}
});
