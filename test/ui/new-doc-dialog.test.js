import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

let fresh = 0;

async function open({ locale = "zh", defaultName, startingType } = {}) {
	const { w, counts } = makeDom("");
	const i18n = await import("../../src/i18n.js");
	i18n.setLocale(locale);
	const { openNewDocDialog } = await import(`../../src/ui/dialogs/new-doc-dialog.js?case=${++fresh}`);
	const state = await import("../../src/core/state.js");
	const promise = openNewDocDialog(defaultName, startingType);
	const dialog = w.document.getElementById("ndDialog");
	const Event = w.Event;
	const KeyboardEvent = w.KeyboardEvent;
	return {
		w,
		counts,
		dialog,
		promise,
		i18n,
		presets: state.presets,
		presetsEn: state.presetsEn,
		rows: () => [...dialog.querySelectorAll("#ndSections label")],
		boxes: () => [...dialog.querySelectorAll("#ndSections input")],
		titles: () => [...dialog.querySelectorAll("#ndSections label span")].map((span) => span.textContent),
		cards: () => [...dialog.querySelectorAll("#ndTemplates .card")],
		checked: () => [...dialog.querySelectorAll("#ndSections input")].filter((box) => box.checked).length,
		pick: (key) => {
			const card = dialog.querySelector(`#ndTemplates .card:nth-child(${Object.keys(state.presets).indexOf(key) + 1})`);
			card.click();
			return card;
		},
		tick: (index, on) => {
			const box = [...dialog.querySelectorAll("#ndSections input")][index];
			box.checked = on;
			box.dispatchEvent(new Event("change", { bubbles: true }));
		},
		add: (title) => {
			const input = dialog.querySelector("#ndSectionInput");
			input.value = title;
			input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		},
	};
}

test("the new-document dialog opens as a modal on the porting template", async () => {
	const { dialog, counts, presets, i18n, rows, checked } = await open();

	assert.equal(counts.showed, 1, "it opens as a modal, not inline");
	assert.equal(dialog.querySelector("#ndName").value, i18n.t("ndd.defaultName"), "the name arrives ready to type over");
	assert.equal(checked(), presets.porting.sections.length, "its sections come in ticked");
	assert.equal(rows().length, presets.porting.sections.length + 4, "and the optional ones are offered from the start");
});

test("the dialog opens on the template of the document already in front of you", async () => {
	const { dialog, presets, rows, checked } = await open({ startingType: "debug" });

	assert.equal(dialog.querySelector(".card.active strong").textContent, presets.debug.label);
	assert.equal(checked(), presets.debug.sections.length, "that template's sections come in ticked");
	assert.equal(rows().length, presets.debug.sections.length + 4, "with the optional ones offered");
});

test("a template the app does not have falls back to the default one", async () => {
	const { dialog, presets, rows } = await open({ startingType: "hardware-ish" });

	assert.equal(dialog.querySelector(".card.active strong").textContent, presets.porting.label);
	assert.equal(rows().length, presets.porting.sections.length + 4, "and the list is the default template's");
});

test("one card per template, exactly one of them active", async () => {
	const { dialog, presets } = await open();

	assert.equal(dialog.querySelectorAll("#ndTemplates .card").length, Object.keys(presets).length);
	assert.equal(dialog.querySelectorAll("#ndTemplates .card.active").length, 1);
	assert.equal(dialog.querySelector(".card.active strong").textContent, presets.porting.label);
	for (const card of dialog.querySelectorAll("#ndTemplates .card")) {
		assert.ok(card.querySelector("strong").textContent.trim(), "every template is nameable");
		assert.ok(card.querySelector("span"), "and says what it is for");
	}
});

