import { test, expect } from "@playwright/test";

const MENU = "#textColorMenu";
const PLAIN = "SOL output restored after the reboot";
const RED = `%{color:red}${PLAIN}%`;

const field = (page, selector) => page.locator(selector);
const textOf = (page, selector) => field(page, selector).inputValue();

async function selectAll(page, selector) {
	await field(page, selector).evaluate((node) => {
		node.focus();
		node.setSelectionRange(0, node.value.length);
	});
}

async function formatSelection(page, selector, button) {
	const box = await field(page, selector).boundingBox();
	await page.mouse.click(box.x + 40, box.y + 16, { button: "right" });
	await expect(page.locator(MENU)).toHaveClass(/show/);
	await page.locator(MENU).locator(button).click();
}

async function undo(page) {
	await page.keyboard.press("Control+z");
}

async function redo(page) {
	await page.keyboard.press("Control+Shift+z");
}

test("Ctrl+Z takes back a formatting menu's own edit, one edit at a time", async ({ page }) => {
	const box = "#summary";

	await test.step("open the editor with a line in a box", async () => {
		await page.goto("/");
		await page.fill(box, PLAIN);
	});

	await test.step("the menu's edit reaches the box and the Textile", async () => {
		await selectAll(page, box);
		await formatSelection(page, box, '[data-color="red"]');
		expect(await textOf(page, box), "the selection is wrapped").toBe(RED);
		await expect(page.locator("#out")).toHaveValue(/%\{color:red\}/, "the box still tells the app about an edit it did not type");
	});

	await test.step("one Ctrl+Z takes the edit back and nothing else", async () => {
		await undo(page);
		expect(await textOf(page, box), "the reader is back to what they typed").toBe(PLAIN);
	});

	await test.step("the way forward is the same size as the way back", async () => {
		await redo(page);
		expect(await textOf(page, box), "redo puts the edit back once").toBe(RED);
	});
});

test("the way back never hands over more text than the box ever held", async ({ page }) => {
	const box = "#change";

	await test.step("format a line, then walk over the same ground four times", async () => {
		await page.goto("/");
		await page.fill(box, PLAIN);
		await selectAll(page, box);
		await formatSelection(page, box, '[data-color="red"]');
	});

	const sizes = [];
	for (let round = 0; round < 4; round += 1) {
		await undo(page);
		await redo(page);
		sizes.push((await textOf(page, box)).length);
	}

	await test.step("no press of a key adds text the reader never typed", async () => {
		const ceiling = RED.length;
		expect(Math.max(...sizes), `the box grew past the ${ceiling} characters it was ever given: ${sizes.join(", ")}`).toBeLessThanOrEqual(ceiling);
		const last = await textOf(page, box);
		expect(last.split("reboot").length - 1, "and the line was not typed twice into it").toBe(1);
	});
});

test("the code marker and the clearing items undo the same way", async ({ page }) => {
	const box = "#ref";

	await test.step("open the editor with an already coloured line", async () => {
		await page.goto("/");
	});

	await test.step("the code marker goes back one edit", async () => {
		await page.fill(box, PLAIN);
		await selectAll(page, box);
		await formatSelection(page, box, '[data-inline-code="true"]');
		expect(await textOf(page, box)).toBe(`@${PLAIN}@`);
		await undo(page);
		expect(await textOf(page, box), "Ctrl+Z leaves the marker off, and the words alone").toBe(PLAIN);
	});

	await test.step("clearing a colour is an edit too", async () => {
		const coloured = `%{color:red}${PLAIN}%`;
		await page.fill(box, coloured);
		await selectAll(page, box);
		await formatSelection(page, box, '[data-clear-color="true"]');
		const cleared = await textOf(page, box);
		expect(cleared, "the colour is out of the line").not.toContain("color:red");
		await undo(page);
		expect(await textOf(page, box), "and Ctrl+Z puts that colour back").toBe(coloured);
	});
});
