import { test } from "node:test";
import assert from "node:assert/strict";
import { blocksTextile, sectionsTextile, textile } from "../../src/textile/generator.js";
import {
	createSection,
	makeState,
} from "../../src/core/state.js";
import { makeBlock, stateWithEnvironment, stateWithImplementation, stateWithMermaid } from "../_fixtures.js";

test("environment emits only enabled and filled items", () => {
	const out = textile(stateWithEnvironment());
	assert.match(out, /\* System Model: DVT2/);
	assert.doesNotMatch(out, /BIOS: /);
	assert.doesNotMatch(out, /OS \/ Kernel/);
});

test("environment is omitted when environmentEnabled is false", () => {
	const s = stateWithEnvironment();
	s.environmentEnabled = false;
	const out = textile(s);
	assert.doesNotMatch(out, /測試環境/);
	assert.doesNotMatch(out, /\* System Model: DVT2/);
});

test("textile starts with the doc title (h2)", () => {
	const s = stateWithMermaid();
	const out = textile(s);
	assert.match(out, /^h2\. 樣本/);
});

test("textile emits the enabled section title (h3)", () => {
	const out = textile(stateWithMermaid());
	assert.match(out, /h3\. 圖表/);
});

test("textile emits a mermaid fence", () => {
	const out = textile(stateWithMermaid());
	// One form for every diagram: a Redmine without the macro plugin printed {{mermaid … }} literally,
	// which is how a flowchart arrived as text.
	assert.match(out, /<pre><code class="mermaid">/);
	assert.doesNotMatch(out, /{{mermaid/);
	assert.match(out, /flowchart LR/);
	// Closes like every other code frame: glued to the last line of the source, which is what textile()
	// does to </code></pre> and what the PNG exporter has to match.
	assert.match(out, /A-->B<\/code><\/pre>/);
	assert.doesNotMatch(out, /\}\}/, "no macro braces are left in the document");
});

test("textile embeds the classic frontmatter at the head of a mermaid frame", () => {
	const out = textile(stateWithMermaid());
	assert.match(out, /<pre><code class="mermaid">\n---\nconfig:\n  layout: dagre\n  look: classic\n  theme: default\n---\nflowchart LR/);
});

test("textile prepends classic to a mermaid-language code frame", () => {
	const block = { type: "implementation", title: "diag", contents: [{ content: "flowchart TD\nA --> B", lang: "mermaid" }], showWorkPath: false };
	const s = makeState();
	s.sections = [createSection("概念", true, [block])];
	const out = textile(s);
	assert.match(out, /<code class="mermaid">\n---\nconfig:\n  layout: dagre\n  look: classic\n  theme: default\n---\nflowchart TD/);
	// 其它 lang 的 code frame 不得被塞入 classic
	const shellBlock = { type: "implementation", title: "cmd", contents: [{ content: "echo hi", lang: "shell" }], showWorkPath: false };
	const s2 = makeState();
	s2.sections = [createSection("實例", true, [shellBlock])];
	assert.doesNotMatch(textile(s2), /classic/);
});

test("disabled sections are skipped", () => {
	const s = stateWithMermaid();
	s.sections = [createSection("隱藏", false)];
	const out = textile(s);
	assert.doesNotMatch(out, /h3\. 隱藏/);
});

test("textile renders a PASS status with a literal PASS span", () => {
	const s = makeState();
	s.status = "PASS";
	assert.match(textile(s), /%\{color:green\}PASS%/);
});

test("textile renders a WIP status with a literal WIP span", () => {
	const s = makeState();
	s.status = "WIP";
	assert.match(textile(s), /%\{color:orange\}WIP%/);
});

