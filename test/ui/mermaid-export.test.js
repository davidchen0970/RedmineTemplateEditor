import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

test("mermaid-export: exporting with no target resolves cleanly", async () => {
	const { w } = makeDom();
	const { exportMermaidPng } = await import("../../src/ui/output/mermaid-export.js");
	const result = await exportMermaidPng(null, "diagram.png");
	assert.equal(result, undefined);
});
