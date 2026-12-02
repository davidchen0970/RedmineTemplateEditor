import { test, expect } from "@playwright/test";

// This spec asserts zh toasts (已匯入 … / JSON 資料已匯入), so lock the locale to
// zh before the app boots. #langToggle sits in a hidden group; seed the preference
// instead of clicking it (see storage.spec.js for the same pattern).
test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		try {
			localStorage.setItem("redmine.locale", "zh");
		} catch {
			/* localStorage unavailable — navigator detection still applied */
		}
	});
});

test("patch import turns diff chunks into implementation blocks", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const patch = [
		"diff --git a/api.c b/api.c",
		"index 1111111..2222222 100644",
		"--- a/api.c",
		"+++ b/api.c",
		"@@ -0,0 +1,3 @@",
		"+int x;",
		"+return 0;",
		"",
	].join("\n");
	await test.step("feed the hidden patch input", async () => {
		await page.setInputFiles("#patchFile", {
			name: "ci.patch",
			mimeType: "text/plain",
			buffer: Buffer.from(patch),
		});
	});
	await test.step("expect an imported implementation block", async () => {
		await expect(page.locator("#toast")).toContainText("已匯入 1 個程式碼單元");
		await expect(page.locator("#sections")).toContainText("api.c");
	});
});

// The heading of the collapsed frame is the reader's word for what is inside it, and for an imported
// patch that is a path, not an annotation. It used to be one fixed English string whatever the note
// was written in, and the card then rewrote it on the first paint.
test("a patch import prints its frames with the path wording, and keeps it", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const patchText = [
		"diff --git a/src/core/sensor.c b/src/core/sensor.c",
		"index 1111111..2222222 100644",
		"--- a/src/core/sensor.c",
		"+++ b/src/core/sensor.c",
		"@@ -0,0 +1,2 @@",
		"+int s;",
		"",
	].join("\n");
	const card = page.locator("#sections [data-block]").first();
	const toggle = card.locator("[data-block-toggle]");
	await test.step("import the patch", async () => {
		await page.setInputFiles("#patchFile", {
			name: "ci.patch",
			mimeType: "text/plain",
			buffer: Buffer.from(patchText),
		});
		await expect(page.locator("#toast")).toContainText("已匯入 1 個程式碼單元");
	});
	await test.step("expect the path heading in the Textile", async () => {
		await expect(page.locator("#out")).toHaveValue(/\{\{collapse\(工作路徑\)/);
	});
	await test.step("and the same word on the card that edits it", async () => {
		if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
		await expect(card.locator("[data-work]").locator("xpath=ancestor::label[1]")).toContainText("工作路徑");
		await expect(card.locator("[data-work-title]")).toHaveAttribute("placeholder", "工作路徑");
	});
	// What used to happen on the first paint: the card wrote the interface's own label into the block,
	// so the note's heading changed under the reader.
	await test.step("opening and closing the card must not change the output", async () => {
		const before = await page.locator("#out").inputValue();
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-expanded", "false");
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
		expect(await page.locator("#out").inputValue()).toBe(before);
	});
});

test("JSON import replaces the state and re-renders", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const title = `imported-${Date.now()}`;
	const json = JSON.stringify({
		title,
		status: "PASS",
		changeContent: "",
		summary: "",
		relatedRef: "",
		environmentEnabled: true,
		environment: [
			{ id: "e1", label: "OS / Kernel", value: "ubuntu", enabled: true, custom: false },
		],
		sections: [
			{ id: "s1", title: "驗證結果", enabled: true, description: "", blocks: [] },
		],
		ui: { collapsed: { sections: {}, blocks: {} } },
	});
	await test.step("feed the hidden JSON input", async () => {
		await page.setInputFiles("#file", {
			name: "state.json",
			mimeType: "application/json",
			buffer: Buffer.from(json),
		});
	});
	await test.step("expect the imported title in the Textile output", async () => {
		await expect(page.locator("#toast")).toContainText("JSON 資料已匯入");
		await expect(page.locator("#out")).toHaveValue(new RegExp(`h2\\. ${title}`));
	});
});
