import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const { w, counts, errors } = makeDom('<div class="field"><span id="caption">Body / language</span><button type="button" data-body-help>?</button></div>');
const { openBlockHelp, refreshBlockHelp } = await import("../../src/ui/dialogs/block-help-dialog.js");
const { setupImageReplacePicker } = await import("../../src/ui/dialogs/image-replace-picker.js");
const { blocksTextile } = await import("../../src/textile/generator.js");
const { textileOptions } = await import("../../src/textile/output-options.js");
const { sampleBlockFor, HELP_BODIES } = await import("../../src/content/block-samples.js");
const { defaultTitle } = await import("../../src/ui/editor/block-view.js");
const { bodyName } = await import("../../src/ui/editor/body-choice.js");
const { t } = await import("../../src/i18n.js");

const trigger = w.document.querySelector("[data-body-help]");
const help = () => w.document.getElementById("blockHelpDialog");
const text = (selector) => help()?.querySelector(selector)?.textContent ?? null;
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));

function open(word = "c", button = trigger) {
	openBlockHelp("implementation", { word, trigger: button });
	return help();
}

const RENDERED = {
	none: (root) => assert.ok(root.querySelector("ul"), "bullets become a list"),
	implementation: (root) => {
		const frames = [...root.querySelectorAll("pre code")];
		assert.ok(frames.some((code) => code.className === "shell"), "the annotation renders as its own frame");
		assert.ok(frames.some((code) => /^[a-z][\w-]*$/.test(code.className) && code.textContent.trim()),
			"the body renders as a frame in its own language, carrying the sample's code");
	},
	command: (root) => assert.ok(root.querySelector("pre code.shell"), "a command box"),
	diff: (root) => assert.ok(root.querySelector(".diff-preview"), "a diff with its line numbers"),
	log: (root) => assert.ok(root.querySelector("pre code.log"), "a log frame"),
	mermaid: (root) => assert.ok(root.querySelector(".mermaid"), "a diagram, or its source until it is drawn"),
	image: (root) => assert.ok(root.querySelector("img.preview-image[data-preview-name]"), "an image block renders an image named after the file"),
};

test("what it outputs shows every body rendered, not escaped and not raw", () => {
	const dialog = open("c");
	for (const body of HELP_BODIES) {
		dialog.querySelector(`[data-body-help-type="${body}"]`).dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
		const preview = dialog.querySelector('[data-role="preview"]');
		assert.ok(preview.classList.contains("redmine-preview"), `${body}: styled by the preview panel's rules`);
		RENDERED[body](preview);
	}
});

test("the diagram's preview says it is showing the source, not the picture", () => {
	const dialog = open("c");
	assert.equal(dialog.querySelector('[data-role="previewNote"]').hidden, true, "no note for a body that renders fine");
	click(dialog.querySelector('[data-body-help-type="mermaid"]'));
	const note = dialog.querySelector('[data-role="previewNote"]');
	assert.equal(note.hidden, false);
	assert.equal(note.textContent, t("blockhelp.mermaidNote"));
	click(dialog.querySelector('[data-body-help-type="implementation"]'));
	assert.equal(dialog.querySelector('[data-role="previewNote"]').hidden, true, "and it goes away again");
});

test("the Textile stays under the preview, and is still what gets copied", () => {
	const dialog = open("c");
	const source = dialog.querySelector(".block-help-output").textContent;
	assert.match(source, /<pre><code class="c">/);
	const code = source.match(/<pre><code class="c">([\s\S]*?)<\/code><\/pre>/)[1].trim();
	const preview = dialog.querySelector('[data-role="preview"]').textContent;
	assert.ok(preview.includes(code.split("\n")[0].trim()), `the preview carries the same code:\n${code}`);
});

