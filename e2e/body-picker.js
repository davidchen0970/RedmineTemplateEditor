import { expect } from "@playwright/test";

export async function typeBody(picker, word) {
	await picker.fill(word);
	await picker.press("Tab");
}

export const dialogBodyInput = (dialog) => dialog.locator("#abBody");
export const cardBodyInput = (block) => block.locator("[data-btype]");

export const bodyList = (page) => page.locator(".body-combo");

export async function openBodyList(page, scope) {
	await scope.locator(".combo-toggle").click();
	await expect(bodyList(page)).toBeVisible();
	return bodyList(page);
}

export async function pickBody(page, scope, word) {
	const list = await openBodyList(page, scope);
	await list.locator(".combo-option")
		.filter({ has: page.locator(`.combo-value:text-is("${word}")`) })
		.click();
	await expect(list).toBeHidden();
}

async function settleSectionMenu(page) {
	const menu = page.locator("[data-more] .more-items:not([hidden])").first();
	await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => true));
	let last = null;
	await expect.poll(async () => {
		const box = await menu.boundingBox();
		const key = box ? `${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.height)}` : "none";
		const still = key === last;
		last = key;
		return still;
	}, { timeout: 5_000 }).toBe(true);
}

export async function settle(page, selector) {
	await page.locator(selector).first().evaluate((el) =>
		Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => true));
	let last = null;
	await expect.poll(async () => {
		const box = await page.locator(selector).first().boundingBox();
		const key = box ? `${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.height)}` : "none";
		const still = key === last;
		last = key;
		return still;
	}, { timeout: 5_000 }).toBe(true);
}

export async function openSectionBody(page, section) {
	const body = section.locator(".section-body");
	if ((await body.getAttribute("class") || "").includes("collapsed")) {
		await section.locator("[data-collapse-target]").first().click();
		await expect(body).not.toHaveClass(/collapsed/);
	}
	await expect(body).toBeVisible();
}

export async function openAddBlock(page) {
	await page.goto("/");
	const section = page.locator("#sections .section").first();
	await section.scrollIntoViewIfNeeded();
	await section.locator("[data-more-toggle]").first().click();
	await settleSectionMenu(page);

	await section.locator("[data-more]").first().locator("[data-add]").click();
	const dialog = page.locator("dialog#abDialog");
	await expect(dialog).toBeVisible();
	return dialog;
}
