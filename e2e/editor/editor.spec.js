import { test, expect } from "@playwright/test";
import { dialogBodyInput, typeBody } from "../body-picker.js";

test("typing the title updates the Textile output", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const title = `端到端-${Date.now()}`;
	await test.step("type a unique title", () => page.fill("#title", title));
	await test.step("expect the Textile pane to echo h2. title", async () => {
		await expect(page.locator("#out")).toHaveValue(new RegExp(`h2\\. ${title}`));
	});
});

test("switches between Textile, preview and JSON views", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	await test.step("switch to preview", async () => {
		await page.click("#previewbtn");
		await expect(page.locator("#preview")).toBeVisible();
		await expect(page.locator("#out")).toBeHidden();
	});
	await test.step("switch to JSON and parse the state", async () => {
		await page.click("#statebtn");
		await expect(page.locator("#out")).toBeVisible();
		const jsonText = await page.inputValue("#out");
		const parsed = JSON.parse(jsonText);
		expect(Array.isArray(parsed.sections)).toBe(true);
	});
	await test.step("switch back to the Textile source view via #raw", async () => {
		await page.click("#raw");
		await expect(page.locator("#out")).toBeVisible();
		const source = await page.inputValue("#out");
		expect(source.startsWith("h2. Porting SOL function")).toBe(true);
	});
});

test("theme toggle flips body back and forth light/dark", async ({ page }) => {
	await test.step("open the editor in forced light", async () => {
		await page.emulateMedia({ colorScheme: "light" });
		await page.goto("/");
	});
	await test.step("start light", async () => {
		await expect(page.locator("body")).toHaveAttribute("data-theme", "light");
	});
	await test.step("toggle to dark", async () => {
		await page.locator('[data-header-action-group="more"] .header-action-group-toggle').click();
		await page.click("#settingsOpen");
		await page.click("#themeToggle");
		await expect(page.locator("body")).toHaveAttribute("data-theme", "dark");
	});
	await test.step("toggle back to light", async () => {
		// The settings dialog is still up, so #themeToggle is directly reachable.
		await page.click("#themeToggle");
		await expect(page.locator("body")).toHaveAttribute("data-theme", "light");
	});
});

test("adds an implementation block from the more menu and dialog", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();
	await test.step("open the add-block dialog", async () => {
		await section.locator("[data-more-toggle]").first().click();
		await section.locator("[data-more]").first().locator("[data-add]").click();
		const dialog = page.locator("dialog#abDialog");
		await expect(dialog).toBeVisible();
		await expect(dialog.locator("#abBody")).toHaveValue("c");
		await expect(dialog.locator("#abMain textarea")).toBeVisible();
		await expect(dialog.locator("#abExtraWrap")).toBeVisible();
	});
	await test.step("fill the implementation and submit", async () => {
		const dialog = page.locator("dialog#abDialog");
		await dialog.locator("#abTitle").fill("e2e-block");
		await dialog.locator("#abMain textarea").fill("echo ci-playwright");
	});
	await test.step("expect a new block to appear", async () => {
		const dialog = page.locator("dialog#abDialog");
		const before = await section.locator("[data-blocks] .block").count();
		await test.step("submit the dialog", async () => {
			await dialog.locator("#abForm button[type=submit]").click();
			await expect(dialog).toBeHidden();
		});
		const after = await section.locator("[data-blocks] .block").count();
		expect(after).toBeGreaterThan(before);
	});
});

test("unchecking the title line keeps the body and drops the heading", async ({ page }) => {
	await test.step("open the add-block dialog", async () => {
		await page.goto("/");
		const section = page.locator("#sections .section").first();
		await section.locator("[data-more-toggle]").first().click();
		await section.locator("[data-more]").first().locator("[data-add]").click();
	});
	await test.step("pick a log body and hide its title line", async () => {
		const dialog = page.locator("dialog#abDialog");
		await typeBody(dialogBodyInput(dialog), "log");
		await dialog.locator("#abTitle").fill("不該出現的標題");
		await dialog.locator("#abMain textarea").fill("log line");
		await dialog.locator("#abShowTitle").uncheck();
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
	});
	await test.step("expect the body in #out without its heading", async () => {
		await page.locator("#sections .section").first().locator("[data-se]").first().check();
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="log">\nlog line/);
		await expect(page.locator("#out")).not.toHaveValue(/不該出現的標題/);
	});
});

test("diff blocks expose the diff/patch upload field", async ({ page }) => {
	await test.step("open the add-block dialog", async () => {
		await page.goto("/");
		const section = page.locator("#sections .section").first();
		await section.locator("[data-more-toggle]").first().click();
		await section.locator("[data-more]").first().locator("[data-add]").click();
	});
	await test.step("pick a diff body and expect the upload field", async () => {
		const dialog = page.locator("dialog#abDialog");
		await typeBody(dialogBodyInput(dialog), "diff");
		await expect(dialog.locator('[data-ab="diffFile"]')).toBeVisible();
	});
});
