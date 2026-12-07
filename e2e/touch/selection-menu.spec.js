import { test, expect, devices } from "@playwright/test";

const HOLD = 800;
const menu = (page) => page.locator("#textColorMenu");

test.use({ ...devices["Pixel 7"] });

async function touchAndHold(page, x, y) {
	const session = await page.context().newCDPSession(page);
	const send = (type) => session.send("Input.dispatchTouchEvent", {
		type,
		touchPoints: type === "touchEnd" ? [] : [{ x, y, radiusX: 12, radiusY: 12, force: 1 }],
	});
	await send("touchStart");
	await page.waitForTimeout(HOLD);
	await send("touchEnd");
	await expect(menu(page)).toHaveClass(
		/show/,
		"touch and hold has to open this menu and stay open: the press ends with a synthetic click on the field itself, which would otherwise eat the menu it just summoned",
	);
}

test("a touch and hold opens the menu the field help describes", async ({ page }) => {
	await test.step("open the editor on a phone and select a word", async () => {
		await page.goto("/");
		const field = page.locator("#summary");
		await field.fill("SOL output restored after the reboot");
		await field.evaluate((box) => {
			box.focus();
			box.setSelectionRange(0, 3);
		});
		const box = await field.boundingBox();
		const size = page.viewportSize();
		expect(box.x + box.width, "the form fits the screen it is being measured on").toBeLessThanOrEqual(size.width);
		await touchAndHold(page, box.x + 12, box.y + 14);
	});

	await test.step("the menu is entirely on that screen", async () => {
		const onScreen = await menu(page).boundingBox();
		const size = page.viewportSize();
		expect(onScreen.x, "it does not hang off the left edge").toBeGreaterThanOrEqual(0);
		expect(onScreen.x + onScreen.width, "nor off the right edge").toBeLessThanOrEqual(size.width);
		expect(onScreen.y + onScreen.height, "nor off the bottom edge").toBeLessThanOrEqual(size.height);
	});

	await test.step("tapping a colour inserts the marker the copy quotes", async () => {
		await menu(page).locator('[data-color="red"]').tap();
		await expect(page.locator("#summary")).toHaveValue("%{color:red}SOL% output restored after the reboot");
		await expect(menu(page)).not.toHaveClass(/show/, "and the menu steps aside once it has been answered");
	});
});
