import { test, expect } from "@playwright/test";
import { cardBodyInput, typeBody } from "../body-picker.js";

async function seedBlock(page, section, { title = "seed", content = "int x;" } = {}) {
	await section.locator("[data-more-toggle]").first().click();
	await section.locator("[data-more]").first().locator("[data-add]").click();
	const dialog = page.locator("dialog#abDialog");
	await dialog.locator("#abTitle").fill(title);
	await dialog.locator("#abMain textarea").fill(content);
	await dialog.locator("#abForm button[type=submit]").click();
	await expect(dialog).toBeHidden();
}

async function enableFirstSection(page) {
	await page.locator("#sections .section").first().locator("[data-se]").first().check();
}

test("block move up/down swaps block order in the section", async ({ page }) => {
	await test.step("open the editor and seed two distinguishable blocks", async () => {
		await page.goto("/");
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int a;" });
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int b;" });
		await enableFirstSection(page);
	});
	const blocks = page.locator("#sections [data-block]");
	await test.step("seed both implementation blocks in order", async () => {
		await expect(blocks).toHaveCount(2);
	});
	await test.step("b then bdown: a is emitted before b initially", async () => {
		await expect(page.locator("#out")).toHaveValue(/int a;[\s\S]*int b;/);
	});
	await test.step("move the first block down one slot", async () => {
		await blocks.first().locator("[data-bdown]").click();
	});
	await test.step("the Textile output swaps to b before a", async () => {
		await expect(page.locator("#out")).toHaveValue(/int b;[\s\S]*int a;/);
	});
});

test("switching the body re-applies the code defaults and brings an empty annotation back", async ({ page }) => {
	await test.step("open the editor and seed one block in an enabled section", async () => {
		await page.goto("/");
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int x;" });
		await enableFirstSection(page);
	});
	const block = page.locator("#sections [data-block]").first();
	await test.step("switch to the prose body: the annotation group disappears", async () => {
		await typeBody(cardBodyInput(block), "只有文字");
		await expect(page.locator("#sections [data-block]").first().locator("[data-work]")).toHaveCount(0);
	});
	await test.step("switch back to a language: the annotation is there again, and empty", async () => {
		await typeBody(cardBodyInput(page.locator("#sections [data-block]").first()), "c");
		await expect(page.locator("#sections [data-block]").first().locator("[data-work]")).toHaveValue("");
	});
	await test.step("an empty annotation prints no box, typed text prints one", async () => {
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="c">\nint x;/);
		await expect(page.locator("#out")).not.toHaveValue(/\{\{collapse\(/);
		const card = page.locator("#sections [data-block]").first();
		const group = card.locator("[data-work-part]");
		if (!(await group.evaluate((el) => el.open))) await group.locator("summary").click();
		const annotation = card.locator("[data-work]");
		await annotation.fill("/home/work/build");
		await expect(page.locator("#out")).toHaveValue(/\{\{collapse\([\s\S]*\/home\/work\/build/);
	});
});

test("add content pushes a second content segment into the block output", async ({ page }) => {
	await test.step("open the editor and seed one block in an enabled section", async () => {
		await page.goto("/");
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int x;" });
		await enableFirstSection(page);
	});
	const block = page.locator("#sections [data-block]").first();
	await test.step("expand the freshly seeded block body", async () => {
		const toggle = block.locator("[data-block-toggle]");
		if ((await toggle.getAttribute("aria-expanded")) !== "true") {
			await toggle.click();
		}
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
	});
	await test.step("add a second content slot", async () => {
		await block.locator("[data-add-content]").click();
		await expect(block.locator("[data-cont-index]")).toHaveCount(2);
	});
	await test.step("fill the new slot so it survives the empty-content filter", async () => {
		await block.locator('[data-cont-index="1"]').fill("int y;");
	});
	await test.step("the Textile output now carries two code segments", async () => {
		await expect(page.locator("#out")).toHaveValue(/int x;[\s\S]*int y;/);
	});
});
