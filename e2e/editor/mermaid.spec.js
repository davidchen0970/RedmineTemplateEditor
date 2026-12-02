import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem("redmine.locale", "zh"));
});

// One output form for a diagram, so one rendering path -- and both are pinned here because the bug this
// guards was invisible in markup: a <pre><code class="mermaid"> frame satisfies the preview's host
// query, so the SVG appeared, but with no data-mermaid-source the height cache and the download button
// fell over and the diagram came out 21px tall inside a code frame. Ctrl+Shift+S exports the same hosts,
// so a diagram that small is a broken screenshot as well.
//
// Mermaid itself comes from a CDN; like every other preview assertion, this test needs the network.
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

async function seed(page) {
	await page.goto("/");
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
		expect(out.match(/<pre><code class="mermaid">/g), "兩個圖都該是 code 框架").toHaveLength(2);
		expect(out, "宏形式會讓沒有外掛的 Redmine 原樣顯示文字").not.toContain("{{mermaid");
		expect(out).not.toContain("}}");
	});
});

test("both diagrams draw, at a height worth looking at, each with its own PNG button", async ({ page }) => {
	// Loading mermaid from the CDN and drawing two diagrams does not fit the suite's 10s default.
	test.setTimeout(45_000);
	await test.step("seed one document holding both diagrams", () => seed(page));
	await test.step("open the preview and wait for mermaid", async () => {
		// mermaid.js draws the hosts one after another, and it comes from a CDN: waiting for the first
		// SVG and then measuring every host is a race, which is how this test first failed (the second
		// diagram reported no SVG at all).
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
			expect(host.tag, `${index}: 宿主是 div，不是留在 <pre> 裡的 code`).toBe("div");
			expect(host.svg, `${index}: 畫出圖了`).toBe(true);
			expect(host.source, `${index}: 高度快取與 PNG 都要靠這個來源`).toContain("graph");
			expect(host.height, `${index}: 21px 那種壞態不能再回來`).toBeGreaterThan(60);
		}
	});
	await test.step("one download button per diagram", async () => {
		await expect(page.locator("#preview .mermaid-download")).toHaveCount(2);
	});
});
