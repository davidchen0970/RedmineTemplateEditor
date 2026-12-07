import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

const host = (id, key, label) =>
	`<span class="field-help-host"><label class="field"><span id="l-${id}">${label}</span>`
	+ `<textarea id="${id}"></textarea></label>`
	+ `<button type="button" class="field-help-btn" data-field-help="${key}" aria-haspopup="dialog" aria-expanded="false">?</button></span>`;

const MARKUP = `
	<div id="panel-form">
		${host("ref", "ref", "Reference")}
		${host("summary", "summary", "Summary")}
		${host("else", "no-such-field", "Else")}
	</div>
	<details class="block-part"><summary class="field-collapse">Lead-in<button type="button" class="field-help-btn" data-field-help="blockIntro" data-help-body="command">?</button></summary><textarea data-b-intro></textarea></details>
	<span class="field-help-host"><label class="field"><span>Content</span><textarea data-cont-index="0"></textarea></label><button type="button" class="field-help-btn" data-field-help="blockContent" data-help-body="log" data-help-word="log">?</button></span>
	<div id="late"></div>
	<div id="toast" class="toast"></div>`;

const { w, errors } = makeDom(MARKUP);
const {
	installFieldHelp, fieldHelpButton, fieldSampleTextile, syncFieldHelp, closeFieldHelp, FIELD_HELP_KEYS,
} = await import("../../src/ui/editor/field-help.js");
const { formFieldHelpZh } = await import("../../src/content/form-field-help-zh.js");
const { formFieldHelpEn } = await import("../../src/content/form-field-help-en.js");
const { getLocale, setLocale, t } = await import("../../src/i18n.js");

const doc = w.document;
const articles = [];
installFieldHelp({ openBodyHelp: (type, trigger, word) => articles.push({ type, word, trigger }) });

const pop = () => doc.querySelector(".field-help-pop");
const btn = (key) => doc.querySelector(`[data-field-help="${key}"]`);
const open = () => Boolean(pop()) && !pop().hidden;
const click = (node) => {
	const event = new w.MouseEvent("click", { bubbles: true, cancelable: true });
	node.dispatchEvent(event);
	return event;
};
const press = (key) => {
	const event = new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
	doc.dispatchEvent(event);
	return event;
};
const entry = (key) => (getLocale() === "en" ? formFieldHelpEn : formFieldHelpZh)[key];
const heading = (key) => t("formhelp.heading", { field: t(entry(key).labelKey) });

test("every field with copy is a key the popover knows", () => {
	assert.deepEqual(FIELD_HELP_KEYS, Object.keys(formFieldHelpZh));
	assert.deepEqual(Object.keys(formFieldHelpEn), FIELD_HELP_KEYS, "en explains exactly the fields zh does");
});

test("the ? says what it opens and is not a submit button", () => {
	const button = btn("ref");
	assert.equal(button.type, "button");
	assert.equal(button.getAttribute("aria-haspopup"), "dialog");
	assert.equal(button.getAttribute("aria-expanded"), "false");
	assert.equal(button.getAttribute("aria-label"), t("formhelp.open", { field: t(entry("ref").labelKey) }));
});

test("the ? stands outside the label, so the box keeps its own label", () => {
	assert.equal(btn("ref").closest("label"), null, "a button inside a <label> becomes that label's control");
	assert.equal(doc.querySelector("#panel-form label.field textarea#ref").closest("span.field-help-host")?.contains(btn("ref")), true);
});

test("clicking the ? opens one popover carrying that field's copy", () => {
	closeFieldHelp();
	click(btn("ref"));
	assert.equal(doc.querySelectorAll(".field-help-pop").length, 1);
	assert.ok(open(), "the popover is shown");
	assert.equal(pop().querySelector(".field-help-head").textContent, heading("ref"));
	assert.equal(pop().querySelector(".field-help-why").textContent, entry("ref").why);
	assert.deepEqual(
		[...pop().querySelectorAll(".field-help-tips li")].map((li) => li.textContent),
		entry("ref").tips,
	);
	assert.ok(pop().querySelector(".field-help-output").textContent.trim(), "the sample is not empty");
	assert.equal(btn("ref").getAttribute("aria-expanded"), "true");
	closeFieldHelp();
});

test("opening a second ? moves the same popover instead of stacking another", () => {
	closeFieldHelp();
	click(btn("ref"));
	click(btn("summary"));
	assert.equal(doc.querySelectorAll(".field-help-pop").length, 1, "still one node");
	assert.ok(open());
	assert.equal(pop().querySelector(".field-help-head").textContent, heading("summary"));
	assert.equal(btn("ref").getAttribute("aria-expanded"), "false", "the first ? is no longer the open one");
	assert.equal(btn("summary").getAttribute("aria-expanded"), "true");
	closeFieldHelp();
});

test("clicking the field's own label does not open the help", () => {
	closeFieldHelp();
	click(doc.getElementById("l-ref"));
	assert.ok(!open(), "the label belongs to the box: clicking it must only focus the box");
});

