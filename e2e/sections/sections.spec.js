import { test, expect } from "@playwright/test";

async function seedBlock(page, section, title = "seed-block") {
	await section.locator("[data-more-toggle]").first().click();
	await section.locator("[data-more]").first().locator("[data-add]").click();
	const dialog = page.locator("dialog#abDialog");
	await dialog.locator("#abTitle").fill(title);
	await dialog.locator("#abMain textarea").fill("int x;");
	await dialog.locator("#abForm button[type=submit]").click();
	await expect(dialog).toBeHidden();
}

test("duplicate section button duplicates a section", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const sections = page.locator("#sections .section");
	const before = await sections.count();
	await test.step("open the other menu and duplicate", async () => {
		const section = sections.first();
		await section.locator("[data-more-toggle]").first().click();
		await section.locator("[data-more]").first().locator("[data-duplicate]").click();
	});
	await test.step("expect one more section", async () => {
		await expect(sections).toHaveCount(before + 1);
	});
});

test("move up/down button reorders sections", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const sections = page.locator("#sections .section");
	const titleOf = (nth) => sections.nth(nth).locator("[data-title]").first();
	const firstTitle = await titleOf(0).inputValue();
	const secondTitle = await titleOf(1).inputValue();
	await test.step("move the second section up", async () => {
		await titleOf(1);
		await sections.nth(1).locator("[data-up]").first().click();
	});
	await test.step("the two sections swapped order", async () => {
		await expect(titleOf(0)).toHaveValue(secondTitle);
		await expect(titleOf(1)).toHaveValue(firstTitle);
	});
});

test("changing the section title button reflects into #out as h3.", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();
	const ts = Date.now();
	await test.step("enable the section so the generator emits it", async () => {
		await section.locator("[data-se]").first().check();
	});
	await test.step("expand the section body so data-title is actionable", async () => {
		await section.locator(".section-title-btn").first().click();
	});
	await test.step("type a fresh title", async () => {
		await section.locator("[data-title]").first().fill(`e2e-title-${ts}`);
	});
	await test.step("#out contains the new h3 heading", async () => {
		await expect(page.locator("#out")).toHaveValue(new RegExp(`h3\\.\\s*e2e-title-${ts}`));
	});
});

test("ordered/unordered item button toggle switches #/* markers in #out", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();
	const ts = Date.now();
	const title = `seed-order-${ts}`;
	await test.step("enable the section", async () => {
		await section.locator("[data-se]").first().check();
	});
	await test.step("seed an implementation block (marker is always emitted)", async () => {
		await seedBlock(page, section, title);
	});
	await test.step("ordered marker # is present", async () => {
		await expect(page.locator("#out")).toHaveValue(new RegExp(`# ${title}`));
	});
	await test.step("toggle to unordered", async () => {
		await section.locator("[data-more-toggle]").first().click();
		await section.locator("[data-more]").first().locator("[data-order]").click();
	});
	await test.step("marker flipped to *", async () => {
		await expect(page.locator("#out")).toHaveValue(new RegExp(`\\* ${title}`));
	});
});
