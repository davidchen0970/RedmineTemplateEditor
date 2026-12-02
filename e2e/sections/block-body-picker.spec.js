import { test, expect } from "@playwright/test";
import { bodyList, cardBodyInput, dialogBodyInput, openAddBlock, openBodyList, pickBody, typeBody } from "../body-picker.js";

// The single body/language picker and the four parts around it. Conventions from
// e2e/README.md: seed through [data-more] → [data-add] (shared as openAddBlock), and text-match
// #out only with toHaveValue (it is a readonly textarea). The picker accepts the non-language
// bodies' labels in any bundled locale, so 「只有文字」 works whichever language the app booted in.

// The list opens with the app's pop-in animation, which scales it; measure it once settled.
async function settled(page, selector) {
	await page.waitForFunction((target) => {
		const el = document.querySelector(target);
		return el && el.getAnimations().every((animation) => animation.playState === "finished");
	}, selector);
}

async function submit(dialog) {
	await dialog.locator("#abForm button[type=submit]").click();
	await expect(dialog).toBeHidden();
}

async function enableFirstSection(page) {
	await page.locator("#sections .section").first().locator("[data-se]").first().check();
}

test("one field picks the body: a language the list has never heard of still works", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("type dts and add the block", async () => {
		await typeBody(dialogBodyInput(dialog), "dts");
		await dialog.locator("#abTitle").fill("aspeed-bmc.dts");
		await dialog.locator("#abMain textarea").fill('&uart4 { status = "okay"; };');
		await submit(dialog);
	});

	await test.step("expect a code box tagged with the typed language", async () => {
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/# aspeed-bmc\.dts[\s\S]*<pre><code class="dts">/);
	});
});

// The picker used to be a <datalist>, whose popup was drawn by the browser: in the dialog it landed
// at the top-left corner of the viewport instead of under the field, and it filtered by the value
// already in the field so a field holding "c" appeared to offer only c and cpp.
test("the list belongs to its field: inside the dialog, under the field, showing everything", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("open the list", async () => {
		await openBodyList(page, dialog);
		await expect(dialog.locator("#abBody")).toHaveAttribute("aria-expanded", "true");
	});

	const list = bodyList(page);

	await test.step("expect every choice, not the ones matching what is typed", async () => {
		// The three bodies that are not languages are translated words, and which language the app
		// boots in depends on the browser, so what is asserted here is the shape of the list; the
		// wording of each row is checked in jsdom, where the dictionary is reachable.
		const offered = await list.locator(".combo-value").allInnerTexts();
		for (const language of ["c", "cpp", "python", "shell", "diff", "log", "json", "yaml"]) {
			expect(offered).toContain(language);
		}
		const groups = list.locator('[role="group"]');
		await expect(groups).toHaveCount(2);
		const sizes = await Promise.all((await groups.all()).map(async (group) => (await group.locator(".combo-option").count())));
		expect(sizes, "three bodies that have no language, then the suggested languages").toEqual([3, 8]);
	});

	await test.step("expect it drawn under the field, inside the dialog", async () => {
		await settled(page, ".body-combo");
		const box = await list.boundingBox();
		const field = await dialog.locator("#abBody").boundingBox();
		const frame = await dialog.boundingBox();
		expect(box.y, "below the field rather than at the viewport origin").toBeGreaterThan(field.y);
		expect(box.x, "inside the dialog's left edge").toBeGreaterThanOrEqual(frame.x - 1);
		expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
		expect(box.y + box.height, "and none of it hanging out of the dialog").toBeLessThanOrEqual(frame.y + frame.height + 1);
	});

	await test.step("typing narrows it and offers the word as a language", async () => {
		await dialog.locator("#abBody").fill("");
		await dialog.locator("#abBody").pressSequentially("dts");
		await expect(list.locator(".combo-option")).toHaveCount(1);
		await expect(list.locator(".combo-value")).toContainText("dts");
	});

	await test.step("Escape closes the list and keeps the dialog", async () => {
		await page.keyboard.press("Escape");
		await expect(list).toBeHidden();
		await expect(dialog).toBeVisible();
		await expect(dialog.locator("#abBody")).toHaveValue("dts", "the word is still there to carry on with");
	});

	await test.step("picking a row fills the field without adding the block", async () => {
		await pickBody(page, dialog, "python");
		await expect(dialog.locator("#abBody")).toHaveValue("python");
		await expect(dialog).toBeVisible();
		await dialog.locator("#abMain textarea").fill("print(1)");
		await submit(dialog);
	});

	await test.step("expect the picked language in the output", async () => {
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="python">\nprint\(1\)/);
	});
});

