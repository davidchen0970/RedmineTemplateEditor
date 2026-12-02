import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { dialogBodyInput, openAddBlock, typeBody } from "../body-picker.js";

// The "?" that sits in the body/language picker's row, on the add-block dialog and on every block
// card. It replaced the per-type "?" that pointed at the nine-card grid: the picker is one field
// now, so the question is "explain the body I am looking at", plus a way to read about the others.
//
// Two things these steps check that the jsdom tests cannot: that the dialog actually paints on top
// of the one that opened it, and that focus lands back on the "?" a keyboard user pressed.
const help = (page) => page.locator("dialog#blockHelpDialog");

async function openAddBlockDialog(page) {
	const dialog = await openAddBlock(page);
	// The entrance animation scales the dialog; measure and click after it settles.
	await page.waitForFunction(() => document.querySelector("dialog#abDialog").getAnimations().every((a) => a.playState === "finished"));
	return dialog;
}

test("the dialog's ? explains the body in the field, and offers the rest", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlockDialog(page));
	const button = dialog.locator("[data-body-help]");

	await test.step("the ? is named after what the field holds", async () => {
		await expect(button).toBeVisible();
		expect(await button.getAttribute("aria-label")).toContain(await dialog.locator("#abBody").inputValue());
	});

	await test.step("it follows the choice", async () => {
		await typeBody(dialogBodyInput(dialog), "python");
		expect(await button.getAttribute("aria-label")).toContain("python");
		await button.click();
		await expect(help(page)).toBeVisible();
		await expect(help(page).locator(".dialog-head")).toContainText("python");
		await expect(help(page).locator(".block-help-why")).not.toBeEmpty();
		expect(await help(page).locator(".block-help-field").count()).toBeGreaterThan(2);
	});

	await test.step("the example is the outputer's real answer", async () => {
		// Not a quoted string someone typed: this is what a python code block turns into today.
		await expect(help(page).locator(".block-help-output")).toContainText('<pre><code class="python">');
	});

	await test.step("the other bodies are one click away inside it", async () => {
		const chips = help(page).locator(".block-help-body");
		await expect(chips).toHaveCount(7);
		await help(page).locator('[data-body-help-type="mermaid"]').click();
		// A frame, not the {{mermaid macro: a Redmine without that plugin printed the whole block as
		// text, which is the reason this form exists.
		await expect(help(page).locator(".block-help-output")).toContainText('<pre><code class="mermaid">');
		await expect(help(page).locator('[data-body-help-type="mermaid"]')).toHaveAttribute("aria-pressed", "true");
		await expect(help(page).locator('[data-body-help-type="implementation"]')).toHaveAttribute("aria-pressed", "false");
	});

	// The Textile box alone answered a question the reader cannot check without seeing the result.
	await test.step("the example is shown rendered, with the preview panel's own look", async () => {
		await help(page).locator('[data-body-help-type="implementation"]').click();
		const preview = help(page).locator('[data-role="preview"]');
		expect(await preview.evaluate((el) => el.className)).toContain("redmine-preview");
		// Painted, not just present: sections and dialogs both hide their bodies until opened.
		expect(await preview.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(40);
		// The annotation arrives as a closed disclosure, exactly as the preview panel renders it, so the
		// first code frame on the page is hidden until the reader opens it. The body's own frame is not.
		await expect(preview.locator("pre code").last()).toBeVisible();
		const summary = preview.locator("details summary");
		await expect(summary).toBeVisible();
		await summary.click();
		await expect(preview.locator("pre code").first()).toBeVisible();
	});

	// The sample borrows .redmine-preview, which is the right-hand panel's class and carries that panel's
	// geometry too (width: calc(100% - 36px)). Borrow the typography without neutralising the geometry
	// and the two stacked boxes stop sharing an edge, with 36px of blank beside the sample.
	await test.step("the two output boxes share an edge, and the dialog is wide enough to read code in", async () => {
		const geometry = await page.evaluate(() => {
			const edge = (sel) => {
				const r = document.querySelector(sel).getBoundingClientRect();
				return [Math.round(r.left), Math.round(r.right)];
			};
			return {
				preview: edge('#blockHelpDialog [data-role="preview"]'),
				source: edge("#blockHelpDialog .block-help-output"),
				dialog: Math.round(document.getElementById("blockHelpDialog").getBoundingClientRect().width),
				code: Math.round(document.querySelector('#blockHelpDialog [data-role="preview"] pre').getBoundingClientRect().width),
			};
		});
		expect(geometry.preview, "預覽框與 Textile 框必須左右對齊").toEqual(geometry.source);
		expect(geometry.dialog, "說明對話框不該沿用新增表单的 420px").toBeGreaterThanOrEqual(640);
	});

	// sol-uart-routing.png is served from the app's root, so this is the loaded case: the reader sees the
	// picture itself. Replacing it with a label before the browser had tried is how a working image used
	// to disappear from this very box.
	await test.step("a sample image that does exist renders as that picture", async () => {
		await help(page).locator('[data-body-help-type="image"]').click();
		const image = help(page).locator('[data-role="preview"] img.preview-image');
		await expect(image).toBeVisible();
		expect(await image.evaluate((el) => el.naturalWidth), "載入成功就該看到圖").toBeGreaterThan(0);
		await expect(help(page).locator(".preview-image-pick-hint")).toHaveCount(0, "沒有失敗就不該有提示");
	});

	await test.step("closing it changes nothing about the block being added", async () => {
		await help(page).locator('[data-role="close"]').click();
		await expect(help(page)).toBeHidden();
		await expect(dialog).toBeVisible();
		await expect(dialog.locator("#abBody")).toHaveValue("python", "reading help is not the same as picking a body");
		await expect(button).toBeFocused();
	});
});

