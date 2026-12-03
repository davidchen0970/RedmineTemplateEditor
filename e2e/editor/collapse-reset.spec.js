import { test, expect } from "@playwright/test";

test("section expanded state survives reload", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();
	const toggle = section.locator("[data-collapse-target]");
	const body = section.locator(".section-body");

	await test.step("sections default to collapsed", async () => {
		await expect(toggle).toHaveAttribute("aria-expanded", "false");
		await expect(body).toHaveClass(/collapsed/);
	});

	await test.step("click the title to expand the section", async () => {
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
		await expect(body).not.toHaveClass(/collapsed/);
	});

	await test.step("reload and expect the section still expanded", async () => {
		await page.reload();
		const afterToggle = page.locator("#sections .section").first().locator("[data-collapse-target]");
		const afterBody = page.locator("#sections .section").first().locator(".section-body");
		await expect(afterToggle).toHaveAttribute("aria-expanded", "true");
		await expect(afterBody).not.toHaveClass(/collapsed/);
	});
});

test("section collapse state survives reload", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();
	const toggle = section.locator("[data-collapse-target]");
	const body = section.locator(".section-body");

	await test.step("expand then collapse the section to a known collapsed state", async () => {
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-expanded", "false");
		await expect(body).toHaveClass(/collapsed/);
	});

	await test.step("reload and expect the section still collapsed", async () => {
		await page.reload();
		const afterToggle = page.locator("#sections .section").first().locator("[data-collapse-target]");
		const afterBody = page.locator("#sections .section").first().locator(".section-body");
		await expect(afterToggle).toHaveAttribute("aria-expanded", "false");
		await expect(afterBody).toHaveClass(/collapsed/);
	});
});

test("reset clears the active document back to the preset default", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	await expect(page.locator("#title")).toHaveValue("Porting SOL function");

	await test.step("change the title so reset has something to undo", async () => {
		await page.locator("#title").fill(`reset-e2e-${Date.now()}`);
		await expect(page.locator("#title")).not.toHaveValue("Porting SOL function");
	});

	await test.step("confirm the reset dialog (window.confirm)", async () => {
		page.once("dialog", (dialog) => dialog.accept());
		await page.locator('[data-header-action-group="more"] .header-action-group-toggle').click();
		await page.locator("#reset").click();
	});

	await test.step("expect the title back to the preset default", async () => {
		await expect(page.locator("#title")).toHaveValue("Porting SOL function");
	});
});
