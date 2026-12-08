import { test, expect } from "@playwright/test";
import { openAddBlock, seedCard, settle } from "../body-picker.js";

const MORE_TOGGLE = '[data-header-action-group="more"] .header-action-group-toggle';
const POP = ".field-help-pop";
const HELP = ".field-help-btn, .body-help-btn";

const HIDDEN = "顯示教學";
const SHOWN = "隱藏教學";

const SWEEP_KEYS = ["ref", "change", "summary", "sectionDesc", "blockIntro", "blockOutro", "blockContent", "body"];

const settings = (page) => page.locator("dialog.settings-dialog");
const help = (page) => page.locator(HELP);
const paintedHelp = (page) => help(page).filter({ visible: true });

const keysOf = (nodes) => [...new Set(nodes.map((n) => n.dataset.fieldHelp || "body"))];

async function flipSwitch(page, from, to) {
	await test.step(`flip the switch in settings: ${from} -> ${to}`, async () => {
		await page.locator(MORE_TOGGLE).click();
		await page.click("#settingsOpen");
		await expect(settings(page)).toBeVisible();
		await expect(page.locator("#helpToggle")).toHaveText(from);
		await page.click("#helpToggle");
		await expect(page.locator("#helpToggle")).toHaveText(to);
		await settings(page).locator(".dialog-actions button").click();
		await expect(settings(page)).toBeHidden();
		await expect(page.locator("body")).toHaveAttribute("data-help", to === HIDDEN ? "off" : "on");
	});
}

async function openEveryCard(page) {
	for (const toggle of await page.locator("#sections .block [data-block-toggle]").all()) {
		if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
	}
	const closedPart = page.locator("#sections details.block-part:not([open]) > summary");
	for (let left = await closedPart.count(); left > 0; left = await closedPart.count()) {
		await closedPart.first().click();
		if ((await closedPart.count()) >= left) throw new Error(`${left} folded parts and clicking their summary opened none of them`);
	}
}

async function expectSweepHasTeeth(page, extra = []) {
	const drawn = await help(page).evaluateAll(keysOf);
	for (const key of [...SWEEP_KEYS, ...extra]) {
		expect(drawn, `the sweep only means something if a "${key}" ? was actually drawn`).toContain(key);
	}
}

async function expectEveryKindPainted(page, extra = []) {
	const wanted = [...SWEEP_KEYS, ...extra];
	await expect
		.poll(async () => {
			const painted = await paintedHelp(page).evaluateAll(keysOf);
			return wanted.filter((key) => !painted.includes(key));
		}, {
			message: `every kind of ? has to be painted while the switch says shown: ${wanted.join(", ")}`,
			timeout: 5_000,
		})
		.toEqual([]);
}

async function tabStop(page, anchor) {
	await anchor.focus();
	await expect(anchor, "Tab needs somewhere to start from: a page that will not hold focus has no tab order to read").toBeFocused();
	await page.keyboard.press("Tab");
	return page.evaluate((selector) => {
		const node = document.activeElement;
		if (!node || node === document.body || node === document.documentElement) return "nowhere";
		if (node.matches(selector)) return node.matches(".body-help-btn") ? "body-help" : `field-help:${node.dataset.fieldHelp || "?"}`;
		return node.id || node.tagName.toLowerCase();
	}, HELP);
}

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		try {
			localStorage.setItem("redmine.locale", "zh");
		} catch {
		}
	});
});

