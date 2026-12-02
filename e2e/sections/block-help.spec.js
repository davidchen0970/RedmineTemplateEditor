import { test, expect } from "@playwright/test";
import { dialogBodyInput, openAddBlock, typeBody } from "../body-picker.js";

// The "?" that sits in the body/language picker's row, on the add-block dialog and on every block
// card. It replaced the per-type "?" that pointed at the nine-card grid: the picker is one field
// now, so the question is "explain the body I am looking at", plus a way to read about the others.
//
// Two things these steps check that the jsdom tests cannot: that the dialog actually paints on top
// of the one that opened it, and that focus lands back on the "?" a keyboard user pressed.
const help = (page) => page.locator("dialog#blockHelpDialog");

async function openAddBlockDialog(page) {
	const dialog = await openAddBlock(page);
	// The entrance animation scales the dialog; measure and click after it settles.
	await page.waitForFunction(() => document.querySelector("dialog#abDialog").getAnimations().every((a) => a.playState === "finished"));
	return dialog;
}

test("the dialog's ? explains the body in the field, and offers the rest", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlockDialog(page));
	const button = dialog.locator("[data-body-help]");

	await test.step("the ? is named after what the field holds", async () => {
		await expect(button).toBeVisible();
		expect(await button.getAttribute("aria-label")).toContain(await dialog.locator("#abBody").inputValue());
	});

	await test.step("it follows the choice", async () => {
		await typeBody(dialogBodyInput(dialog), "python");
		expect(await button.getAttribute("aria-label")).toContain("python");
		await button.click();
		await expect(help(page)).toBeVisible();
		await expect(help(page).locator(".dialog-head")).toContainText("python");
		await expect(help(page).locator(".block-help-why")).not.toBeEmpty();
		expect(await help(page).locator(".block-help-field").count()).toBeGreaterThan(2);
	});

	await test.step("the example is the outputer's real answer", async () => {
		// Not a quoted string someone typed: this is what a python code block turns into today.
		await expect(help(page).locator(".block-help-output")).toContainText('<pre><code class="python">');
	});

	await test.step("the other bodies are one click away inside it", async () => {
		const chips = help(page).locator(".block-help-body");
		await expect(chips).toHaveCount(7);
		await help(page).locator('[data-body-help-type="mermaid"]').click();
		await expect(help(page).locator(".block-help-output")).toContainText("{{mermaid");
		await expect(help(page).locator('[data-body-help-type="mermaid"]')).toHaveAttribute("aria-pressed", "true");
		await expect(help(page).locator('[data-body-help-type="implementation"]')).toHaveAttribute("aria-pressed", "false");
	});

	await test.step("closing it changes nothing about the block being added", async () => {
		await help(page).locator('[data-role="close"]').click();
		await expect(help(page)).toBeHidden();
		await expect(dialog).toBeVisible();
		await expect(dialog.locator("#abBody")).toHaveValue("python", "reading help is not the same as picking a body");
		await expect(button).toBeFocused();
	});
});

test("a card's ? explains that block's body", async ({ page }) => {
	await test.step("add a code block", async () => {
		const opened = await openAddBlockDialog(page);
		await opened.locator("#abTitle").fill("api.c");
		await opened.locator("#abMain textarea").fill("int x;");
		await opened.locator("#abForm button[type=submit]").click();
		await expect(opened).toBeHidden();
	});

	await test.step("open the ? on the card", async () => {
		const section = page.locator("#sections .section").first();
		await section.locator(".section-title-btn").first().click();
		const card = page.locator("#sections [data-block]").first();
		const toggle = card.locator("[data-block-toggle]");
		// A newly added block is already open; clicking its summary again would close it and hide
		// the ? with it.
		if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
		const button = card.locator("[data-body-help]");
		await expect(button).toHaveCount(1, "one ? per card, in the picker's row");
		expect(await button.getAttribute("aria-label")).toContain(await card.locator("[data-btype]").inputValue());
		await button.click();
		await expect(help(page)).toBeVisible();
	});

	// The box, not the word in its heading: that heading is a label and follows the interface language,
	// which this spec never sets -- asserting one language's wording here would only pin the browser's.
	await test.step("its example shows the annotation box that body carries", async () => {
		await expect(help(page).locator(".block-help-output")).toContainText("{{collapse(");
		await help(page).locator('[data-role="close"]').click();
		await expect(help(page)).toBeHidden();
	});
});
