import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { dialogBodyInput, openAddBlock, typeBody } from "../body-picker.js";

const help = (page) => page.locator("dialog#blockHelpDialog");

async function openAddBlockDialog(page) {
	const dialog = await openAddBlock(page);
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
		await expect(help(page).locator(".block-help-output")).toContainText('<pre><code class="python">');
	});

	await test.step("the other bodies are one click away inside it", async () => {
		const chips = help(page).locator(".block-help-body");
		await expect(chips).toHaveCount(7);
		await help(page).locator('[data-body-help-type="mermaid"]').click();
		await expect(help(page).locator(".block-help-output")).toContainText('<pre><code class="mermaid">');
		await expect(help(page).locator('[data-body-help-type="mermaid"]')).toHaveAttribute("aria-pressed", "true");
		await expect(help(page).locator('[data-body-help-type="implementation"]')).toHaveAttribute("aria-pressed", "false");
	});

	await test.step("the example is shown rendered, with the preview panel's own look", async () => {
		await help(page).locator('[data-body-help-type="implementation"]').click();
		const preview = help(page).locator('[data-role="preview"]');
		expect(await preview.evaluate((el) => el.className)).toContain("redmine-preview");
		expect(await preview.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(40);
		await expect(preview.locator("pre code").last()).toBeVisible();
		const summary = preview.locator("details summary");
		await expect(summary).toBeVisible();
		await summary.click();
		await expect(preview.locator("pre code").first()).toBeVisible();
	});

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
		expect(geometry.preview, "the preview and the Textile box must line up").toEqual(geometry.source);
		expect(geometry.dialog, "the help dialog must not inherit the 420px of the add form").toBeGreaterThanOrEqual(640);
	});

	await test.step("a sample image that does exist renders as that picture", async () => {
		await help(page).locator('[data-body-help-type="image"]').click();
		const image = help(page).locator('[data-role="preview"] img.preview-image');
		await expect(image).toBeVisible();
		expect(await image.evaluate((el) => el.naturalWidth), "a successful load shows the diagram").toBeGreaterThan(0);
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
		if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
		const button = card.locator("[data-body-help]");
		await expect(button).toHaveCount(1, "one ? per card, in the picker's row");
		expect(await button.getAttribute("aria-label")).toContain(await card.locator("[data-btype]").inputValue());
		await button.click();
		await expect(help(page)).toBeVisible();
	});

	await test.step("its example shows the annotation box that body carries", async () => {
		await expect(help(page).locator(".block-help-output")).toContainText("{{collapse(");
		await help(page).locator('[data-role="close"]').click();
		await expect(help(page)).toBeHidden();
	});
});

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
			expect(overflow.preview, `${body}: the preview box must not scroll on its own`).toBeLessThanOrEqual(1);
			expect(overflow.output, `${body}: the Textile box must not scroll on its own`).toBeLessThanOrEqual(1);
		});
	}

	await test.step("the dialog itself still scrolls when the article is long", async () => {
		const room = await page.evaluate(() => {
			const el = document.querySelector("#blockHelpDialog .dialog-body");
			return { scroll: el.scrollHeight, view: el.clientHeight };
		});
		expect(room.scroll, "the outer box takes the content that overflows").toBeGreaterThan(room.view);
	});
});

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
		expect((await hint.textContent()).trim().length, "readable words, not a broken-image icon").toBeGreaterThan(6);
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
		expect(await image.evaluate((el) => el.naturalWidth), "after a re-render it is a real image").toBeGreaterThan(0);
		await expect(help(page).locator(".preview-image-pick-hint"), "the hint goes away with it").toHaveCount(0);
	});

	expect(await help(page).isVisible(), "replacing the image must not close the help dialog").toBe(true);
});

test("the flowchart example is drawn, the way the document preview draws it", async ({ page }) => {
	test.setTimeout(60_000);

	await test.step("open the ? on the flowchart body", async () => {
		const dialog = await openAddBlockDialog(page);
		await dialog.locator("[data-body-help]").click();
		await page.waitForFunction(() => document.querySelector("dialog#blockHelpDialog").getAnimations().every((a) => a.playState === "finished"));
		await help(page).locator('[data-body-help-type="mermaid"]').click();
	});

	await test.step("the example draws into the dialog, so it is no longer source text", async () => {
		const preview = help(page).locator('[data-role="preview"]');
		await expect(preview.locator(".mermaid.mermaid-drawn svg")).toHaveCount(1, { timeout: 30_000 });
		const box = await preview.locator(".mermaid svg").boundingBox();
		expect(box.height, "a dialog drawn into a hidden box comes out at nothing").toBeGreaterThan(60);
		await expect(preview.locator(".mermaid").first()).not.toContainText("graph", "the source is gone once the picture is in");
		await expect(help(page).locator('[data-role="previewNote"]')).toBeHidden();
	});

	await test.step("an example carries no PNG export of its own", async () => {
		await expect(help(page).locator(".mermaid-download")).toHaveCount(0);
	});
});
