import { test, expect } from "@playwright/test";
import { MAX_LINES } from "../../src/ui/editor/textarea-autogrow.js";

const textOf = (lines) => Array.from({ length: lines }, (_, index) => `line ${index + 1}`).join("\n");
const paragraph = "alpha beta gamma delta epsilon zeta eta theta iota kappa ".repeat(12).trim();

function metrics(box) {
	return box.evaluate((el) => {
		const style = getComputedStyle(el);
		const px = (value) => Number.parseFloat(value) || 0;
		return {
			outer: el.offsetHeight,
			inner: el.clientHeight,
			content: el.scrollHeight,
			width: el.offsetWidth,
			lineHeight: px(style.lineHeight) || px(style.fontSize) * 1.45,
			padding: px(style.paddingTop) + px(style.paddingBottom),
			border: px(style.borderTopWidth) + px(style.borderBottomWidth),
			minHeight: px(style.minHeight),
		};
	});
}

function fits(box, lines) {
	return expect
		.poll(
			async () => {
				const at = await metrics(box);
				const wanted = Math.ceil(Math.min(lines, MAX_LINES) * at.lineHeight + at.padding + at.border);
				return Math.abs(at.outer - wanted) <= 1 ? "exact" : `${at.outer}px, wanted ${wanted}px`;
			},
			{ message: `the box is not the height ${lines} lines need` }
		)
		.toBe("exact");
}

function nothingHidden(box) {
	return expect
		.poll(
			async () => {
				const at = await metrics(box);
				return at.content <= at.inner + 1 ? "shown" : `${at.content}px of text in ${at.inner}px of box`;
			},
			{ message: "lines are still behind the field's own scrollbar" }
		)
		.toBe("shown");
}

async function dragDivider(page, offset) {
	const box = await page.locator("#workspaceResizer").boundingBox();
	const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x + offset, at.y, { steps: 8 });
	await page.mouse.up();
}

test("a field holding many lines grows to show them", async ({ page }) => {
	const summary = page.locator("#summary");
	await test.step("open the editor", async () => {
		await page.goto("/");
		await expect(summary).toBeEditable();
	});

	await test.step("a short field keeps the height the stylesheet gives it", async () => {
		await summary.fill(textOf(2));
		const at = await metrics(summary);
		const wanted = Math.max(at.minHeight, Math.ceil(2 * at.lineHeight + at.padding + at.border));
		expect(Math.abs(at.outer - wanted)).toBeLessThanOrEqual(1);
	});

	await test.step("12 lines make the field 12 lines tall", async () => {
		await summary.fill(textOf(12));
		await fits(summary, 12);
		await nothingHidden(summary);
	});

	await test.step("deleting the lines gives the room back", async () => {
		await summary.fill(textOf(1));
		const at = await metrics(summary);
		expect(at.outer).toBeLessThanOrEqual(at.minHeight + 2);
	});
});

test("a field stops at the ceiling and scrolls what is left", async ({ page }) => {
	const summary = page.locator("#summary");
	await test.step("open the editor", () => page.goto("/"));

	await test.step("40 lines reach MAX_LINES and no further", async () => {
		await summary.fill(textOf(40));
		await fits(summary, 40);
		await expect
			.poll(async () => (await metrics(summary)).content > (await metrics(summary)).inner + 1)
			.toBe(true);
	});

	await test.step("a wrapped paragraph counts the lines it became", async () => {
		await summary.fill(paragraph);
		await expect.poll(async () => (await metrics(summary)).outer).toBeGreaterThan((await metrics(summary)).lineHeight * 3);
		await nothingHidden(summary);
	});
});

test("a folded block part outgrew its own 130px cap", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));
	const section = page.locator("#sections .section").first();

	await test.step("add a block", async () => {
		await section.locator("[data-more-toggle]").first().click();
		await section.locator("[data-more]").first().locator("[data-add]").click();
		const dialog = page.locator("dialog#abDialog");
		await dialog.locator("#abTitle").fill("growth-seed");
		await dialog.locator("#abMain textarea").fill("int x;");
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
	});

	const intro = section.locator("[data-block]").first().locator("[data-b-intro]");

	await test.step("open the part and write 12 lines into it", async () => {
		await section.locator("[data-block]").first().locator("details.block-part summary").first().click();
		await expect(intro).toBeVisible();
		await intro.fill(textOf(12));
		await fits(intro, 12);
	});

	await test.step("it is past the cap this rule used to hold it under", async () => {
		expect((await metrics(intro)).outer).toBeGreaterThan(130);
		await nothingHidden(intro);
	});
});

