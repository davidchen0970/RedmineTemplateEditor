import { test, expect } from "@playwright/test";

async function openAddDialog(page, section) {
	await section.locator("[data-more-toggle]").first().click();
	await section.locator("[data-more]").first().locator("[data-add]").first().click();
	return page.locator("dialog#abDialog");
}

const PATCH = [
	"diff --git a/net/eth.c b/net/eth.c",
	"@@ -0,0 +1,2 @@",
	"+int eth;",
	"diff --git a/net/tun.c b/net/tun.c",
	"@@ -0,0 +1,2 @@",
	"+int tun;",
].join("\n");

test("after uploading a diff file the paste textarea is disabled and the patch previews", async ({ page }) => {
	await test.step("open the editor and the add-block dialog", async () => {
		await page.goto("/");
		const dialog = await openAddDialog(page, page.locator("#sections .section").first());
		await dialog.locator("#abTypes [data-ab-type='diff']").click();
	});
	await test.step("upload a patch and expect the paste field to become disabled", async () => {
		const dialog = page.locator("dialog#abDialog");
		await expect(dialog.locator('[data-ab="content"]')).toBeEnabled();
		await dialog.locator('[data-ab="diffFile"]').setInputFiles({
			name: "net.patch",
			mimeType: "text/plain",
			buffer: Buffer.from(PATCH),
		});
		await expect(dialog.locator('[data-ab="content"]')).toBeDisabled();
	});
	await test.step("expect both files previewed", async () => {
		const rows = page.locator("#abDiffPreview .note");
		await expect(rows).toHaveCount(2);
		await expect(rows.nth(0)).toContainText("eth.c");
		await expect(rows.nth(1)).toContainText("tun.c");
	});
});

test("submitting with a staged file adds only the selected blocks, not any pasted text", async ({ page }) => {
	await test.step("open the editor and the add-block dialog", async () => {
		await page.goto("/");
		const dialog = await openAddDialog(page, page.locator("#sections .section").first());
		await dialog.locator("#abTypes [data-ab-type='diff']").click();
	});
	const blocks = page.locator("#sections [data-block]");
	await test.step("upload a 2-file patch and confirm the paste field rejects text", async () => {
		const dialog = page.locator("dialog#abDialog");
		await dialog.locator('[data-ab="diffFile"]').setInputFiles({
			name: "net.patch",
			mimeType: "text/plain",
			buffer: Buffer.from(PATCH),
		});
		await expect(dialog.locator('[data-ab="content"]')).toBeDisabled();
		await expect(dialog.locator('[data-ab="content"]')).toHaveValue("");
	});
	await test.step("uncheck the second file and add only the first", async () => {
		const dialog = page.locator("dialog#abDialog");
		await page.locator("#abDiffPreview .note").nth(1).locator("input").uncheck();
		const before = await blocks.count();
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
		await expect(blocks).toHaveCount(before + 1);
	});
	await test.step("the added block carries the checked file's name", async () => {
		await expect.poll(async () => {
			const titles = await page.locator("#sections [data-block] [data-btitle]").evaluateAll((els) =>
				els.map((el) => el.value)
			);
			return titles.filter((value) => value === "eth.c").length;
		}).toBe(1);
	});
});

test("switching away from diff clears the staged preview and re-enables the content field", async ({ page }) => {
	await test.step("open the editor and the add-block dialog, then stage a diff file", async () => {
		await page.goto("/");
		const dialog = await openAddDialog(page, page.locator("#sections .section").first());
		await dialog.locator("#abTypes [data-ab-type='diff']").click();
		await dialog.locator('[data-ab="diffFile"]').setInputFiles({
			name: "net.patch",
			mimeType: "text/plain",
			buffer: Buffer.from(PATCH),
		});
		await expect(page.locator("#abDiffPreview .note")).toHaveCount(2);
	});
	await test.step("switch to the text type and expect the diff leftovers to clear", async () => {
		const dialog = page.locator("dialog#abDialog");
		await dialog.locator("#abTypes [data-ab-type='text']").click();
		await expect(page.locator("#abDiffPreview")).toBeHidden();
		await expect(page.locator("#abDiffPreview")).toBeEmpty();
		await expect(dialog.locator('[data-ab="content"]')).toBeEnabled();
	});
	await test.step("returning to diff also starts clean: no leftover preview", async () => {
		const dialog = page.locator("dialog#abDialog");
		await dialog.locator("#abTypes [data-ab-type='diff']").click();
		await expect(page.locator("#abDiffPreview .note")).toHaveCount(0);
		await expect(dialog.locator('[data-ab="content"]')).toBeEnabled();
		await dialog.locator("#abCancel").click();
		await expect(dialog).toBeHidden();
	});
});

test("pasting diff text with no file creates a diff block", async ({ page }) => {
	await test.step("open the editor and the add-block dialog", async () => {
		await page.goto("/");
		const dialog = await openAddDialog(page, page.locator("#sections .section").first());
		await dialog.locator("#abTypes [data-ab-type='diff']").click();
	});
	const blocks = page.locator("#sections [data-block]");
	await test.step("paste diff text (no file staged) and submit", async () => {
		const dialog = page.locator("dialog#abDialog");
		await expect(dialog.locator('[data-ab="content"]')).toBeEnabled();
		await dialog.locator('[data-ab="content"]').fill("@@ -0,0 +1,2 @@\n+int pasted;");
		const before = await blocks.count();
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
		await expect(blocks).toHaveCount(before + 1);
	});
	await test.step("the new block is a diff-typed block", async () => {
		await expect(blocks.first().locator("[data-btype]")).toHaveValue("diff");
	});
});