test("a card's ? explains that block's body", async ({ page }) => {
	await test.step("add a code block", async () => {
		const opened = await openAddBlockDialog(page);
		await opened.locator("#abTitle").fill("api.c");
		await opened.locator("#abMain textarea").fill("int x;");
		await opened.locator("#abForm button[type=submit]").click();
		await expect(opened).toBeHidden();
	});

	await test.step("open the ? on the card", async () => {
		const section = page.locator("#sections .section").first();
		await section.locator(".section-title-btn").first().click();
		const card = page.locator("#sections [data-block]").first();
		const toggle = card.locator("[data-block-toggle]");
		// A newly added block is already open; clicking its summary again would close it and hide
		// the ? with it.
		if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
		const button = card.locator("[data-body-help]");
		await expect(button).toHaveCount(1, "one ? per card, in the picker's row");
		expect(await button.getAttribute("aria-label")).toContain(await card.locator("[data-btype]").inputValue());
		await button.click();
		await expect(help(page)).toBeVisible();
	});

	// The box, not the word in its heading: that heading is a label and follows the interface language,
	// which this spec never sets -- asserting one language's wording here would only pin the browser's.
	await test.step("its example shows the annotation box that body carries", async () => {
		await expect(help(page).locator(".block-help-output")).toContainText("{{collapse(");
		await help(page).locator('[data-role="close"]').click();
		await expect(help(page)).toBeHidden();
	});
});

// Neither answer box gets its own scrollbar. The dialog already scrolls, and a nested one hides part of
// the very thing the section exists to show -- the Textile box used to be capped at 220px, which meant
// scrolling inside a box to read the answer to "what does it output". Walked over every body because
// the samples differ in length, and the cap that never bound is exactly the kind that binds later.
test("neither output box needs its own scrolling", async ({ page }) => {
	await test.step("open the ? from the add-block dialog", async () => {
		const dialog = await openAddBlockDialog(page);
		await dialog.locator("#abMain textarea").fill("int demo(void) {\n\treturn sol_start(ttyS0);\n}");
		await dialog.locator("[data-body-help]").click();
		await page.waitForFunction(() => document.querySelector("dialog#blockHelpDialog").getAnimations().every((a) => a.playState === "finished"));
	});

	for (const body of ["none", "image", "mermaid", "command", "diff", "log", "implementation"]) {
		await test.step(`the ${body} sample fits without inner scrolling`, async () => {
			await help(page).locator(`[data-body-help-type="${body}"]`).click();
			const overflow = await page.evaluate(() => {
				const extra = (sel) => {
					const el = document.querySelector(sel);
					if (!el) throw new Error(`找不到 ${sel}`);
					return el.scrollHeight - el.clientHeight;
				};
				return {
					preview: extra("#blockHelpDialog [data-role=\"preview\"]"),
					output: extra("#blockHelpDialog .block-help-output"),
				};
			});
			expect(overflow.preview, `${body}: 預覽框不該有自己的捲動`).toBeLessThanOrEqual(1);
			expect(overflow.output, `${body}: Textile 框不該有自己的捲動`).toBeLessThanOrEqual(1);
		});
	}

	await test.step("the dialog itself still scrolls when the article is long", async () => {
		const room = await page.evaluate(() => {
			const el = document.querySelector("#blockHelpDialog .dialog-body");
			return { scroll: el.scrollHeight, view: el.clientHeight };
		});
		expect(room.scroll, "外層該接手多出來的內容").toBeGreaterThan(room.view);
	});
});

// The other half of the same mechanism. A name in a note is a Redmine attachment, and this browser
// usually cannot fetch it: the note is written before the picture is uploaded. The dialog then offers
// the recovery the preview panel already had -- in words, in the box where the picture belongs -- and
// taking it puts the picture in without closing the dialog.
//
// Its own test with the route installed before the first render: a cold context is not enough, because
// the test above fetches the same name and a warm memory cache would answer before the abort could.
test("a sample picture that cannot load asks for one, and takes it", async ({ page }) => {
	await page.route("**/sol-uart-routing.png", (route) => route.abort());

	await test.step("open the ? on the image body", async () => {
		const dialog = await openAddBlockDialog(page);
		await dialog.locator("[data-body-help]").click();
		await page.waitForFunction(() => document.querySelector("dialog#blockHelpDialog").getAnimations().every((a) => a.playState === "finished"));
		await help(page).locator('[data-body-help-type="image"]').click();
	});

	await test.step("the missing picture says so, in the box it belongs to", async () => {
		const hint = help(page).locator(".preview-image-pick-hint");
		await expect(hint).toBeVisible();
		expect((await hint.textContent()).trim().length, "看得懂的字，不是破圖圖示").toBeGreaterThan(6);
		await expect(help(page).locator('[data-role="preview"] img.preview-image')).toHaveClass(/preview-image-pick/);
	});

	await test.step("picking a file puts the picture in, in place", async () => {
		const chooser = page.waitForEvent("filechooser");
		await help(page).locator(".preview-image-pick-hint").click();
		await (await chooser).setFiles({
			name: "board.png",
			mimeType: "image/png",
			buffer: readFileSync("sol-uart-routing.png"),
		});
		const image = help(page).locator('[data-role="preview"] img.preview-image[src^="data:"]');
		await expect(image).toBeVisible();
		expect(await image.evaluate((el) => el.naturalWidth), "重新渲染後是真的圖").toBeGreaterThan(0);
		await expect(help(page).locator(".preview-image-pick-hint"), "提示該跟著消失").toHaveCount(0);
	});

	expect(await help(page).isVisible(), "換圖不该把說明關掉").toBe(true);
});
