// Migration guard for the composite block model.
//
// A block is now title line / intro / body / outro plus a fold switch, and the three old
// "types" that were really parts (text, plainText, collapse) are read back as parts by
// normalizeState. What a saved document turns into must not change, so every pinned golden
// case is rendered twice: once with the type as stored, once after migration.
//
// The two collapse cases are the one deliberate exception, spelled out below: a collapse box
// used to print its heading twice (a "# detail" list item plus the collapse title) and used
// to number a box per content segment. Both come out of the output on purpose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeState, createImplementationBlock, createSection, makeState } from "../../src/core/state.js";
import { textile } from "../../src/textile/generator.js";
import { textileToPreviewHtml } from "../../src/textile/preview.js";
import { GOLDEN, GOLDEN_CASES } from "../_golden_blocks.js";

// normalizeState clamps a level to the previous block's level + 1, so every case needs its
// own level-1 anchor or a level-2 case would be pulled down to 1 before it is rendered.
const anchor = () => Object.assign(createImplementationBlock("anchor.c", "(docker)$ pwd", "c", "int a;"), { level: 1 });

function stateFor(section) {
	const state = makeState();
	state.title = "doc";
	state.status = "N/A";
	state.changeContent = "";
	state.environmentEnabled = false;
	state.sections = [
		createSection(
			section.title,
			true,
			[anchor(), ...JSON.parse(JSON.stringify(section.blocks))],
			section.description,
		),
	];
	state.sections[0].unordered = section.unordered;
	return state;
}

test("migration: the six real body types survive normalizeState untouched", () => {
	const bodyCases = Object.entries(GOLDEN_CASES).filter(([name]) => !/^(text|plainText|collapse) /.test(name));
	assert.ok(bodyCases.length >= 9, "expected the body-type cases to still be here");
	for (const [name, section] of bodyCases) {
		const state = stateFor(section);
		const before = textile(state);
		normalizeState(state);
		assert.equal(textile(state), before, `${name}: migration changed the output`);
	}
});

test("migration: text and plainText become a body-less block, output identical", () => {
	for (const name of ["text / titled", "text / untitled level 2", "text / unordered"]) {
		const state = stateFor(GOLDEN_CASES[name]);
		const before = textile(state);
		normalizeState(state);
		const [migrated] = state.sections[0].blocks.slice(1);
		assert.equal(migrated.type, "none", `${name}: reads back as a body-less block`);
		assert.equal(migrated.showTitle, true, `${name}: keeps its title line`);
		assert.equal(textile(state), before, `${name}: output unchanged`);
	}

	const plain = ["plainText / drops its title at level 1", "plainText / level 2 marks the first line", "plainText / unordered level 2"];
	for (const name of plain) {
		const state = stateFor(GOLDEN_CASES[name]);
		const before = textile(state);
		normalizeState(state);
		const [migrated] = state.sections[0].blocks.slice(1);
		assert.equal(migrated.type, "none", `${name}: reads back as a body-less block`);
		assert.equal(migrated.showTitle, false, `${name}: keeps its title hidden`);
		assert.equal(textile(state), before, `${name}: output unchanged`);
	}
});

test("migration: collapse becomes fold, keeping its box", () => {
	const state = stateFor(GOLDEN_CASES["collapse / titled"]);
	normalizeState(state);
	const [migrated] = state.sections[0].blocks.slice(1);
	assert.equal(migrated.type, "none");
	assert.equal(migrated.fold, true, "the content still lands in a collapse box");
	assert.equal(migrated.showTitle, false);
});

// The two lines that stop being emitted, asserted rather than assumed: if this test ever
// fails because "# detail" came back, the duplicate heading has returned.
test("migration: the duplicated collapse heading is gone", () => {
	const titled = stateFor(GOLDEN_CASES["collapse / titled"]);
	normalizeState(titled);
	const titledOut = textile(titled);
	assert.ok(titledOut.includes(" {{collapse(detail)"), "collapse box kept");
	assert.ok(!/^# detail$/m.test(titledOut), "the stray list item is gone");

	const untitled = stateFor(GOLDEN_CASES["collapse / untitled"]);
	const untitledBefore = textile(untitled);
	normalizeState(untitled);
	assert.equal(textile(untitled), untitledBefore, "an untitled collapse box was already fine");
	assert.equal(
		textile(untitled).includes(GOLDEN["collapse / untitled"].split("\n").slice(3).join("\n")),
		true,
		"the box body is the same text as the pinned golden",
	);
});

test("migration: every block gains the four parts with today's defaults", () => {
	const state = stateFor(GOLDEN_CASES["command / titled"]);
	state.sections[0].blocks.push({ id: "no-parts", type: "log", title: "L", contents: ["x"], level: 1 });
	normalizeState(state);
	for (const item of state.sections[0].blocks) {
		assert.equal(item.showTitle, true, `${item.id}: title line on by default`);
		assert.equal(item.fold, false, `${item.id}: not folded by default`);
		assert.equal(item.intro, "", `${item.id}: no lead-in by default`);
		assert.equal(item.outro, "", `${item.id}: no closing by default`);
	}
});

test("parts: intro and outro wrap the body, fold wraps only the body", () => {
	const state = makeState();
	state.title = "doc";
	state.status = "N/A";
	state.changeContent = "";
	state.environmentEnabled = false;
	state.sections = [createSection("段落", true, [], "")];
	state.sections[0].blocks = [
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
	];
	const out = textile(state);
	// Parts sit on adjacent lines with no blank between them, the way a block's own lines
	// already pack together — a blank line would break out of the list item in Textile.
	assert.match(out, /# run\n先確認服務在跑\n \{\{collapse\(run\)/, "lead-in, then the box, title outside it");
	assert.match(out, /ls<\/code><\/pre>\n\}\}\n回程超過 3 秒就要回頭看 UART\n$/, "body inside, closing paragraph after the box");
});

test("parts: showTitle false hides the heading but keeps the body", () => {
	const state = makeState();
	state.title = "doc";
	state.status = "N/A";
	state.changeContent = "";
	state.environmentEnabled = false;
	state.sections = [
		createSection("段落", true, [
			{ id: "b", type: "log", title: "L", contents: ["line1"], level: 1, showTitle: false, fold: false, intro: "", outro: "" },
		], ""),
	];
	const out = textile(state);
	assert.ok(!out.includes("# L"), "no heading line");
	assert.ok(out.includes('<pre><code class="log">'), "the body is still there");
});

// Snapshot of a parser limitation, on purpose. preview.js closes a collapse box at the first
// bare "}}" it meets, so a mermaid box nested inside one ends early and leaks a "}}"
// paragraph. That is why the UI must not offer "fold" for a mermaid body; if the parser is
// ever taught to nest, this test failing is the cue to allow it.
test("parts: a mermaid box cannot live inside a collapse box", () => {
	const html = textileToPreviewHtml(" {{collapse(flow)\n {{mermaid\ngraph TD;\n  A-->B;\n}}\n}}");
	assert.match(html, /<details><summary>flow<\/summary>/, "the collapse box opens");
	assert.match(html, /class="mermaid"/, "the diagram is still found");
	assert.ok(html.includes("<p>}}</p>"), "the outer box is closed by the diagram's own }}");
});