test("picking a template lays down its sections plus the optional ones", async () => {
	const { dialog, presets, rows, checked, pick } = await open();
	pick("debug");

	const debug = presets.debug.sections;
	assert.equal(rows().length, debug.length + 4, "the template's own sections, then the extras one may add");
	assert.equal(checked(), debug.length, "the extras start unticked, so the template decides the document");
	assert.deepEqual(
		rows().slice(debug.length).map((row) => row.classList.contains("nd-unused")),
		[true, true, true, true],
		"an optional section is greyed, not hidden",
	);
});

test("choosing another template replaces the list rather than appending to it", async () => {
	const { dialog, presets, titles, pick } = await open();
	const porting = titles();

	pick("debug");

	const debug = titles();
	assert.deepEqual(debug.slice(0, presets.debug.sections.length), presets.debug.sections.map((section) => section.title));
	for (const title of porting) {
		assert.ok(!debug.slice(0, presets.debug.sections.length).includes(title), `${title} belongs to the other template`);
	}
	assert.equal(dialog.querySelector(".card.active strong").textContent, presets.debug.label);
});

test("a section can be added by button and by Enter, and never when blank", async () => {
	const { dialog, rows, titles, add } = await open();
	const input = dialog.querySelector("#ndSectionInput");
	const addButton = dialog.querySelector("#ndSectionAdd");
	const before = rows().length;

	input.value = "   ";
	addButton.click();
	assert.equal(rows().length, before, "spaces are not a section title");

	input.value = "附註";
	addButton.click();
	assert.equal(titles().at(-1), "附註");
	assert.equal(input.value, "", "the field is cleared for the next one");
	assert.equal(dialog.ownerDocument.activeElement, input, "and the caret stays where the reader is typing");

	add("第二附註");
	assert.equal(titles().at(-1), "第二附註", "Enter adds without leaving the field");
});

test("what the reader typed is on, what the template only offers is off", async () => {
	const { dialog, rows, presets, pick, add } = await open();
	pick("porting");
	add("自訂段落");

	const added = rows().at(-1);
	assert.equal(added.classList.contains("nd-unused"), false, "a typed section is part of the document");
	assert.equal(added.querySelector("input").checked, true);

	const offered = rows()[presets.porting.sections.length];
	assert.equal(offered.querySelector("input").checked, false, "an offered one is not");
});

test("unticking a section leaves it on the list but out of the document", async () => {
	const { dialog, rows, checked, tick } = await open();
	const first = rows()[0];
	const before = checked();

	tick(0, false);

	assert.ok(first.classList.contains("nd-unused"), "it goes grey so the list still shows the choice");
	assert.equal(checked(), before - 1, "one row off, the rest untouched");
	assert.equal(rows().length, before + 4, "and the unticked row stays on the list");

	tick(0, true);
	assert.equal(first.classList.contains("nd-unused"), false, "and comes back when ticked again");
	assert.equal(checked(), before);
});

test("removing a section takes it off the list entirely", async () => {
	const { rows, titles, presets } = await open();
	const before = rows().length;
	const removed = titles()[0];

	rows()[0].querySelector("button").click();

	assert.equal(rows().length, before - 1);
	assert.ok(!titles().includes(removed), "and it is gone, not merely unticked");
	assert.equal(rows().length, presets.porting.sections.length + 4 - 1);
});

test("confirming hands back the name, the template and only the ticked sections", async () => {
	const { presets, dialog, promise, tick, add } = await open({ defaultName: "SOL uart" });
	add("附加段落");
	tick(0, false);

	dialog.querySelector("#ndConfirm").click();
	const result = await promise;

	assert.equal(result.name, "SOL uart");
	assert.equal(result.noteType, "porting");
	assert.deepEqual(result.sections, [
		...presets.porting.sections.slice(1).map((section) => ({ title: section.title, enabled: true })),
		{ title: "附加段落", enabled: true },
	]);
});

test("the template the reader left active is the one that comes back", async () => {
	const { dialog, promise, pick } = await open();
	pick("hardware");
	dialog.querySelector("#ndConfirm").click();

	assert.equal((await promise).noteType, "hardware");
});

