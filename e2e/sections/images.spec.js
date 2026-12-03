import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { dialogBodyInput, typeBody } from "../body-picker.js";

function seedImageBlock(page, section, marker) {
	return (async () => {
		await section.locator("[data-more-toggle]").first().click();
		await section.locator("[data-more]").first().locator("[data-add]").click();
		const dialog = page.locator("dialog#abDialog");
		await expect(dialog).toBeVisible();
		await typeBody(dialogBodyInput(dialog), "只有文字");
		await dialog.locator("#abMain textarea").fill(marker);
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
		await page.locator("#sections .section").first().locator("[data-se]").first().check();
	})();
}

test("image drop writes an image marker into the block content", async ({ page }) => {
	const imageName = `e2e-drop-${Date.now()}.png`;
	await test.step("open the editor and seed an empty prose block", async () => {
		await page.goto("/");
		await seedImageBlock(page, page.locator("#sections .section").first(), "");
	});
	await test.step("drop an image file onto the block content", async () => {
		const target = page.locator("#sections [data-cont-index]").first();
		await expect(target).toBeVisible();
		const base64 = readFileSync("sol-uart-routing.png").toString("base64");
		await target.evaluate((el, { data, name }) => {
			const dt = new DataTransfer();
			const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
			dt.items.add(new File([bytes], name, { type: "image/png" }));
			const drop = new Event("drop", { bubbles: true, cancelable: true });
			Object.defineProperty(drop, "dataTransfer", { value: dt });
			el.dispatchEvent(drop);
		}, { data: base64, name: imageName });
	});
	await test.step("the Textile output echoes the image marker", async () => {
		await expect(page.locator("#out")).toHaveValue(new RegExp(`!${imageName}!(?!\\S)`));
	});
	await test.step("preview view surfaces the registered image", async () => {
		await page.click("#previewbtn");
		const image = page.locator("#preview img.preview-image");
		await expect(image).toBeVisible();
		expect(await image.evaluate((el) => el.naturalWidth), "the dropped file decodes as an image").toBeGreaterThan(0);
		await expect(page.locator("#preview .preview-image-pick-hint")).toHaveCount(0);
	});
});

test("broken images open the image-replace picker", async ({ page }) => {
	const brokenName = `e2e-broken-${Date.now()}.png`;
	await test.step("seed a prose block holding a missing image", async () => {
		await page.goto("/");
		await seedImageBlock(page, page.locator("#sections .section").first(), `!${brokenName}!`);
	});
	await test.step("switch to preview and wait for the broken image", async () => {
		await page.click("#previewbtn");
		const img = page.locator("#preview img.preview-image");
		await expect(img).toBeVisible();
		await expect(img).toHaveClass(/preview-image-pick/);
		const hint = page.locator("#preview .preview-image-pick-hint");
		await expect(hint).toBeVisible();
		expect((await hint.textContent()).trim().length).toBeGreaterThan(6);
	});
	await test.step("click the image, pick a replacement, and re-confirm", async () => {
		const img = page.locator("#preview img.preview-image");
		const chooserPromise = page.waitForEvent("filechooser");
		await img.click();
		const chooser = await chooserPromise;
		await chooser.setFiles({
			name: "replacement.png",
			mimeType: "image/png",
			buffer: readFileSync("sol-uart-routing.png"),
		});
	});
	await test.step("the image marker survives the replacement", async () => {
		await expect(page.locator("#out")).toHaveValue(new RegExp(`!${brokenName}!`));
		const img = page.locator("#preview img.preview-image");
		await expect(img).toBeVisible();
		expect(await img.evaluate((el) => el.naturalWidth), "the replacement is a real image").toBeGreaterThan(0);
		await expect(page.locator("#preview .preview-image-pick-hint"), "the hint disappears along with the image").toHaveCount(0);
	});
});