test("a field rewraps when the editor column changes width", async ({ page }) => {
	const summary = page.locator("#summary");
	await test.step("open the editor and fill the field with a paragraph", async () => {
		await page.goto("/");
		await summary.fill(paragraph);
		await nothingHidden(summary);
	});

	await test.step("narrow the editor column", async () => {
		const before = await metrics(summary);
		await dragDivider(page, -70);
		await expect.poll(async () => (await metrics(summary)).width).toBeLessThan(before.width);
		await nothingHidden(summary);
		await expect.poll(async () => (await metrics(summary)).outer).toBeGreaterThan(before.outer);
	});

	await test.step("widen it again and the room comes back", async () => {
		const before = await metrics(summary);
		await dragDivider(page, 70);
		await expect.poll(async () => (await metrics(summary)).width).toBeGreaterThan(before.width);
		await nothingHidden(summary);
		await expect.poll(async () => (await metrics(summary)).outer).toBeLessThan(before.outer);
	});
});

function pullsTheCorner(page, box) {
	return expect
		.poll(
			async () => {
				if (await box.evaluate((el) => el.classList.contains("is-hand-sized"))) return true;
				const at = await box.boundingBox();
				const corner = { x: at.x + at.width - 6, y: at.y + at.height - 6 };
				await page.mouse.move(corner.x, corner.y);
				await page.mouse.down();
				await page.mouse.move(corner.x, corner.y + 60, { steps: 6 });
				await page.mouse.up();
				return box.evaluate((el) => el.classList.contains("is-hand-sized"));
			},
			{ message: "the corner never handed the field over" }
		)
		.toBe(true);
}

test("a height this module did not write ends its hold on the field", async ({ page }) => {
	const summary = page.locator("#summary");
	await test.step("open the editor", () => page.goto("/"));

	await test.step("the handle a reader pulls is still offered", async () => {
		expect(await summary.evaluate((el) => getComputedStyle(el).resize)).toBe("vertical");
	});

	await test.step("a height arrives that this module did not write", async () => {
		await summary.evaluate((el) => {
			el.style.height = "140px";
		});
		await expect(summary).toHaveClass(/is-hand-sized/);
		expect((await metrics(summary)).outer).toBeGreaterThanOrEqual(139);
	});

	await test.step("40 lines do not take that height back", async () => {
		const at = await metrics(summary);
		await summary.fill(textOf(40));
		await expect
			.poll(async () => (await metrics(summary)).outer, { message: "the module sized the box back" })
			.toBe(at.outer);
		await expect.poll(async () => (await metrics(summary)).content > (await metrics(summary)).inner + 1).toBe(true);
	});
});

test("the reader's own drag is what hands the field over", { timeout: 25_000 }, async ({ page, browserName }) => {
	test.skip(
		browserName === "webkit",
		"headless WebKit never takes this synthetic corner drag; the rule itself is held by the test above, on every engine"
	);
	const summary = page.locator("#summary");
	await test.step("open the editor", () => page.goto("/"));

	await test.step("grab the corner of the field and pull", async () => {
		await summary.fill(textOf(2));
		await pullsTheCorner(page, summary);
	});

	await test.step("and 40 lines leave it where the reader left it", async () => {
		const at = await metrics(summary);
		await summary.fill(textOf(40));
		await expect
			.poll(async () => (await metrics(summary)).outer, { message: "the module sized the box back" })
			.toBe(at.outer);
	});
});

test("the readonly output pane keeps the height the pane is given", async ({ page }) => {
	const out = page.locator("#out");
	await test.step("open the editor and write more than the ceiling into a field", async () => {
		await page.goto("/");
		await page.locator("#summary").fill(textOf(40));
		await expect(out).toHaveValue(new RegExp("line 40"));
	});

	await test.step("nothing is written over the pane's own height", async () => {
		expect(await out.evaluate((el) => el.style.height)).toBe("");
		expect(await out.evaluate((el) => el.classList.contains("is-hand-sized"))).toBe(false);
	});
});