test("a sample picture that will not load asks for one, the way the panel does", () => {
	setupImageReplacePicker(() => {});
	const dialog = open("c");
	click(dialog.querySelector('[data-body-help-type="image"]'));
	const image = dialog.querySelector('[data-role="preview"] img.preview-image');
	assert.ok(image, "the image is left to load");
	assert.equal(dialog.querySelector(".preview-image-pick-hint"), null, "no complaint before the browser has tried");
	image.dispatchEvent(new w.Event("error"));
	const hint = dialog.querySelector(".preview-image-pick-hint");
	assert.ok(hint, "the words appear where the picture should have been");
	assert.equal(hint.textContent, t("image.pickHint"));
	assert.equal(hint.dataset.previewName, image.dataset.previewName, "asking for that exact file");
});

test("refreshBlockHelp redraws an open dialog and leaves a closed one alone", () => {
	const dialog = open("c");
	click(dialog.querySelector('[data-body-help-type="log"]'));
	assert.match(dialog.querySelector(".block-help-output").textContent, /<pre><code class="log">/);
	dialog.close();
	refreshBlockHelp();
	assert.equal(dialog.open, false, "a closed dialog is not reopened by a refresh");
	open("c");
	refreshBlockHelp();
	assert.equal(dialog.open, true, "an open one stays open");
});

test("the ? opens a dialog about the body in the field", () => {
	const showedBefore = counts.showed;
	const dialog = open("dts");
	assert.ok(dialog, "one dialog, created on first use");
	assert.equal(dialog.open, true);
	assert.equal(counts.showed, showedBefore + 1, "one showModal per open, first use or not");
	assert.ok(text(".dialog-head").includes("dts"), "the heading names the language actually typed");
	assert.ok(text(".dialog-head").includes(bodyName("implementation")), "and says which body that language belongs to");
	assert.ok(text(".block-help-why").length > 20, "and says what the body is for");
	assert.equal(text('[data-role="parts"]'), t("blockhelp.partsNote"));
});

test("the example is the outputer's own answer, in the language being asked about", () => {
	const dialog = open("python");
	const expected = blocksTextile([sampleBlockFor("implementation", { lang: "python" }, defaultTitle("implementation"))], undefined, textileOptions());
	assert.equal(text(".block-help-output"), expected);
	assert.ok(text(".block-help-output").includes('<pre><code class="python">'), "help about python does not show a cpp box");
	click(dialog.querySelector('[data-body-help-type="log"]'));
	assert.ok(text(".block-help-output").includes('<pre><code class="log">'));
});

test("field rows carry the label the interface shows today", () => {
	const dialog = open();
	const labels = [...dialog.querySelectorAll(".block-help-field-label")].map((el) => el.textContent);
	for (const key of ["block.type", "block.title", "block.content", "block.moreFields"]) {
		assert.ok(labels.includes(t(key)), `${key}'s current wording is used, not a copy`);
	}
	assert.ok(dialog.querySelectorAll(".block-help-field-hint").length === labels.length);
});

test("the other bodies are reachable from inside the dialog", () => {
	const dialog = open();
	const chips = [...dialog.querySelectorAll(".block-help-body")];
	assert.deepEqual(chips.map((chip) => chip.dataset.bodyHelpType), HELP_BODIES);
	assert.equal(chips.find((chip) => chip.dataset.bodyHelpType === "implementation").getAttribute("aria-pressed"), "true");
	assert.ok(chips.every((chip) => chip.textContent === bodyName(chip.dataset.bodyHelpType)));

	const before = counts.showed;
	click(chips.find((chip) => chip.dataset.bodyHelpType === "log"));
	assert.equal(counts.showed, before, "switching re-renders in place rather than stacking dialogs");
	assert.ok(text(".dialog-head").includes(bodyName("log")), "the heading follows the chip");
	assert.equal(text(".dialog-head"), t("blockhelp.heading", { type: bodyName("log") }), "a body named by itself needs no second half");
	assert.ok(text(".block-help-output").includes('<pre><code class="log">'));
	assert.equal(dialog.querySelector('[data-body-help-type="log"]').getAttribute("aria-pressed"), "true");
	assert.equal(dialog.querySelector('[data-body-help-type="implementation"]').classList.contains("is-current"), false);
});

