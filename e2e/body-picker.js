// Shared steps for the body/language picker: the add-block dialog's #abBody and a block card's
// [data-btype], and the list that hangs off either of them.
//
// Why a module rather than a copy in each spec: the field commits on "change", which a browser only
// fires when it counts the value as user-edited and focus then leaves it; and the list is mounted
// wherever its field lives (in the dialog, or on the page for a card), so no spec should have to
// know which. Both details were learned the slow way and belong in one place.
import { expect } from "@playwright/test";

export async function typeBody(picker, word) {
	await picker.fill(word);
	// A real focus move is what commits the field. Playwright's blur() alone does not make
	// the browser count a programmatic value as a user edit, and dispatching "change" by hand
	// commits twice — the later focus move fires it again and the rebuilt fields swallow
	// whatever was typed after it.
	await picker.press("Tab");
}

export const dialogBodyInput = (dialog) => dialog.locator("#abBody");
export const cardBodyInput = (block) => block.locator("[data-btype]");

// The list, wherever the current field's copy of it ended up.
export const bodyList = (page) => page.locator(".body-combo");

export async function openBodyList(page, scope) {
	await scope.locator(".combo-toggle").click();
	await expect(bodyList(page)).toBeVisible();
	return bodyList(page);
}

// Choose a row by its exact wording. Returns after the list has closed, so a spec can go straight
// to filling the fields the pick may have rebuilt.
export async function pickBody(page, scope, word) {
	const list = await openBodyList(page, scope);
	await list.locator(".combo-option")
		.filter({ has: page.locator(`.combo-value:text-is("${word}")`) })
		.click();
	await expect(list).toBeHidden();
}

// Wait until the section's More menu has stopped moving. It is positioned by CSS inside its
// section and flips above its toggle when the bottom edge is close (main.js's anchorMoreItems), so
// the scroll Playwright performs to reach an item can itself move the item — and at a short
// viewport the button spends a frame under the sticky header, which reads as an intercepted click.
// Measured: at rest nothing overlaps it, so the fix is to wait for it to settle, not to force.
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

// Wait for an element to stop moving: its entrance animation and its open/close transition both
// shift its box, and Playwright refuses to click something that is not stable — a card opened a
// moment ago is the usual case.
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

// A section body carries its blocks, and a collapsed one clips them (20px, overflow:hidden,
// opacity:0), so anything that has to click inside a card has to open the section first. Clicking
// blindly would close an open one, hence the check.
export async function openSectionBody(page, section) {
	const body = section.locator(".section-body");
	if ((await body.getAttribute("class") || "").includes("collapsed")) {
		await section.locator("[data-collapse-target]").first().click();
		await expect(body).not.toHaveClass(/collapsed/);
	}
	await expect(body).toBeVisible();
}

// Open the add-block dialog the way a user reaches it: a section's 更多選單 → 新增區塊. Every spec
// that adds a block starts here, so the menu plumbing lives in one place.
export async function openAddBlock(page) {
	await page.goto("/");
	const section = page.locator("#sections .section").first();
	// Reach the section before opening its menu, so the flip is decided from where the click will
	// actually happen instead of changing its mind while the click is in flight.
	await section.scrollIntoViewIfNeeded();
	await section.locator("[data-more-toggle]").first().click();
	await settleSectionMenu(page);

	await section.locator("[data-more]").first().locator("[data-add]").click();
	const dialog = page.locator("dialog#abDialog");
	await expect(dialog).toBeVisible();
	return dialog;
}