test("the same field switches to a body of its own", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("pick shell", async () => {
		await typeBody(dialogBodyInput(dialog), "shell");
		await expect(dialog.locator("#abTitle")).not.toHaveValue("api.c");
	});

	await test.step("add it and expect a shell box with no annotation", async () => {
		await dialog.locator("#abMain textarea").fill("systemctl status obmc-console@ttyS0.service");
		await submit(dialog);
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="shell">\nsystemctl status/);
		// structural: a command body has no annotation field, so no box whatever the labels say
		await expect(page.locator("#out")).not.toHaveValue(/\{\{collapse\(/);
	});
});

test("changing the language on an existing block re-tags its code box", async ({ page }) => {
	await test.step("open the add-block dialog and add a code block with an annotation", async () => {
		const dialog = await openAddBlock(page);
		await dialog.locator("#abTitle").fill("api.c");
		await dialog.locator("#abMain textarea").fill("int x;");
		await dialog.locator("#abExtraWrap").locator("summary").click();
		await dialog.locator('[data-ab="workPathTitle"]').fill("build dir");
		await dialog.locator('[data-ab="workPath"]').fill("/home/work/build");
		await submit(dialog);
	});

	await test.step("pick cpp from the card's own list", async () => {
		const block = page.locator("#sections [data-block]").first();
		await expect(cardBodyInput(block)).toHaveValue("c");
		await openBodyList(page, block);
		// On a card there is no dialog to host it, so this is the same list hung off the page.
		await expect(page.locator("body > .body-combo")).toBeVisible();
		await bodyList(page).locator(".combo-option")
			.filter({ has: page.locator('.combo-value:text-is("cpp")') })
			.click();
	});

	await test.step("expect the new tag with its annotation still attached", async () => {
		await expect(page.locator("#sections [data-block]").first().locator("[data-btype]")).toHaveValue("cpp");
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="cpp">\nint x;/);
		await expect(page.locator("#out")).toHaveValue(/\{\{collapse\(build dir\)/);
	});
});

// The bug this pins, at the size it was reported: the dialog's entrance animation kept its
// animation-fill transform, which makes an element the containing block for position:fixed
// descendants — so the list, placed by viewport coordinates, was offset by the dialog's own origin,
// hung out past its right edge, and the dialog grew a horizontal scrollbar that slid the fields
// partly off screen.
test("a narrow window holds the list inside the dialog instead of scrolling sideways", async ({ page }) => {
	await page.setViewportSize({ width: 586, height: 900 });
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("open the list", async () => {
		await openBodyList(page, dialog);
		await settled(page, ".body-combo");
	});

	await test.step("expect the dialog not to scroll sideways", async () => {
		const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
		expect(overflow, "no horizontal scrollbar appeared").toBeLessThanOrEqual(0);
	});

	await test.step("expect the whole list inside the dialog", async () => {
		const box = await bodyList(page).boundingBox();
		const frame = await dialog.boundingBox();
		expect(box.x).toBeGreaterThanOrEqual(frame.x - 1);
		expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
		expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
	});
});

// The bug this pins: the ▾ is a button, so pressing it moves focus, and losing focus is what
// commits and closes the field's list. Closing happened first, the click handler then saw a closed
// list and opened it again — the toggle could open the list but never shut it. jsdom cannot show
// this at all (a dispatched click does not move focus), which is why it survived the unit tests.
test("the toggle closes the list it just opened", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));
	const list = bodyList(page);

	await test.step("open it with ▾", async () => {
		await dialog.locator(".combo-toggle").click();
		await expect(list).toBeVisible();
	});

	await test.step("press ▾ again", async () => {
		await dialog.locator(".combo-toggle").click();
		await expect(list).toBeHidden();
		await expect(dialog.locator("#abBody")).toHaveAttribute("aria-expanded", "false");
	});

	await test.step("and it opens a third time", async () => {
		await dialog.locator(".combo-toggle").click();
		await expect(list).toBeVisible();
	});

	await test.step("clicking outside the list closes it", async () => {
		// The dialog's title field is under the list — that is what a dropdown does — so click the
		// head, which is outside it and above it.
		await dialog.locator(".dialog-head").click();
		await expect(list).toBeHidden();
		await expect(dialog).toBeVisible();
	});
});

// The annotation is a collapse box, and a box closed by the first }} it meets cannot hold another.
// It is the text that decides, so this walks the switch through typing rather than through a tick.
test("a code body cannot be folded while its annotation has text", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog on a code body", () => openAddBlock(page));
	await dialog.locator("#abExtraWrap").locator("summary").click();
	const annotation = dialog.locator('[data-ab="workPath"]');

	await test.step("expect the fold switch while the annotation is empty", async () => {
		await expect(dialog.locator("#abFoldWrap")).toBeVisible();
	});

	await test.step("type an annotation: the fold goes", async () => {
		await annotation.fill("/home/work/build");
		await expect(dialog.locator("#abFoldWrap")).toBeHidden();
	});

	await test.step("spaces are not text: it comes back", async () => {
		await annotation.fill("   ");
		await expect(dialog.locator("#abFoldWrap")).toBeVisible();
	});

	await test.step("and an added block with an annotation carries no fold", async () => {
		await annotation.fill("/home/work/build");
		await dialog.locator("#abMain textarea").fill("int x;");
		await submit(dialog);
		const block = page.locator("#sections [data-block]").first();
		await expect(block.locator("[data-b-fold]")).toBeDisabled();
	});
});

test("the parts reach the output around the body", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("write a lead-in, a body and a closing paragraph, folded", async () => {
		await typeBody(dialogBodyInput(dialog), "log");
		await dialog.locator("#abTitle").fill("重試前");
		await dialog.locator("#abIntroWrap").locator("summary").click();
		await dialog.locator("#abIntro").fill("先確認服務在跑");
		await dialog.locator("#abMain textarea").fill("obmc-console[412]: client connected");
		await dialog.locator("#abFold").check();
		await dialog.locator("#abOutroWrap").locator("summary").click();
		await dialog.locator("#abOutro").fill("回程超過 3 秒就回頭看 UART");
		await submit(dialog);
	});

	await test.step("expect the four parts in order", async () => {
		await enableFirstSection(page);
		// The outputer keeps the code box closed up against its content (generator.js's
		// pre/code workaround), so the body's last line and </code></pre> share a line.
		await expect(page.locator("#out")).toHaveValue(
			/# 重試前\n先確認服務在跑\n \{\{collapse\(重試前\)\n <pre><code class="log">\nobmc-console\[412\]: client connected<\/code><\/pre>\n\}\}\n回程超過 3 秒就回頭看 UART/,
		);
	});

	await test.step("expect the folded block flagged on its card", async () => {
		await expect(page.locator("#sections [data-block]").first().locator(".block-fold-label")).toBeVisible();
	});
});
