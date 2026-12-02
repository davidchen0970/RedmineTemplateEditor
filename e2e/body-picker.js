// Shared steps for the body/language picker (the add-block dialog's #abBody and a block
// card's [data-btype]).
//
// Why a module rather than a copy in each spec: the picker commits on "change", which a
// browser only fires when someone actually edits the field and then leaves it. Every spec
// would otherwise have to rediscover that detail, so it lives here once.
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
