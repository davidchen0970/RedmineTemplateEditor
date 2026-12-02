import { test, expect } from "@playwright/test";
import { cardBodyInput, dialogBodyInput, typeBody } from "../body-picker.js";

// The single body/language picker and the four parts around it. Conventions from
// e2e/README.md: seed through [data-more] → [data-add], and text-match #out only with
// toHaveValue (it is a readonly textarea). The picker accepts the non-language bodies'
// labels in any bundled locale, so 「只有文字」 works whichever language the app booted in.
async function openAddBlock(page) {
	await page.goto("/");
	const section = page.locator("#sections .section").first();
	await section.locator("[data-more-toggle]").first().click();
	await section.locator("[data-more]").first().locator("[data-add]").click();
	const dialog = page.locator("dialog#abDialog");
	await expect(dialog).toBeVisible();
	return dialog;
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

	await test.step("expect the language suggestions", async () => {
		const offered = await page.locator("datalist#bodyChoiceList option").evaluateAll((options) => options.map((option) => option.value));
		for (const language of ["c", "cpp", "python", "shell", "diff", "log", "json", "yaml"]) {
			expect(offered).toContain(language);
		}
	});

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

test("the same field switches to a body of its own", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("pick shell", async () => {
		await typeBody(dialogBodyInput(dialog), "shell");
		await expect(dialog.locator("#abTitle")).not.toHaveValue("api.c");
	});

	await test.step("add it and expect a shell box, no working path", async () => {
		await dialog.locator("#abMain textarea").fill("systemctl status obmc-console@ttyS0.service");
		await submit(dialog);
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="shell">\nsystemctl status/);
		await expect(page.locator("#out")).not.toHaveValue(/collapse\(work path\)/);
	});
});

test("changing the language on an existing block re-tags its code box", async ({ page }) => {
	await test.step("open the add-block dialog and add a code block", async () => {
		const dialog = await openAddBlock(page);
		await dialog.locator("#abTitle").fill("api.c");
		await dialog.locator("#abMain textarea").fill("int x;");
		await submit(dialog);
	});

	await test.step("edit the block's body field", async () => {
		const block = page.locator("#sections [data-block]").first();
		await expect(cardBodyInput(block)).toHaveValue("c");
		await typeBody(cardBodyInput(block), "cpp");
	});

	await test.step("expect the new tag and the working path still attached", async () => {
		await expect(page.locator("#sections [data-block]").first().locator("[data-btype]")).toHaveValue("cpp");
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="cpp">\nint x;/);
		await expect(page.locator("#out")).toHaveValue(/collapse\(work path\)/);
	});
});

test("a code body cannot be folded while its working path shows", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog on a code body", () => openAddBlock(page));

	await test.step("expect no fold switch", async () => {
		await expect(dialog.locator("#abFoldWrap")).toBeHidden();
	});

	await test.step("hide the working path and the switch appears", async () => {
		await dialog.locator("#abExtraWrap").locator("summary").click();
		await dialog.locator('[data-ab="showWorkPath"]').uncheck();
		await expect(dialog.locator("#abFoldWrap")).toBeVisible();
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
