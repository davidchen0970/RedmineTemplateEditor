// Golden output pin: every block type, across the shapes the editor can actually produce,
// must keep turning into exactly these bytes. A note pasted into Redmine last week has to
// come out the same this week. The case data lives in ../_golden_blocks.js and is shared
// with the migration test, which compares stored-type against migrated-type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sectionsTextile, textile } from "../../src/textile/generator.js";
import { block, makeState } from "../../src/core/state.js";
import { GOLDEN, GOLDEN_CASES, migrated, section } from "../_golden_blocks.js";

test("golden: a stored section renders exactly the pinned Textile", () => {
	assert.deepEqual(Object.keys(GOLDEN_CASES), Object.keys(GOLDEN), "every case has a golden and vice versa");
	for (const [name, item] of Object.entries(GOLDEN_CASES)) {
		assert.equal(sectionsTextile([migrated(item)]), GOLDEN[name] + "\n", `${name} changed its output`);
	}
});

// The document header around the blocks, too: a block-model change must not move it.
test("golden: the document header stays put", () => {
	const state = makeState();
	state.title = "SOL porting";
	state.status = "PASS";
	state.summary = "one\n two";
	state.changeContent = "X";
	state.relatedRef = "ref: #123";
	state.environmentEnabled = false;
	state.sections = [section([block("command", "run", "ls")])];
	assert.equal(
		textile(state),
		String.raw`h2. SOL porting

ref: #123

h3. 結論

執行狀態: %{color:green}PASS%
* one
* two

h3. 修改目標

修改內容: X

h3. 段落

desc

# run
 <pre><code class="shell">
ls</code></pre>
`,
	);
});