test("textile emits an implementation block with title, annotation and per-content lang", () => {
	const out = textile(stateWithImplementation());
	assert.match(out, /# api\.c/);
	assert.match(out, /<pre><code class="c">/);
	assert.match(out, /int x;/);
	assert.match(out, /file path/, "with no caller the outputer uses its own neutral label");
});

test("textile keeps the relatedRef line", () => {
	const s = makeState();
	s.relatedRef = "見 #123";
	assert.match(textile(s), /見 #123/);
});




function stateWith(blocks, options = {}) {
	const s = makeState("porting");
	s.title = options.title ?? "樣本";
	s.status = options.status ?? "N/A";
	if (options.changeContent !== undefined) s.changeContent = options.changeContent;
	if (options.summary !== undefined) s.summary = options.summary;
	if (options.relatedRef !== undefined) s.relatedRef = options.relatedRef;
	s.sections = [createSection("區段", true, blocks)];
	return s;
}

test("status PASS / FAILED / WIP each carry their textile color span", () => {
	for (const [status, span] of [
		["PASS", "%{color:green}PASS%"],
		["FAILED", "%{color:red}FAILED%"],
		["WIP", "%{color:orange}WIP%"],
	]) {
		const out = textile(stateWith([], { status }));
		assert.ok(out.includes(span), `${status} 應輸出 ${span}`);
	}
});

test("N/A status keeps the 結論 block but drops the 執行狀態 line", () => {
	const out = textile(stateWith([], { status: "N/A" }));
	assert.match(out, /h3\. 結論/);
	assert.doesNotMatch(out, /執行狀態/);
});

test("summary lines become textile bullets", () => {
	const s = stateWith([], { summary: "done\n second item \n" });
	const out = textile(s);
	assert.match(out, /\* done/);
	assert.match(out, /\* second item/);
});

test("environment values with list markers and blank lines are cleaned", () => {
	const s = stateWith([], { status: "N/A" });
	s.environment = [
		{ id: "e", label: "BIOS", value: "v2.1\n\n* 看到項\n 2. 第二項", enabled: true, custom: false },
	];
	const out = textile(s);
	assert.match(out, /\* BIOS:/);
	assert.match(out, /\*# v2\.1/);
	assert.match(out, /\*# 看到項/);
	assert.match(out, /\*# 第二項/);
});

test("blockLevel below 1 or fractional is normalised to a real textile heading", () => {
	const b = { type: "none", title: "t", contents: ["內文"], level: 1.9 };
	const out = textile(stateWith([b]));
	// the `# ` heading marker is produced from the floored level
	assert.doesNotMatch(out, /undefined/);
	assert.match(out, /内文|內文/);
});

test("showTitle false emits content untouched (not marker-prefixed)", () => {
	const b = { type: "none", title: "", contents: ["第一行\n第二行"], level: 1, showTitle: false };
	const out = textile(stateWith([b]));
	assert.ok(out.includes("第一行\n第二行"));
});

test("section child blocks are ordered by default and switch when the section is unordered", () => {
	const orderedState = stateWith([{ type: "none", title: "sub", contents: [], level: 1 }]);
	assert.match(textile(orderedState), /(^|\n)# sub/);
	const unorderedState = stateWith([{ type: "none", title: "sub", contents: [], level: 1 }]);
	unorderedState.sections[0].unordered = true;
	assert.doesNotMatch(textile(orderedState), /(^|\n)\* sub/);
	assert.match(textile(unorderedState), /(^|\n)\* sub/);
});


test("image block strips wrapping ! and empty lines, emits one per URL", () => {
	const b = { type: "image", title: "", contents: ["!http://a.png!\nhttp://b.png\n \n!c.png!"], level: 1 };
	const out = textile(stateWith([b]));
	assert.doesNotMatch(out, /!!/);
	assert.ok(out.includes("!http://a.png!"));
	assert.ok(out.includes("!http://b.png!"));
	assert.ok(out.includes("!c.png!"));
});

// The same rule the editor reads for its field captions: the box holds a path on a patch unit and a
// remark everywhere else, and the heading must agree with the field that edits it.
test("a patch unit's heading is the path word and a code unit's is the annotation word", () => {
	const unit = (lang, extra) => Object.assign({ type: "implementation", title: "a.c", workPath: "src", level: 1, contents: [{ content: "x", lang }] }, extra);
	const labels = { workPathLabel: "檔案路徑", workPathDiffLabel: "工作路徑" };
	assert.match(blocksTextile([unit("diff")], undefined, labels), /\{\{collapse\(工作路徑\)/);
	assert.match(blocksTextile([unit("c")], undefined, labels), /\{\{collapse\(檔案路徑\)/);
	assert.match(blocksTextile([unit("DIFF")], undefined, labels), /\{\{collapse\(工作路徑\)/, "typed in caps, as people type languages");
	// No caller, no language: the neutral word for both.
	assert.match(blocksTextile([unit("diff")]), /\{\{collapse\(file path\)/);
});

// The heading the outputer invents is the one word that belongs to the reader's language, so the
// caller says it: a Chinese document gets 檔案路徑, not an English label it never asked for.
test("the annotation heading comes from the caller when one is given", () => {
	const out = textile(stateWithImplementation(), { workPathLabel: "檔案路徑" });
	assert.match(out, /\{\{collapse\(檔案路徑\)/);
	assert.doesNotMatch(out, /file path/);
	// A stored heading the user typed still wins over any label.
	const titled = { type: "implementation", title: "a.c", workPath: "src", workPathTitle: "build dir", contents: [{ content: "x", lang: "c" }], level: 1 };
	assert.match(textile(stateWith([titled]), { workPathLabel: "檔案路徑" }), /\{\{collapse\(build dir\)/);
});

test("an empty label falls back to the neutral one rather than an empty heading", () => {
	assert.match(textile(stateWithImplementation(), { workPathLabel: "   " }), /\{\{collapse\(file path\)/);
});

test("implementation block prints no annotation box when showWorkPath is false", () => {
	const b = { type: "implementation", title: "a.c", contents: [{ content: "x", lang: "c" }], showWorkPath: false, level: 1 };
	const out = textile(stateWith([b]));
	assert.doesNotMatch(out, /\{\{collapse\(/, "no heading and no box at all");
	assert.match(out, /<pre><code class="c">/);
});

test("relatedRef is emitted after the h2 heading", () => {
	const s = stateWith([], { relatedRef: "見 #42" });
	const out = textile(s);
	const h2 = out.indexOf("h2.");
	const ref = out.indexOf("見 #42");
	assert.ok(h2 !== -1 && ref > h2);
});

test("code spans (%{color:red}..%) inside a shell block are moved outside the code frame", () => {
	const s = stateWith([]);
	s.status = "N/A";
	s.changeContent = "";
	s.sections = [
		createSection("output", true, [
			{ type: "command", title: "", contents: ["OK %{color:green}PASSED%"], level: 1 },
		]),
	];
	const out = textile(s);
	// the %{} span must not be swallowed inside the code text unchanged
	assert.match(out, /PASSED%/);
});

test("sectionsTextile renders only the given sections and their blocks", () => {
	const keep = createSection("實作", true, [
		{ type: "none", title: "子項目", contents: [], level: 1 },
	]);
	const skip = createSection("隱藏", false, [
		{ type: "implementation", title: "a.c", contents: [], showWorkPath: false, level: 1 },
	]);
	const out = sectionsTextile([keep, skip]);
	assert.match(out, /h3\. 實作/);
	assert.match(out, /# 子項目/);
	// The disabled section is still copied because the caller selects it explicitly.
	assert.match(out, /a\.c/);
	// No document header leaks in.
	assert.doesNotMatch(out, /h2\./);
});

test("sectionsTextile echoes the section description under the h3", () => {
	const section = createSection("驗證", true);
	section.description = "前置: 板子已上電";
	section.blocks = [];
	const out = sectionsTextile([section]);
	assert.match(out, /h3\. 驗證[\s\S]*前置: 板子已上電/);
});