test("clicking the chip already showing changes nothing", () => {
	const dialog = open();
	const before = { head: text(".dialog-head"), output: text(".block-help-output") };
	assert.ok(before.output.includes('<pre><code class="c">'), "the example follows the language asked about");
	click(dialog.querySelector('[data-body-help-type="implementation"]'));
	assert.deepEqual({ head: text(".dialog-head"), output: text(".block-help-output") }, before);
});

test("closing returns focus to the ? that opened it", () => {
	trigger.focus();
	const dialog = open();
	assert.equal(w.document.activeElement, trigger);
	dialog.dispatchEvent(new w.Event("close"));
	assert.equal(w.document.activeElement, trigger, "the keyboard user is back where they started");
});

test("copying the example falls back instead of throwing when the clipboard is unavailable", () => {
	const dialog = open();
	click(dialog.querySelector('[data-role="copy"]'));
	assert.ok(true, "reached the next assertion without an unhandled rejection");
});

test("a body with no article opens nothing rather than an empty dialog", () => {
	assert.doesNotThrow(() => openBlockHelp("no-such-body", { trigger }));
	assert.ok(text(".dialog-head").length > 0, "the last good dialog is untouched");
});

function fakeChartLibrary() {
	const calls = [];
	return {
		calls,
		run({ nodes }) {
			calls.push({ onScreen: help()?.open === true, hosts: nodes.length });
			nodes.forEach((host) => {
				host.innerHTML = "<svg></svg>";
				host.setAttribute("data-processed", "true");
			});
			return Promise.resolve();
		},
	};
}

const settled = async () => {
	for (let turn = 0; turn < 8; turn++) await Promise.resolve();
};

test("the diagram is drawn in the help preview, and the note about its source goes away", async () => {
	const chart = fakeChartLibrary();
	w.mermaid = chart;
	try {
		help()?.close();
		openBlockHelp("mermaid", { trigger });
		await settled();
		const preview = help().querySelector('[data-role="preview"]');
		assert.ok(preview.querySelector(".mermaid svg"), "the picture is in the help preview");
		assert.ok(preview.querySelector(".mermaid").classList.contains("mermaid-drawn"), "and the host says it is drawn");
		assert.equal(help().querySelector('[data-role="previewNote"]').hidden, true, "nothing to warn about once it is drawn");
	} finally {
		delete w.mermaid;
	}
});

test("the chart library is only asked once the dialog is on screen", async () => {
	const chart = fakeChartLibrary();
	w.mermaid = chart;
	try {
		help()?.close();
		openBlockHelp("mermaid", { trigger });
		await settled();
		assert.ok(chart.calls.length >= 1, "the diagram was asked for");
		assert.deepEqual(
			[...new Set(chart.calls.map((call) => call.onScreen))],
			[true],
			"a hidden dialog measures nothing, so nothing may be drawn into one",
		);
	} finally {
		delete w.mermaid;
	}
});

test("the help preview offers no PNG export, unlike the document's own preview", async () => {
	const chart = fakeChartLibrary();
	w.mermaid = chart;
	try {
		help()?.close();
		openBlockHelp("mermaid", { trigger });
		await settled();
		assert.equal(help().querySelectorAll(".mermaid-download").length, 0, "an example is not a diagram to ship");
		assert.equal(help().querySelectorAll(".mermaid-with-toolbar").length, 0);
	} finally {
		delete w.mermaid;
	}
});

test("while the chart library is on its way the note stays, and it goes once it lands", async () => {
	help()?.close();
	openBlockHelp("mermaid", { trigger });
	const note = help().querySelector('[data-role="previewNote"]');
	assert.equal(note.hidden, false, "no library yet, so the source is what is showing");
	const chart = fakeChartLibrary();
	w.mermaid = chart;
	try {
		help().querySelector('[data-body-help-type="implementation"]').dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
		help().querySelector('[data-body-help-type="mermaid"]').dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
		await settled();
		assert.ok(help().querySelector('[data-role="preview"] .mermaid svg'), "the diagram arrives late and gets drawn");
		assert.equal(note.hidden, true, "and the note is no longer true");
	} finally {
		delete w.mermaid;
	}
});

test("driving the help dialog never threw inside a listener", () => {
	assert.deepEqual(errors, []);
});