test("a blank name is not an answer, the default name is", async () => {
	const { dialog, promise } = await open({ defaultName: "預設名稱" });
	dialog.querySelector("#ndName").value = "    ";
	dialog.querySelector("#ndConfirm").click();

	assert.equal((await promise).name, "預設名稱");
});

test("Enter in the name field is the same as pressing create", async () => {
	const { w, dialog, promise } = await open();
	const name = dialog.querySelector("#ndName");
	name.value = "用按的";
	name.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

	assert.equal((await promise).name, "用按的");
});

test("switching language re-labels the templates, the chrome and the offered sections", async () => {
	const { dialog, presets, presetsEn, pick, i18n, titles, checked } = await open({ locale: "zh" });
	pick("porting");
	const zhDescriptions = [...dialog.querySelectorAll("#ndTemplates .card span")].map((node) => node.textContent);
	const zhTitles = titles();
	const zhTicks = [...dialog.querySelectorAll("#ndSections input")].map((box) => box.checked);
	const zhRemove = dialog.querySelector("#ndSections button").textContent;

	try {
		i18n.setLocale("en");

		const enDescriptions = [...dialog.querySelectorAll("#ndTemplates .card span")].map((node) => node.textContent);
		assert.notDeepEqual(enDescriptions, zhDescriptions, "what each template is for is said in the new language");
		for (const key of ["hardware", "porting", "debug"]) {
			assert.ok(enDescriptions.includes(presetsEn[key].desc), `${key} carries its english description`);
		}
		assert.notEqual(dialog.querySelector("#ndSections button").textContent, zhRemove, "the buttons follow too");
		assert.ok(dialog.classList.contains("nd-single-col"), "the english layout gets its own column count");
		assert.ok(dialog.querySelector(".dialog-head").textContent.trim(), "the heading is filled in, not left blank");

		const enTitles = titles();
		assert.deepEqual(enTitles.slice(0, presets.porting.sections.length), presetsEn.porting.sections, "the template's sections follow");
		assert.equal(enTitles.length, zhTitles.length, "the same rows, in the other words");
		assert.notDeepEqual(enTitles.slice(presets.porting.sections.length), zhTitles.slice(presets.porting.sections.length),
			"and the offered extras are translated with them");
		assert.deepEqual(
			[...dialog.querySelectorAll("#ndSections input")].map((box) => box.checked),
			zhTicks,
			"while the ticks stay exactly where the reader left them",
		);
		assert.equal(checked(), presetsEn.porting.sections.length);
	} finally {
		i18n.setLocale("zh");
	}
});

test("a section the reader typed keeps its words through a language switch", async () => {
	const { i18n, titles, add } = await open({ locale: "zh" });
	add("我自己加的段落");

	try {
		i18n.setLocale("en");

		assert.ok(titles().includes("我自己加的段落"), "nothing rewrites what was typed in");
		assert.equal(titles().at(-1), "我自己加的段落", "and it stays last, where it was added");
	} finally {
		i18n.setLocale("zh");
	}
});

test("a dialog that is closed rather than confirmed answers null", async () => {
	const { dialog, promise } = await open();
	let settled = "still waiting";
	promise.then((value) => {
		settled = value;
	});

	dialog.dispatchEvent(new (dialog.ownerDocument.defaultView.Event)("close"));
	await Promise.resolve();

	assert.equal(settled, null, "a dismissed dialog is a null answer, not an empty document");
});

test("closing a dialog nobody opened is not an error", async () => {
	const { dialog } = await open();
	dialog.dispatchEvent(new (dialog.ownerDocument.defaultView.Event)("close"));
	await Promise.resolve();

	assert.doesNotThrow(() =>
		dialog.dispatchEvent(new (dialog.ownerDocument.defaultView.Event)("close")),
		"the second close has nothing left to answer",
	);
});
