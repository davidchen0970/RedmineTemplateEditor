import { test, expect } from "@playwright/test";

async function openAddDialog(page, section) {
	await section.locator("[data-more-toggle]").first().click();
	await section.locator("[data-more]").first().locator("[data-add]").click();
	return page.locator("dialog#abDialog");
}

test("submitting the dialog auto-expands the hosting section so the new block shows", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();

	await test.step("the porting section starts collapsed", async () => {
		await expect(section.locator(".section-body")).toHaveClass(/collapsed/);
		await expect(section.locator(".section-title-btn")).toHaveAttribute("aria-expanded", "false");
	});

	await test.step("add a block through the dialog", async () => {
		const dialog = await openAddDialog(page, section);
		await dialog.locator("#abTitle").fill("expand-me");
		await dialog.locator("#abMain textarea").fill("int x;");
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
	});

	await test.step("add() expanded the section body and revealed the new block", async () => {
		await expect(section.locator(".section-body")).not.toHaveClass(/collapsed/);
		await expect(section.locator(".section-title-btn")).toHaveAttribute("aria-expanded", "true");
		await expect(section.locator(".section-body [data-block]").first()).toBeVisible();
	});
});

test("same type card click keeps the typed title; a different card resets it", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();
	const dialog = await openAddDialog(page, section);
	await test.step("type a custom title then re-click the active implementation card", async () => {
		await dialog.locator("#abTitle").fill("my-custom-title");
		await dialog.locator("#abTypes [data-ab-type='implementation']").click();
		// Same type: selectedType stays "implementation" and lastRenderedType already
		// matches (add-block-dialog.js:106), so the title reset branch is skipped and
		// the user's own text survives (comment at lines 110-111).
		await expect(dialog.locator("#abTitle")).toHaveValue("my-custom-title");
	});
	await test.step("click the text card: the type changed, so the title resets", async () => {
		await dialog.locator("#abTypes [data-ab-type='text']").click();
		// typeChanged=true now resets #abTitle to defaultTitle("text") = "" (line 113).
		await expect(dialog.locator("#abTitle")).toHaveValue("");
		await dialog.locator("#abCancel").click();
		await expect(dialog).toBeHidden();
	});
});

test("reopening the dialog resets the type to implementation and its default title", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();

	await test.step("pick the text type, fill a title, and submit", async () => {
		const dialog = await openAddDialog(page, section);
		await dialog.locator("#abTypes [data-ab-type='text']").click();
		// text defaults to an empty title (defaultTitle, block-view.js:27); the main
		// content textarea still exists (DEFAULT_FIELDS, add-block-dialog.js:39-42).
		await dialog.locator("#abTitle").fill("text-title");
		await dialog.locator("#abMain textarea").fill("some text");
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
	});

	await test.step("reopen: implementation card is active again and title is its default", async () => {
		const dialog = await openAddDialog(page, section);
		// add() re-arms selectedType="implementation" and lastRenderedType=null
		// (add-block-dialog.js:346-347), so renderFields sees typeChanged and writes
		// defaultTitle("implementation") = "api.c" into #abTitle (lines 106-113).
		await expect(dialog.locator("#abTypes [data-ab-type='implementation']")).toHaveClass(/\bactive\b/);
		await expect(dialog.locator("#abTitle")).toHaveValue("api.c");
		await dialog.locator("#abCancel").click();
		await expect(dialog).toBeHidden();
	});
});

test("level is clamped to the insertion point: first block stays at level 1", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();

	await test.step("add a block with an overstated level of 99", async () => {
		const dialog = await openAddDialog(page, section);
		await dialog.locator("#abTitle").fill("first-block");
		await dialog.locator("#abMain textarea").fill("int x;");
		await dialog.locator("#abLevel").fill("99");
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
	});

	await test.step("the seated block renders at level 1 regardless of the typed 99", async () => {
		// Insertion index 0 has no previous block -> getMaxBlockLevel returns 1
		// (ui-state.js:19-21) and onsubmit clamps via normalizeBlockLevel (add-block-
		// dialog.js:287-288), so block.level lands at 1 and data-blevel shows "1"
		// (block-view.js:97).
		await expect(page.locator("#sections [data-block] [data-blevel]")).toHaveValue("1");
	});
});