test("settings can put every ? away, and a reload keeps them away", async ({ page }) => {
	test.setTimeout(30_000);

	await test.step("open the editor and build cards, so every producer has drawn its ?", async () => {
		await page.goto("/");
		await expect(page.locator("body")).toHaveAttribute("data-help", "on");
		await seedCard(page);
		await seedCard(page, null);
		await openEveryCard(page);
		await expectSweepHasTeeth(page, ["blockWork"]);
		await expectEveryKindPainted(page, ["blockWork"]);
	});

	await flipSwitch(page, SHOWN, HIDDEN);

	await test.step("none of them is painted, and the fields they belonged to are untouched", async () => {
		expect(await help(page).count(), "hiding is not removing: the help nodes stay in the form").toBeGreaterThan(8);
		await expect(paintedHelp(page)).toHaveCount(0);
		await expect(page.locator("#ref")).toBeVisible();
		await expect(page.locator("#sections .block").first().locator("[data-cont-index='0']")).toBeVisible();
	});

	await test.step("the rule reaches into a dialog too", async () => {
		const dialog = await openAddBlock(page);
		await expect(dialog.locator(".body-help-btn")).toBeHidden();
		await expect(dialog.locator("#abBody")).toBeVisible();
		await dialog.locator("#abCancel").click();
		await expect(dialog).toBeHidden();
	});

	await test.step("a reload is still decided by the switch, not by the default", async () => {
		await page.reload();
		await expect(page.locator("body")).toHaveAttribute("data-help", "off");
		await expect(paintedHelp(page)).toHaveCount(0);
	});

	await test.step("switching back on paints every kind of ? again", async () => {
		await flipSwitch(page, HIDDEN, SHOWN);
		await openEveryCard(page);
		await expectEveryKindPainted(page, ["blockWork"]);
	});
});

test("a hidden ? is out of the tab order, a shown one is in it", async ({ page }) => {
	test.setTimeout(30_000);

	const refBox = page.locator("#ref");
	const bodyToggle = page.locator("#sections .block .combo-toggle").first();

	await test.step("open the editor with a card on the page", async () => {
		await page.goto("/");
		await seedCard(page);
		await openEveryCard(page);
	});

	await test.step("while they are shown, Tab stops on the ? of the box it has just left", async () => {
		expect(await tabStop(page, refBox), "a box's own ? is the very next thing after the box").toBe("field-help:ref");
		expect(await tabStop(page, bodyToggle), "so is the body picker's ?, standing right after its ▾").toBe("body-help");
	});

	await flipSwitch(page, SHOWN, HIDDEN);

	await test.step("hidden, Tab walks past every one of them and still works the form", async () => {
		expect(await tabStop(page, refBox), "the box's ? is out of the way, so Tab goes on to the next box").toBe("change");
		const stop = await tabStop(page, bodyToggle);
		expect(stop, "the body picker's ? is out of the way too").not.toBe("body-help");
		expect(stop, "and the traversal is still walking the form, not the browser chrome").not.toBe("nowhere");
	});
});

test("a card added while the ? are hidden is hidden along with them, and still works", async ({ page }) => {
	test.setTimeout(30_000);

	await test.step("open the editor and hide the ? before anything is built", async () => {
		await page.goto("/");
		await flipSwitch(page, SHOWN, HIDDEN);
	});

	await test.step("build a card with the switch already off", async () => {
		await seedCard(page, "shell");
		await expectSweepHasTeeth(page);
		expect(await help(page).count(), "the renderers still draw them - hiding is the stylesheet's job").toBeGreaterThan(8);
		await expect(paintedHelp(page)).toHaveCount(0);
	});

	await test.step("the body picker still opens its list with its ? gone", async () => {
		const card = page.locator("#sections .block").first();
		await expect(card.locator(".body-help-btn")).toBeHidden();
		await card.locator(".combo-toggle").click();
		await expect(page.locator(".body-combo")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.locator(".body-combo")).toBeHidden();
	});

	await test.step("and the card holds what was typed into it", async () => {
		const card = page.locator("#sections .block").first();
		await expect(card.locator("[data-btype]")).toHaveValue(/shell/);
		await expect(card.locator("[data-cont-index='0']")).toHaveValue(/obmc-console/);
	});
});

test("switched back on, a card's own ? explains it again", async ({ page }) => {
	test.setTimeout(30_000);

	await test.step("open the editor, hide the ?, and bring them back", async () => {
		await page.goto("/");
		await seedCard(page);
		await flipSwitch(page, SHOWN, HIDDEN);
		await flipSwitch(page, HIDDEN, SHOWN);
	});

	await test.step("the lead-in ? opens its popover and Escape closes it", async () => {
		await page.locator('[data-field-help="blockIntro"]').first().click();
		await settle(page, POP);
		await expect(page.locator(POP)).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.locator(POP)).toBeHidden();
	});
});
