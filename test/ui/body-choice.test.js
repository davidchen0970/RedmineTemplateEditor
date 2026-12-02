// The body/language picker's vocabulary. One free-text word has to name both "which body"
// and "which language" while the stored shape stays what it always was, so every stored block
// must survive a round trip through the picker — and the two places where the word is
// ambiguous (shell, diff, log on a code block) must resolve the way the user means it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChoice, choiceOf, parseChoice, CODE_LANGUAGES } from "../../src/ui/editor/body-choice.js";
import { LOCALES } from "../../src/i18n.js";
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
	// Patch imports produce exactly this: an Implementation Unit whose language is "diff".
	// Re-picking the word must not drop the file name and the working path.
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
	// shell / diff / log legitimately appear as a code block's language (every patch import
	// produces one), so re-typing them keeps the code body. "mermaid" never does — typing it on a
	// code card means "turn this into a diagram", which is also what the list offers.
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
	// A saved note is opened in whatever language the browser speaks; the picker must not
	// read 「圖片」 as a programming language just because the UI is in English.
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
