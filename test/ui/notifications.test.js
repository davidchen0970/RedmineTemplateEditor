import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const SHELL = `
	<div id="toast"></div>
	<div id="patchProgress"><span class="progress-label"></span><span class="progress-bar"></span></div>
`;

test("toast writes the words, then lets them fade on its own", async (t) => {
	const { w } = makeDom(SHELL);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const { toast } = await import("../../src/ui/shell/notifications.js");

	toast("copied");
	const element = w.document.getElementById("toast");
	assert.equal(element.textContent, "copied");
	assert.ok(element.classList.contains("show"));

	t.mock.timers.tick(1799);
	assert.ok(element.classList.contains("show"), "it stays up for the whole 1800ms");
	t.mock.timers.tick(1);
	assert.ok(!element.classList.contains("show"), "and goes when its own time is up");
});

test("toast says nothing when the shell has no toast to write to", async (t) => {
	makeDom("");
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const { toast } = await import("../../src/ui/shell/notifications.js");
	assert.doesNotThrow(() => toast("no destination"));
});

test("showPatchProgress labels the bar and sets how far it has filled", async (t) => {
	const { w } = makeDom(SHELL);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const { showPatchProgress } = await import("../../src/ui/shell/notifications.js");

	showPatchProgress("reading 3 of 12", 25);
	const element = w.document.getElementById("patchProgress");
	assert.equal(element.querySelector(".progress-label").textContent, "reading 3 of 12");
	assert.equal(element.querySelector(".progress-bar").style.width, "25%");
	assert.ok(element.classList.contains("show"));

	showPatchProgress("no percentage given");
	assert.equal(element.querySelector(".progress-bar").style.width, "0%", "an unknown share is zero, not nothing");
});

test("showPatchProgress still shows the bar when the shell is half built", async (t) => {
	const { w } = makeDom(`<div id="patchProgress"></div>`);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const { showPatchProgress } = await import("../../src/ui/shell/notifications.js");

	assert.doesNotThrow(() => showPatchProgress("no parts", 10));
	assert.ok(w.document.getElementById("patchProgress").classList.contains("show"));
});

test("hidePatchProgress hides at once and retracts the bar after the transition", async (t) => {
	const { w } = makeDom(SHELL);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const { showPatchProgress, hidePatchProgress } = await import("../../src/ui/shell/notifications.js");

	showPatchProgress("done", 100);
	const bar = w.document.querySelector("#patchProgress .progress-bar");
	hidePatchProgress();
	assert.ok(!w.document.getElementById("patchProgress").classList.contains("show"), "it goes out of sight immediately");
	assert.equal(bar.style.width, "100%", "but the bar keeps its width while it fades");

	t.mock.timers.tick(250);
	assert.equal(bar.style.width, "0%", "so the next run starts from empty");
});

test("hidePatchProgress without a progress element is not an error", async (t) => {
	makeDom("");
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const { hidePatchProgress } = await import("../../src/ui/shell/notifications.js");
	assert.doesNotThrow(() => hidePatchProgress());
});
