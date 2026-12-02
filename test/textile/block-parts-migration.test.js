// What the composite block model promises: the three old "types" that were really parts come
// back as parts, every other block keeps today's defaults, and the four parts render where
// the user expects them. Byte-for-byte compatibility with the old output is the golden pin's
// job (golden-block-output.test.js, which renders these same stored shapes after
// migration); this file checks the model and the two places the output changed on purpose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSection, makeState, normalizeState } from "../../src/core/state.js";
import { textile } from "../../src/textile/generator.js";
import { textileToPreviewHtml } from "../../src/textile/preview.js";
import { GOLDEN_CASES } from "../_golden_blocks.js";

const storedBlocks = (name) => JSON.parse(JSON.stringify(GOLDEN_CASES[name].blocks));

function stateWith(blocks) {
	const state = makeState();
	state.title = "doc";
	state.status = "N/A";
	state.changeContent = "";
	state.environmentEnabled = false;
	state.sections = [createSection("段落", true, blocks, "")];
	return state;
}

function migrate(blocks) {
	const state = stateWith(blocks);
	normalizeState(state);
	return state.sections[0].blocks;
}

test("migration: text and plainText are the title line, not two bodies", () => {
	const [titled] = migrate(storedBlocks("text / titled"));
	assert.equal(titled.type, "none", "text is a body-less block");
	assert.equal(titled.showTitle, true, "and it keeps its title line");

	const [plain] = migrate(storedBlocks("plainText / drops its title at level 1"));
	assert.equal(plain.type, "none", "plainText is the same body");
	assert.equal(plain.showTitle, false, "differing only in the title line");
});

test("migration: collapse is a folded body, not a body of its own", () => {
	const [item] = migrate(storedBlocks("collapse / titled"));
	assert.equal(item.type, "none");
	assert.equal(item.fold, true, "the content still lands in a collapse box");
	assert.equal(item.showTitle, false, "the box heading is the heading");
});

test("migration: every block gains the four parts with today's defaults", () => {
	const blocks = storedBlocks("command / titled");
	blocks.push({ id: "bare", type: "log", title: "L", contents: ["x"], level: 1 });
	for (const item of migrate(blocks)) {
		assert.equal(item.showTitle, true, `${item.id}: title line on by default`);
		assert.equal(item.fold, false, `${item.id}: not folded by default`);
		assert.equal(item.intro, "", `${item.id}: no lead-in by default`);
		assert.equal(item.outro, "", `${item.id}: no closing by default`);
	}
});

// Deliberate change 1: a titled collapse box used to print its heading twice, as a "# detail"
// list item above the box and again as the box's own title. If this fails because the line is
// back, the duplicate heading has returned.
test("collapse: the heading appears once", () => {
	const out = textile(stateWith(migrate(storedBlocks("collapse / titled"))));
	assert.ok(out.includes(" {{collapse(detail)"), "the box is still there");
	assert.ok(!/^# detail$/m.test(out), "and no stray list item above it");
});

// Deliberate change 2: several contents used to become one numbered box each. They now share
// a single box, which is what "fold this block" means; the #n titles are gone.
test("collapse: several contents share one box", () => {
	const block = { id: "b", type: "none", title: "附錄", contents: ["A", "B"], level: 1, showTitle: false, fold: true, intro: "", outro: "" };
	const out = textile(stateWith([block]));
	assert.equal(out.match(/\{\{collapse\(/g).length, 1, "one box");
	assert.ok(!out.includes("#1") && !out.includes("#2"), "no numbered panes");
	assert.match(out, /\{\{collapse\(附錄\)\nA\nB\n\}\}/, "both segments inside it");
});

test("parts: intro and outro wrap the body, fold wraps only the body", () => {
	const state = stateWith([
		{
			id: "b",
			type: "command",
			title: "run",
			contents: ["ls"],
			level: 1,
			showTitle: true,
			fold: true,
			intro: "先確認服務在跑",
			outro: "回程超過 3 秒就要回頭看 UART",
		},
	]);
	const out = textile(state);
	// Parts sit on adjacent lines with no blank between them, the way a block's own lines
	// already pack together — a blank line would break out of the list item in Textile.
	assert.match(out, /# run\n先確認服務在跑\n \{\{collapse\(run\)/, "lead-in, then the box, title outside it");
	assert.match(out, /ls<\/code><\/pre>\n\}\}\n回程超過 3 秒就要回頭看 UART\n$/, "body inside, closing paragraph after the box");
});

test("parts: showTitle false hides the heading but keeps the body", () => {
	const out = textile(stateWith([
		{ id: "b", type: "log", title: "L", contents: ["line1"], level: 1, showTitle: false, fold: false, intro: "", outro: "" },
	]));
	assert.ok(!out.includes("# L"), "no heading line");
	assert.ok(out.includes('<pre><code class="log">'), "the body is still there");
});

test("parts: an empty lead-in or closing paragraph adds no line", () => {
	const state = stateWith([{ id: "b", type: "log", title: "L", contents: ["x"], level: 1, showTitle: true, fold: false, intro: "   ", outro: "" }]);
	const out = textile(state);
	assert.doesNotMatch(out, /\n[ \t]+\n/, "no whitespace-only line from the blank parts");
});

// Snapshot of a parser limitation, on purpose. preview.js closes a collapse box at the first
// bare "}}" it meets, so a mermaid box nested inside one ends early and leaks a "}}"
// paragraph. That is why the UI hides the fold switch for a mermaid body; if the parser is
// ever taught to nest, this test failing is the cue to offer it again.
test("parts: a mermaid box cannot live inside a collapse box", () => {
	const html = textileToPreviewHtml(" {{collapse(flow)\n {{mermaid\ngraph TD;\n  A-->B;\n}}\n}}");
	assert.match(html, /<details><summary>flow<\/summary>/, "the collapse box opens");
	assert.match(html, /class="mermaid"/, "the diagram is still found");
	assert.ok(html.includes("<p>}}</p>"), "the outer box is closed by the diagram's own }}");
});
