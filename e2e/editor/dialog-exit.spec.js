import { test, expect } from "@playwright/test";
import { openAddBlock } from "../body-picker.js";

const ENTRANCE = "mo-pop";
const BACKDROP_ENTRANCE = "mo-fade";
const EXIT = "mo-pop-out";
const BACKDROP_EXIT = "mo-fade-out";

const NOTES_TOGGLE = '[data-header-action-group="notes"] .header-action-group-toggle';
const MORE_TOGGLE = '[data-header-action-group="more"] .header-action-group-toggle';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		try {
			localStorage.setItem("redmine.locale", "zh");
		} catch {
		}
	});
	await page.addInitScript(() => {
		window.__animations = [];
		document.addEventListener(
			"animationstart",
			(event) => {
				if (event.target instanceof HTMLDialogElement) window.__animations.push(event.animationName);
			},
			true,
		);
	});
});

const animationsOnPage = (page) => page.evaluate(() => window.__animations);

async function popIn(page) {
	await expect
		.poll(() => animationsOnPage(page), { message: "the dialog has to have started arriving before it can leave" })
		.toContain(ENTRANCE);
	await expect.poll(() => animationsOnPage(page)).toContain(BACKDROP_ENTRANCE);
}

async function expectAnimatedExit(page, dialog) {
	await test.step("expect the exit keyframes to run before the dialog goes away", async () => {
		await expect.poll(() => animationsOnPage(page)).toContain(EXIT);
		await expect.poll(() => animationsOnPage(page)).toContain(BACKDROP_EXIT);
	});
	await test.step("expect the dialog to be gone once they are over", async () => {
		await expect(dialog).toBeHidden();
		await expect(dialog).not.toHaveClass(/closing/, "the class comes back off, so the next opening animates in");
	});
	await test.step("expect it left the way it arrived", async () => {
		const seen = await animationsOnPage(page);
		expect(seen, "the dialog popped in as well as out").toContain(ENTRANCE);
		expect(seen, "and its backdrop faded in as well as out").toContain(BACKDROP_ENTRANCE);
		expect(seen.indexOf(ENTRANCE), "the entrance first, the exit after it").toBeLessThan(seen.indexOf(EXIT));
	});
}

test("a dialog closed by its cancel button leaves with an animation", async ({ page }) => {
	await test.step("open the editor and the new-document dialog", async () => {
		await page.goto("/");
		await page.locator(NOTES_TOGGLE).click();
		await page.click("#storageNew");
		await expect(page.locator("dialog#ndDialog")).toBeVisible();
		await popIn(page);
	});
	await test.step("cancel it", () => page.click("#ndCancel"));
	await expectAnimatedExit(page, page.locator("dialog#ndDialog"));
});

test("creating the document animates the dialog out on the way to the editor", async ({ page }) => {
	await test.step("open the new-document dialog", async () => {
		await page.goto("/");
		await page.locator(NOTES_TOGGLE).click();
		await page.click("#storageNew");
		await expect(page.locator("dialog#ndDialog")).toBeVisible();
		await popIn(page);
	});
	await test.step("confirm it", () => page.click("#ndConfirm"));
	await expectAnimatedExit(page, page.locator("dialog#ndDialog"));
});

test("Escape plays the same exit as the buttons do", async ({ page }) => {
	const dialog = page.locator("dialog#ndDialog");
	await test.step("open the new-document dialog with the caret in it", async () => {
		await page.goto("/");
		await page.locator(NOTES_TOGGLE).click();
		await page.click("#storageNew");
		await dialog.locator("#ndName").click();
		await popIn(page);
	});
	await test.step("press Escape", () => page.keyboard.press("Escape"));
	await expectAnimatedExit(page, dialog);
});

test("a dialog dismissed on its backdrop animates out too", async ({ page }) => {
	const dialog = page.locator("dialog#abDialog");
	await test.step("open the add-block dialog and let it finish arriving", async () => {
		await openAddBlock(page);
		await popIn(page);
	});
	await test.step("click the backdrop beside it", async () => {
		await page.mouse.click(4, 4);
	});
	await expectAnimatedExit(page, dialog);
});

test("a dialog closed by submitting its form animates out as well", async ({ page }) => {
	const dialog = page.locator("dialog.settings-dialog");
	await test.step("open the settings dialog", async () => {
		await page.goto("/");
		await page.locator(MORE_TOGGLE).click();
		await page.click("#settingsOpen");
		await expect(dialog).toBeVisible();
		await popIn(page);
	});
	await test.step("press its close button, which submits a method=dialog form", async () => {
		await dialog.locator(".dialog-actions button").click();
	});
	await expectAnimatedExit(page, dialog);
});