test("clicking elsewhere closes it, reading the sample does not", () => {
	closeFieldHelp();
	click(btn("ref"));
	click(doc.getElementById("l-summary"));
	assert.ok(!open(), "a click outside closed the popover");
	click(btn("ref"));
	click(pop().querySelector(".field-help-output"));
	assert.ok(open(), "reading the sample must not close the popover");
	closeFieldHelp();
});

test("clicking the ? that is already open closes it", () => {
	closeFieldHelp();
	const button = btn("ref");
	click(button);
	assert.ok(open());
	click(button);
	assert.ok(!open(), "the same ? is both the opener and the closer");
	assert.equal(doc.querySelectorAll(".field-help-pop").length, 1, "and it is still the one node");
});

test("the ? keeps its click to itself, so nothing under it also fires", () => {
	closeFieldHelp();
	let seen = 0;
	const watcher = () => { seen += 1; };
	doc.addEventListener("click", watcher);
	click(btn("blockIntro"));
	doc.removeEventListener("click", watcher);
	assert.equal(seen, 0, "a click that keeps bubbling also reaches the <summary> and folds that part shut");
	assert.ok(open());
	closeFieldHelp();
});

test("Escape closes the popover and returns focus to the ?", () => {
	closeFieldHelp();
	const button = btn("ref");
	button.focus();
	click(button);
	assert.ok(open());
	press("Escape");
	assert.ok(!open(), "Escape closed it");
	assert.equal(doc.activeElement, button, "focus went back to the ? that opened it");
});

test("a re-render that threw the ? away closes the popover", () => {
	closeFieldHelp();
	const late = doc.getElementById("late");
	late.innerHTML = host("gone", "sectionDesc", "Description");
	const button = late.querySelector("[data-field-help]");
	click(button);
	assert.ok(open());
	late.innerHTML = "";
	syncFieldHelp();
	assert.ok(!open(), "no copy is left floating where a removed field used to be");
});

test("a re-render that kept the ? keeps the popover glued and fresh", () => {
	closeFieldHelp();
	click(btn("ref"));
	const before = pop().querySelector(".field-help-head").textContent;
	syncFieldHelp();
	assert.ok(open(), "the static field survived the render, so the popover stays");
	assert.equal(pop().querySelector(".field-help-head").textContent, before);
	assert.equal(pop().querySelectorAll(".field-help-head").length, 1, "settling re-draws the copy, it does not append it");
	closeFieldHelp();
});

test("the sample shown is the outputer's own answer, as plain text", () => {
	closeFieldHelp();
	click(btn("summary"));
	const pre = pop().querySelector(".field-help-output");
	assert.equal(pre.textContent, fieldSampleTextile(entry("summary").sample, ""));
	assert.equal(pre.querySelector("code"), null, "the sample's own <pre><code> stays text, not markup");
	assert.match(pre.textContent, /^\* \S/m);
	closeFieldHelp();
});

