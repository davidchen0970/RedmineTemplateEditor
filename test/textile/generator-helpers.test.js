import { test } from "node:test";
import assert from "node:assert/strict";
import {
	itemContent,
	itemLang,
	ensureBlockContents,
	isDiffUnit,
	blocksTextile,
	DEFAULT_WORK_PATH_LABEL,
} from "../../src/textile/generator.js";
import { DEFAULT_CODE_LANG } from "../../src/core/state.js";

const code = (lang, content) => ({ type: "implementation", title: "api.c", contents: [{ content, lang }] });

test("itemContent reads the text out of both stored shapes", () => {
	assert.equal(itemContent("a line"), "a line");
	assert.equal(itemContent({ content: "code", lang: "c" }), "code");
	assert.equal(itemContent({ lang: "c" }), "", "an object with no content is empty text");
	assert.equal(itemContent(null), "");
	assert.equal(itemContent(undefined), "");
	assert.equal(itemContent(42), "42", "a number is still printable text");
});

test("itemLang keeps a trimmed language and falls back when there is none", () => {
	assert.equal(itemLang({ content: "x", lang: "  cpp  " }), "cpp");
	assert.equal(itemLang({ content: "x", lang: "   " }), DEFAULT_CODE_LANG, "whitespace is not a language");
	assert.equal(itemLang({ content: "x" }), DEFAULT_CODE_LANG);
	assert.equal(itemLang("plain"), DEFAULT_CODE_LANG, "a plain line carries no language");
	assert.equal(itemLang(null), DEFAULT_CODE_LANG);
	assert.equal(itemLang(null, "sh"), "sh", "the caller's fallback wins");
	assert.equal(itemLang({ lang: "" }, "sh"), "sh");
});

test("ensureBlockContents gives every block at least one line", () => {
	const missing = { type: "none" };
	assert.deepEqual(ensureBlockContents(missing), [""], "a block with no contents array still prints");
	const empty = { type: "none", contents: [] };
	assert.deepEqual(ensureBlockContents(empty), [""]);
	const block = { type: "none", contents: ["one"] };
	assert.equal(ensureBlockContents(block), block.contents, "it returns the array it stored");
});

test("ensureBlockContents types each line for the body that owns it", () => {
	const impl = { type: "implementation", contents: ["plain", { content: "code", lang: " dts " }, { content: "", lang: "" }] };
	ensureBlockContents(impl);
	assert.deepEqual(impl.contents, [
		{ content: "plain", lang: DEFAULT_CODE_LANG },
		{ content: "code", lang: "dts" },
		{ content: "", lang: DEFAULT_CODE_LANG },
	]);

	const text = { type: "none", contents: ["keep me", { content: "unwrapped", lang: "c" }] };
	ensureBlockContents(text);
	assert.deepEqual(text.contents, ["keep me", "unwrapped"], "a text body has no language to carry");
});

test("ensureBlockContents is stable when run twice", () => {
	const block = { type: "implementation", contents: ["x"] };
	const once = JSON.parse(JSON.stringify(ensureBlockContents(block)));
	ensureBlockContents(block);
	assert.deepEqual(block.contents, once);
});

test("isDiffUnit reads the first line's language, not the typed case", () => {
	assert.equal(isDiffUnit({ type: "implementation", contents: [{ content: "x", lang: "diff" }] }), true);
	assert.equal(isDiffUnit({ contents: [{ content: "x", lang: "DIFF" }] }), true);
	assert.equal(isDiffUnit({ contents: [{ content: "x", lang: "  diff  " }] }), true);
	assert.equal(isDiffUnit({ contents: [{ content: "x", lang: "c" }] }), false);
	assert.equal(isDiffUnit({ contents: ["diff --git a b"] }), false, "the text is not the language");
	assert.equal(isDiffUnit({}), false, "a block with no lines is not a diff");
	assert.equal(isDiffUnit({ contents: [] }), false);
	assert.equal(isDiffUnit(undefined), false);
});

test("an unlabeled path annotation says the default rather than nothing", () => {
	const block = {
		type: "implementation",
		title: "api.c",
		contents: [{ content: "+x", lang: "diff" }],
		workPath: "src/a.c",
		showWorkPath: true,
	};
	const bare = blocksTextile([block]);
	assert.ok(bare.includes(`{{collapse(${DEFAULT_WORK_PATH_LABEL})`), bare);
	const blank = blocksTextile([block], undefined, { workPathDiffLabel: "   " });
	assert.ok(blank.includes(`{{collapse(${DEFAULT_WORK_PATH_LABEL})`), "a blank word falls back too");
	const named = blocksTextile([block], undefined, { workPathDiffLabel: "工作路徑" });
	assert.ok(named.includes("{{collapse(工作路徑)"), named);
	assert.ok(!named.includes(DEFAULT_WORK_PATH_LABEL), "the caller's word replaces the default");
});

test("a language the picker does not know still reaches the output as a code class", () => {
	const out = blocksTextile([code("dts", "struct foo {};")]);
	assert.ok(out.includes('<pre><code class="dts">'), out);
	assert.ok(out.includes("struct foo {};"), out);
});

test("the block level decides the marker, and a bad level cannot escape 1", () => {
	const titled = (level) => blocksTextile([{ type: "none", title: "Head", contents: ["body"], level, showTitle: true }]);
	assert.ok(titled(3).startsWith("### Head"), titled(3));
	assert.ok(titled(1).startsWith("# Head"));
	assert.ok(titled(0).startsWith("# Head"), "a level below 1 is clamped up");
	assert.ok(titled(1.9).startsWith("# Head"), "a fractional level is floored");
	assert.ok(titled("2").startsWith("## Head"), "the level arrives as a string from the form");
	assert.ok(titled(NaN).startsWith("# Head"));
	const unordered = blocksTextile([{ type: "none", title: "Head", contents: ["b"], level: 3 }], true);
	assert.ok(unordered.startsWith("*** Head"), unordered);
});

test("a fold wraps the body under a collapse named by the title", () => {
	const block = { type: "none", title: "Notes", contents: ["one line"], fold: true };
	const out = blocksTextile([block]);
	assert.ok(out.includes(" {{collapse(Notes)"), out);
	assert.ok(out.trimEnd().endsWith("}}"), out);

	const untitled = blocksTextile([{ type: "none", title: "  ", contents: ["x"], fold: true }]);
	assert.ok(untitled.includes("{{collapse(detail)"), untitled);

	const emptyBody = blocksTextile([{ type: "none", title: "Notes", contents: ["   "], fold: true }]);
	assert.ok(!emptyBody.includes("{{collapse"), "nothing to fold, so no collapse to leave behind");
});

test("a colour span inside code is lifted out instead of printed literally", () => {
	const out = blocksTextile([code("c", "%{color:red}warning% after")]);
	assert.ok(out.includes("</code>%{color:red}warning%"), out);
	assert.ok(!out.includes("<pre><code class=\"c\">%{color"), "the code frame must not open on the span");
});
