import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem("redmine.locale", "zh"));
});

const seedState = {
	title: "兩種流程圖",
	status: "PASS",
	changeContent: "",
	summary: "",
	relatedRef: "",
	environmentEnabled: false,
	environment: [],
	sections: [
		{
			id: "s1",
			title: "實作流程",
			enabled: true,
			description: "",
			blocks: [
				{ type: "mermaid", title: "流程圖主體", level: 1, contents: ["graph TD;\n  A[Power on] --> B[SOL ready];"] },
				{
					type: "implementation",
					title: "內容段語言=mermaid",
					level: 1,
					showTitle: true,
					contents: [{ content: "graph LR;\n  C[build] --> D[test];", lang: "mermaid" }],
				},
			],
		},
	],
	ui: { collapsed: { sections: {}, blocks: {} } },
};

async function seed(page, gotoOptions = {}) {
	await page.goto("/", gotoOptions);
	await expect(page.locator("#out"), "the editor has booted and written its first Textile").not.toHaveValue("");
	await page.setInputFiles("#file", {
		name: "diagrams.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify(seedState)),
	});
	await expect(page.locator("#toast")).toContainText("資料已匯入");
}

test("a flowchart outputs a code frame, never a macro", async ({ page }) => {
	await test.step("seed one document holding both diagrams", () => seed(page));
	await test.step("expect the frame form in the Textile", async () => {
		const out = await page.locator("#out").inputValue();
		expect(out.match(/<pre><code class="mermaid">/g), "both diagrams should come out as code frames").toHaveLength(2);
		expect(out, "the macro form prints the text raw on a Redmine with no plugin").not.toContain("{{mermaid");
		expect(out).not.toContain("}}");
	});
});

test("both diagrams draw, at a height worth looking at, each with its own PNG button", async ({ page }) => {
	test.setTimeout(45_000);
	await test.step("seed one document holding both diagrams", () => seed(page));
	await test.step("open the preview and wait for mermaid", async () => {
		await page.click("#previewbtn");
		await expect(page.locator("#preview .mermaid svg")).toHaveCount(2, { timeout: 20_000 });
	});
	await test.step("each host is a real host: source attribute, svg, usable height", async () => {
		const hosts = page.locator("#preview .mermaid");
		await expect(hosts).toHaveCount(2);
		const measured = await hosts.evaluateAll((els) => els.map((el) => ({
			svg: !!el.querySelector("svg"),
			source: el.getAttribute("data-mermaid-source"),
			height: Math.round(el.getBoundingClientRect().height),
			tag: el.tagName.toLowerCase(),
		})));
		for (const [index, host] of measured.entries()) {
			expect(host.tag, `${index}: the host is a div, not a code left inside <pre>`).toBe("div");
			expect(host.svg, `${index}: the diagram was drawn`).toBe(true);
			expect(host.source, `${index}: the height cache and the PNG both read this source`).toContain("graph");
			expect(host.height, `${index}: the broken 21px height must not come back`).toBeGreaterThan(60);
		}
	});
	await test.step("one download button per diagram", async () => {
		await expect(page.locator("#preview .mermaid-download")).toHaveCount(2);
	});
});

test("a preview that came up before the chart library still gets its diagrams", async ({ page }) => {
	test.setTimeout(60_000);
	let release;
	const held = new Promise((resolve) => {
		release = resolve;
	});

	await test.step("hold the chart library back until the preview is already on screen", async () => {
		await page.route("**/mermaid.esm.min.mjs", async (route) => {
			await held;
			await route.continue();
		});
		await seed(page, { waitUntil: "commit" });
		await page.click("#previewbtn");
		await expect(page.locator("#preview .mermaid")).toHaveCount(2);
		await expect(page.locator("#preview .mermaid svg")).toHaveCount(0, "there is nothing to draw with yet");
	});

	await test.step("the library arriving late draws what is already up", async () => {
		release();
		await expect(page.locator("#preview .mermaid svg")).toHaveCount(2, { timeout: 30_000 });
	});
});