test("each field's sample really prints what its article promises", () => {
	const linesOf = (out) => out.split("\n").filter((line) => line.trim());
	for (const dictionary of [formFieldHelpZh, formFieldHelpEn]) {
		const language = dictionary === formFieldHelpEn ? "en" : "zh";
		const ref = fieldSampleTextile(dictionary.ref.sample);
		assert.match(linesOf(ref)[0], /^h2\. /, `${language}: the reference still sits under the note title`);
		assert.equal(linesOf(ref)[1], dictionary.ref.sample.input.split("\n")[0], `${language}: it is the very next line`);
		assert.match(ref, /h3\. 結論/, `${language}: the conclusion follows it, not the other way round`);

		const change = fieldSampleTextile(dictionary.change.sample);
		assert.match(change, /^修改內容:/m, `${language}: the box grows into its own section`);
		assert.match(change, /^# \S/m, `${language}: several lines become # items`);

		const summary = fieldSampleTextile(dictionary.summary.sample);
		assert.match(summary, /^\* \S/m, `${language}: one bullet per line`);
		assert.ok(!/修改目標|測試環境/.test(summary), `${language}: a sample shows its own box, not its neighbours`);

		assert.match(
			fieldSampleTextile(dictionary.envValue.sample),
			/^\* [^\n]+:\n\*# /m,
			`${language}: several values nest under one item name`,
		);
		assert.match(
			fieldSampleTextile(dictionary.sectionDesc.sample),
			/^h3\. [^\n]+\n\n\S/m,
			`${language}: the description follows the section heading`,
		);
		assert.match(
			fieldSampleTextile(dictionary.blockWork.sample, "command"),
			/\{\{collapse\([^\n]+\)\n<pre><code class="shell">/,
			`${language}: the annotation gets its own folded box whatever body the block uses`,
		);
		assert.match(
			fieldSampleTextile(dictionary.blockContent.sample, "command"),
			/<pre><code class="shell">/,
			`${language}: the content box is the body's own frame`,
		);

		const intro = fieldSampleTextile(dictionary.blockIntro.sample, "command");
		assert.ok(
			intro.indexOf(dictionary.blockIntro.sample.input) < intro.indexOf("<pre><code"),
			`${language}: the lead-in comes before the box`,
		);
		const outro = fieldSampleTextile(dictionary.blockOutro.sample, "command");
		assert.ok(
			outro.indexOf(dictionary.blockOutro.sample.input) > outro.indexOf("</code></pre>"),
			`${language}: the closing note comes after the box`,
		);
	}
});

test("a content box's sample follows the body that box is using", () => {
	const content = formFieldHelpEn.blockContent;
	assert.match(fieldSampleTextile(content.sample, "image"), /!sol-uart-routing\.png!/, "an image box samples an image");
	assert.match(fieldSampleTextile(content.sample, "mermaid"), /<code class="mermaid">/, "a diagram box samples a diagram");
});

test("the popover changes language with the interface while it is open", () => {
	closeFieldHelp();
	click(btn("ref"));
	const previous = getLocale();
	const next = previous === "en" ? "zh" : "en";
	try {
		setLocale(next);
		assert.equal(
			pop().querySelector(".field-help-why").textContent,
			(next === "en" ? formFieldHelpEn : formFieldHelpZh).ref.why,
			"open help is redrawn, not left in the language the reader just left",
		);
	} finally {
		closeFieldHelp();
		setLocale(previous);
	}
});

test("an unknown field key opens nothing instead of an empty popover", () => {
	closeFieldHelp();
	click(btn("no-such-field"));
	assert.ok(!open(), "a ? without copy stays silent");
});

test("the content box's ? hands its body over to the existing article", () => {
	closeFieldHelp();
	click(btn("blockContent"));
	const article = pop().querySelector('[data-role="article"]');
	assert.ok(article, "the content help offers the body article");
	click(article);
	assert.equal(articles.length, 1, "the existing block-help dialog is reused, not reimplemented");
	assert.deepEqual({ type: articles[0].type, word: articles[0].word }, { type: "log", word: "log" });
	assert.ok(!open(), "the popover steps aside for the dialog");
});

test("a lead-in ? names the body its sample is drawn from, and offers no article", () => {
	closeFieldHelp();
	click(btn("blockIntro"));
	assert.match(pop().querySelector(".field-help-output").textContent, /systemctl/, "the sample is drawn as a command box");
	assert.equal(pop().querySelector('[data-role="article"]'), null, "only the content box needs the article");
	closeFieldHelp();
});

test("a ? built by a later render is wired by the same listener", () => {
	closeFieldHelp();
	const late = doc.getElementById("late");
	late.innerHTML = `<span class="field-help-host"><label class="field"><span>Description</span><textarea data-description></textarea></label>${fieldHelpButton("sectionDesc")}</span>`;
	click(late.querySelector("[data-field-help]"));
	assert.ok(open(), "the delegated listener covers fields that did not exist when it was installed");
	assert.equal(pop().querySelector(".field-help-head").textContent, heading("sectionDesc"));
	late.innerHTML = "";
});

test("the quick look leaves the shared menu story to the expanded view", () => {
	const late = doc.getElementById("late");
	for (const [index, key] of FIELD_HELP_KEYS.entries()) {
		closeFieldHelp();
		const built = btn(key);
		if (built) {
			click(built);
		} else {
			late.innerHTML = host(`late-${index}`, key, "Late field");
			click(late.querySelector("[data-field-help]"));
		}
		assert.ok(open(), `${key}: its ? opens nothing, so this would pass for the wrong reason`);
		assert.equal(
			pop().querySelectorAll(".field-help-selection").length,
			0,
			`${key}: one note for every box belongs in the larger read, not in the 420px quick look of each one`,
		);
	}
	late.innerHTML = "";
	closeFieldHelp();
});

test("the quick look opens with what belongs in that box", () => {
	closeFieldHelp();
	click(btn("summary"));
	const parts = [...pop().children];
	const why = parts.indexOf(pop().querySelector(".field-help-why"));
	const tips = parts.indexOf(pop().querySelector(".field-help-tips"));
	const sample = parts.indexOf(pop().querySelector(".field-help-output"));
	assert.ok(why >= 0 && tips > why, "the tips come straight after the paragraph about this field");
	assert.ok(sample > tips, "the sample follows the field's own copy, it does not push it below the fold");
	closeFieldHelp();
});

test("the sample can be taken to the clipboard", () => {
	closeFieldHelp();
	click(btn("ref"));
	const copyButton = pop().querySelector(".field-help-output-head button");
	assert.ok(copyButton, "the sample can be copied");
	assert.equal(copyButton.textContent, t("copy"));
	closeFieldHelp();
});

test("the popover only offers to expand when a larger view is wired up", () => {
	closeFieldHelp();
	click(btn("ref"));
	assert.equal(pop().querySelector('[data-role="expand"]'), null, "this harness installed no full view, so it must not advertise one");
	closeFieldHelp();
});

test("driving the help never threw inside a listener", () => {
	assert.deepEqual(errors, []);
});
