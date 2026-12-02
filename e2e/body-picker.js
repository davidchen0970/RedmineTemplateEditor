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
