import { test } from "node:test";
import assert from "node:assert/strict";
import { replaceMermaidBlocks, screenshotPngName, SHORTCUTS } from "../../src/app/keyboard-shortcuts.js";

test("shortcut: catalog pairs every shortcut with a non-empty action", () => {
	assert.ok(Array.isArray(SHORTCUTS) && SHORTCUTS.length > 0);
	for (const shortcut of SHORTCUTS) {
		assert.ok(typeof shortcut.code === "string" && shortcut.code.length > 0);
		assert.ok(typeof shortcut.keys === "string" && shortcut.keys.length > 0);
		assert.ok(typeof shortcut.actionKey === "string" && shortcut.actionKey.length > 0);
	}
});

test("shortcut: catalog codes are unique", () => {
	const codes = SHORTCUTS.map((shortcut) => shortcut.code);
	assert.equal(new Set(codes).size, codes.length);
});

test("shortcut: leaves non-mermaid lines untouched", () => {
	const text = "# t\n## s\n- a\n";
	assert.equal(replaceMermaidBlocks(text, []), text);
});

test("shortcut: swaps a mermaid block for its png in order", () => {
	const text = [
		"h3. Flow",
		" {{mermaid",
		"---",
		"flowchart LR",
		"A-->B",
		"}}",
		"end.",
	].join("\n");
	const out = replaceMermaidBlocks(text, ["Screenshot_1.png"]);
	assert.deepEqual(out.split("\n"), ["h3. Flow", "!Screenshot_1.png!", "end."]);
});

// The form the outputer writes now, in the shape textile() actually returns: applyPreCodeWorkarounds
// glues </code></pre> onto the diagram's last line, so matching only a tag on its own line would never
// close a block -- and every later name would land on the wrong diagram. A neighbouring C frame ends
// with the same tag and has to pass through untouched.
test("shortcut: swaps a mermaid code frame for its png, and leaves other frames alone", () => {
	const text = [
		"h3. Flow",
		' <pre><code class="mermaid">',
		"---",
		"flowchart LR",
		"A-->B</code></pre>",
		"between.",
		' <pre><code class="c">',
		"int x;</code></pre>",
	].join("\n");
	const out = replaceMermaidBlocks(text, ["Screenshot_1.png"]);
	assert.deepEqual(out.split("\n"), [
		"h3. Flow",
		"!Screenshot_1.png!",
		"between.",
		' <pre><code class="c">',
		"int x;</code></pre>",
	]);
});

// Two frames, in order, with the document's own lines in between.
test("shortcut: maps mermaid frames to names in order", () => {
	const text = [
		' <pre><code class="mermaid">',
		"flowchart LR",
		"a",
		"</code></pre>",
		"text in between",
		' <pre><code class="mermaid">',
		"flowchart LR",
		"b",
		"</code></pre>",
	].join("\n");
	const out = replaceMermaidBlocks(text, ["Screenshot_1.png", "Screenshot_2.png"]);
	assert.deepEqual(out.split("\n"), ["!Screenshot_1.png!", "text in between", "!Screenshot_2.png!"]);
});

// A note whose pasted text still holds the old macro must swap too: the screenshot was already taken,
// and skipping the block would hand every later name to the wrong diagram.
test("shortcut: still swaps a pasted {{mermaid macro block", () => {
	const text = [" {{mermaid", "flowchart LR", "a", "}}"].join("\n");
	assert.equal(replaceMermaidBlocks(text, ["Screenshot_1.png"]), "!Screenshot_1.png!");
});

test("shortcut: maps multiple mermaid blocks to names in order", () => {
	const text = [
		" {{mermaid",
		"---",
		"flowchart LR",
		"a",
		"}}",
		"text in between",
		" {{mermaid",
		"---",
		"flowchart LR",
		"b",
		"}}",
	].join("\n");
	const out = replaceMermaidBlocks(text, ["one.png", "two.png"]);
	assert.deepEqual(out.split("\n"), ["!one.png!", "text in between", "!two.png!"]);
});

test("shortcut: closes an unterminated trailing mermaid block", () => {
	const out = replaceMermaidBlocks(" {{mermaid\nA-->B", ["x.png"]);
	assert.equal(out, "!x.png!");
});

test("shortcut: screenshotPngName emits a local Screenshot_<timestamp>.png name", () => {
	const name = screenshotPngName(0, [], () => new Date(2026, 0, 2, 3, 4, 5));
	assert.equal(name, "Screenshot_20260102_030405.png");
});

test("shortcut: screenshotPngName disambiguates an already-taken name", () => {
	const clock = () => new Date(2026, 0, 2, 3, 4, 5);
	const base = screenshotPngName(0, [], clock);
	assert.equal(screenshotPngName(1, [base], clock), "Screenshot_20260102_030405_2.png");
});
