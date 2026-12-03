import { test, expect } from "@playwright/test";

const NOTES_TOGGLE = '[data-header-action-group="notes"] .header-action-group-toggle';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		try {
			localStorage.setItem("redmine.locale", "zh");
		} catch {
		}
	});
});

test("the template picked in the new-document dialog shapes the document that is created", async ({ page }) => {
	await test.step("open the editor and the new-document dialog", async () => {
		await page.goto("/");
		await page.locator(NOTES_TOGGLE).click();
		await page.click("#storageNew");
		await expect(page.locator("dialog#ndDialog")).toBeVisible();
	});

	await test.step("pick the Debug template, which replaces the section list", async () => {
		const dialog = page.locator("dialog#ndDialog");
		await dialog.locator("#ndTemplates .card", { hasText: "Debug" }).click();
		const titles = dialog.locator("#ndSections label span");
		await expect(titles.nth(0)).toHaveText("問題現象");
		await expect(titles.nth(1)).toHaveText("原因分析");
		await expect(titles.nth(2)).toHaveText("修正內容");
		await expect(dialog.locator("#ndSections .nd-unused")).toHaveCount(4, "the offered extras are listed but not on");
	});

	await test.step("drop one section and type an extra one", async () => {
		const dialog = page.locator("dialog#ndDialog");
		await dialog.locator("#ndSections label", { hasText: "原因分析" }).locator("input").uncheck();
		await dialog.locator("#ndSectionInput").fill("e2e 附加段落");
		await dialog.locator("#ndSectionInput").press("Enter");
		await expect(dialog.locator("#ndSections label", { hasText: "e2e 附加段落" }).locator("input")).toBeChecked();
	});

	await test.step("create it and expect the editor to show exactly those sections", async () => {
		await page.locator("dialog#ndDialog").locator("#ndConfirm").click();
		await expect(page.locator("#sections .section")).toHaveCount(3);
		const shown = page.locator("#sections .section .section-title-btn");
		await expect(shown.nth(0)).toHaveText("問題現象");
		await expect(shown.nth(1)).toHaveText("修正內容");
		await expect(shown.nth(2)).toHaveText("e2e 附加段落");
	});

	await test.step("expect the Textile to carry the same three headings", async () => {
		await expect(page.locator("#out")).toHaveValue(/h3\.\s*問題現象/);
		await expect(page.locator("#out")).toHaveValue(/h3\.\s*修正內容/);
		await expect(page.locator("#out")).toHaveValue(/h3\.\s*e2e 附加段落/);
		await expect(page.locator("#out")).not.toHaveValue(/h3\.\s*原因分析/, "an unticked section prints nothing at all");
	});
});

test("a new-document dialog opens on a template and cancelling leaves the open document alone", async ({ page }) => {
	await test.step("open the editor and count what the current document has", async () => {
		await page.goto("/");
		await page.locator(NOTES_TOGGLE).click();
		await page.fill("#title", "keep-me");
	});

	const openSections = async (page) => page.locator("#sections .section").count();

	await test.step("expect the dialog to start from a template rather than the document on screen", async () => {
		await page.click("#storageNew");
		const dialog = page.locator("dialog#ndDialog");
		await expect(dialog).toBeVisible();
		await expect(dialog.locator("#ndTemplates .card.active")).toContainText("Porting");
		await expect(dialog.locator("#ndName")).not.toHaveValue("");
	});

	await test.step("cancelling closes it and changes nothing", async () => {
		const before = await openSections(page);
		const dialog = page.locator("dialog#ndDialog");
		await dialog.locator("#ndSections label").first().locator("button").click();
		await dialog.locator("#ndName").fill("abandoned");
		await dialog.locator("#ndCancel").click();
		await expect(dialog).toBeHidden();

		await expect(page.locator("#title")).toHaveValue("keep-me", "the document on screen was never touched");
		expect(await openSections(page)).toBe(before, "nor were its sections");
		await expect(page.locator("#out")).toHaveValue(/keep-me/);
	});
});
