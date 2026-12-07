import { test, expect } from "@playwright/test";
import { dialogBodyInput, openAddBlock, openSectionBody, settle, typeBody } from "../body-picker.js";

const POP = ".field-help-pop";
const pop = (page) => page.locator(POP);

async function openHelp(page, key) {
	await page.locator(`[data-field-help="${key}"]`).first().click();
	await settle(page, POP);
	await expect(pop(page)).toBeVisible();
}

const helpDialog = (page) => page.locator("dialog#fieldHelpDialog");

async function expectAgainstItsOwnField(page, key) {
	const shape = await page.evaluate(async (name) => {
		const node = document.querySelector(".field-help-pop");
		await Promise.all(node.getAnimations().map((a) => a.finished.catch(() => null)));
		await new Promise((resolve) => requestAnimationFrame(resolve));
		const anchor = document.querySelector(`[data-field-help="${name}"]`).getBoundingClientRect();
		const pop = node.getBoundingClientRect();
		return {
			top: pop.top,
			bottom: pop.bottom,
			anchorTop: anchor.top,
			anchorBottom: anchor.bottom,
			view: window.innerHeight,
			chromeBottom: document.querySelector(".app-header").getBoundingClientRect().bottom,
		};
	}, key);
	const below = Math.abs(shape.top - shape.anchorBottom);
	const above = Math.abs(shape.bottom - shape.anchorTop);
	expect(
		Math.min(below, above),
		`it must sit against the field it explains - ${Math.round(below)}px below it, ${Math.round(above)}px above it, one of them has to be nothing more than the gap`,
	).toBeLessThanOrEqual(16);
	expect(shape.top, "and the whole of it is on the screen").toBeGreaterThanOrEqual(0);
	expect(shape.top, "and it keeps clear of the sticky header the document list hangs off").toBeGreaterThanOrEqual(shape.chromeBottom - 1);
	expect(shape.bottom, "and the whole of it is on the screen").toBeLessThanOrEqual(shape.view);
}

async function expandHelp(page, key) {
	if (await pop(page).isVisible()) await page.keyboard.press("Escape");
	await openHelp(page, key);
	await pop(page).locator('[data-role="expand"]').click();
	await settle(page, "dialog#fieldHelpDialog");
	await expect(helpDialog(page)).toBeVisible();
	await expect(pop(page)).toBeHidden();
	return helpDialog(page);
}

async function seedCard(page, word = "shell") {
	const dialog = await openAddBlock(page);
	await typeBody(dialogBodyInput(dialog), word);
	await dialog.locator("#abTitle").fill("sol check");
	await dialog.locator("#abMain textarea").fill("systemctl status obmc-console@ttyS0.service");
	await dialog.locator("#abForm button[type=submit]").click();
	await expect(dialog).toBeHidden();
	const section = page.locator("#sections .section").first();
	await openSectionBody(page, section);
	const card = section.locator(".block:has([data-block-toggle])").first();
	const toggle = card.locator("[data-block-toggle]");
	if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
	await expect(toggle).toHaveAttribute("aria-expanded", "true");
	return card;
}

test("every multi-line box in the form carries its own ?", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));

	await test.step("the three boxes at the top of the form", async () => {
		for (const id of ["ref", "change", "summary"]) {
			await expect(
				page.locator(`span.field-help-host:has(#${id}) > .field-help-btn`),
				`${id} 沒有一個屬於它的 ?`,
			).toHaveCount(1);
		}
	});

	await test.step("a test-environment item's value box", async () => {
		await page.locator('[data-collapse-target="section-env"]').click();
		await page.locator("#envAddItem").click();
		const card = page.locator("#env [data-env-id]").first();
		await expect(card.locator("textarea")).toHaveCount(1);
		await expect(card.locator('[data-field-help="envValue"]')).toHaveCount(1);
	});

	await test.step("a section's description and a card's boxes", async () => {
		const card = await seedCard(page);
		await expect(card.locator('[data-field-help="blockContent"]')).toHaveCount(1);
		await expect(card.locator('[data-field-help="blockIntro"]')).toHaveCount(1);
	});
});

test("the ? explains the box without taking it over", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));

	await test.step("clicking the ? leaves the caret out of the box", async () => {
		await page.locator("#ref").focus();
		await page.locator('[data-field-help="ref"]').click();
		await settle(page, POP);
		await expect(page.locator("#ref")).not.toBeFocused();
	});

	await test.step("clicking the box's name does not open the help", async () => {
		await page.locator("label.field:has(#ref) span").first().click();
		await expect(pop(page)).toBeHidden();
	});

	await test.step("Escape closes it and the typed words survive", async () => {
		await page.fill("#change", "未送出的文字");
		await openHelp(page, "change");
		await expect(pop(page)).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(pop(page)).toBeHidden();
		await expect(page.locator("#change")).toHaveValue("未送出的文字", "看說明不應該動到欄位");
		await expect(page.locator('[data-field-help="change"]')).toBeFocused();
	});
});

test("the sample under a box is the shape the outputer really prints", async ({ page }) => {
	await test.step("open the editor and type two summary lines", async () => {
		await page.goto("/");
		await page.fill("#summary", "SOL 恢復\nobmc-console 仍需手動重啟");
	});

	let sample;
	await test.step("open the summary help", async () => {
		await openHelp(page, "summary");
		sample = await pop(page).locator(".field-help-output").textContent();
	});

	await test.step("the sample is bullets, the way this box is written", async () => {
		const lines = sample.split("\n").map((line) => line.trim()).filter(Boolean);
		expect(lines.some((line) => /^\* \S/.test(line))).toBe(true);
		expect(lines.some((line) => line.startsWith("修改內容"))).toBe(false);
	});

	await test.step("what was typed really comes out that way", async () => {
		await expect(page.locator("#out")).toHaveValue(/\* SOL 恢復\n\* obmc-console 仍需手動重啟/);
	});
});

test("a rebuilt item keeps its help, and the popover is never duplicated", async ({ page }) => {
	await test.step("open the editor and expand the environment panel", async () => {
		await page.goto("/");
		await page.locator('[data-collapse-target="section-env"]').click();
	});

	await test.step("open one item's help", async () => {
		await page.locator("#envAddItem").click();
		await page.locator("#env [data-env-id]").first().locator('[data-field-help="envValue"]').click();
		await settle(page, POP);
		await expect(pop(page)).toBeVisible();
	});

	await test.step("adding an item takes the old cards' popover along", async () => {
		await page.locator("#env [data-env-id]").last().locator('[data-field-help="envValue"]').click();
		await page.locator("#envAddItem").click();
		await expect(pop(page)).toBeHidden();
		await expect(page.locator(POP)).toHaveCount(1, "同一個浮層重複使用，不是每次渲染多一個");
	});

	await test.step("the rebuilt cards still answer", async () => {
		await page.locator("#env [data-env-id]").last().locator('[data-field-help="envValue"]').click();
		await settle(page, POP);
		await expect(pop(page)).toBeVisible();
	});
});

test("a card's content ? hands the reader to that body's article", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));

	const card = await test.step("seed a command block", () => seedCard(page, "shell"));

	await test.step("open the content help", async () => {
		await card.locator('[data-field-help="blockContent"]').click();
		await settle(page, POP);
		await expect(pop(page).locator(".field-help-output")).toContainText('<pre><code class="shell">');
	});

	await test.step("read the body's own article", async () => {
		await pop(page).locator('[data-role="article"]').click();
		const help = page.locator("dialog#blockHelpDialog");
		await expect(help).toBeVisible();
		await expect(help.locator(".block-help-output")).toContainText('<pre><code class="shell">');
		await expect(pop(page)).toBeHidden();
	});
});

test("the lead-in ? opens the copy without folding the part shut", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));

	const card = await test.step("seed a block", () => seedCard(page, "shell"));
	const part = card.locator("details.block-part").filter({ has: page.locator("[data-b-intro]") }).first();

	await test.step("expand the lead-in part", async () => {
		await part.locator("summary").click();
		await expect(part).toHaveJSProperty("open", true);
	});

	await test.step("the ? shows its copy and the part stays open", async () => {
		await part.locator('[data-field-help="blockIntro"]').click();
		await settle(page, POP);
		await expect(pop(page)).toBeVisible();
		await expect(part).toHaveJSProperty("open", true);
		await expect(card.locator("[data-b-intro]")).toHaveValue("");
	});
});

test("the popover expands into a dialog and hands the field back", async ({ page }) => {
	const dialog = page.locator("dialog#fieldHelpDialog");

	await test.step("open the editor and the summary help", async () => {
		await page.goto("/");
		await openHelp(page, "summary");
	});

	await test.step("expand it", async () => {
		await pop(page).locator('[data-role="expand"]').click();
		await settle(page, "dialog#fieldHelpDialog");
		await expect(dialog).toBeVisible();
		await expect(dialog.locator(".field-help-why")).not.toBeEmpty();
		await expect(dialog.locator(".field-help-tips li").first()).toBeVisible();
		await expect(dialog.locator(".field-help-output")).toContainText("* ");
		await expect(pop(page)).toBeHidden();
	});

	await test.step("and show what Redmine renders from it", async () => {
		const preview = dialog.locator(".field-help-preview");
		const items = preview.locator("li");
		await expect(preview).toBeVisible();
		expect(await items.count()).toBeGreaterThanOrEqual(2);
		await expect(items.first()).not.toBeEmpty();
		await expect(page.locator(".field-help-preview")).toHaveCount(1, "one rendered block, in the expanded view");
		const shape = await preview.evaluate((box) => ({
			height: box.getBoundingClientRect().height,
			content: box.scrollHeight,
		}));
		expect(shape.height - shape.content, "the rendered block is sized by its content, not by the output panel's height")
			.toBeLessThan(2);
	});

	await test.step("leaving it returns to the form with the words intact", async () => {
		await page.keyboard.press("Escape");
		await expect(dialog).toBeHidden();
		await expect(page.locator('[data-field-help="summary"]')).toBeFocused();
		await expect(page.locator("#summary")).not.toBeFocused();
	});

	await test.step("another field reuses the same dialog", async () => {
		await openHelp(page, "ref");
		await pop(page).locator('[data-role="expand"]').click();
		await settle(page, "dialog#fieldHelpDialog");
		await expect(dialog).toBeVisible();
		await expect(page.locator("dialog#fieldHelpDialog")).toHaveCount(1);
		await expect(dialog.locator(".dialog-head")).toContainText((await page.locator("label.field:has(#ref) span").first().textContent()).trim());
	});
});

test("the quick look spends its height on that field, not on the shared menu story", async ({ page }) => {
	await test.step("open the editor and the box carrying the most tips", async () => {
		await page.goto("/");
		await openHelp(page, "change");
	});

	await test.step("every tip is inside the first screen of the popover", async () => {
		const belowTheFold = await pop(page).evaluate((node) =>
			[...node.querySelectorAll(".field-help-tips li")]
				.filter((li) => li.offsetTop + li.offsetHeight > node.clientHeight)
				.map((li) => li.textContent),
		);
		expect(await pop(page).locator(".field-help-tips li").count()).toBeGreaterThan(3);
		expect(belowTheFold, "a hint below the fold is a hint nobody finds").toEqual([]);
	});

	await test.step("the menu story is left to the expanded view", async () => {
		await expect(pop(page).locator(".field-help-selection")).toHaveCount(0);
		await pop(page).locator('[data-role="expand"]').click();
		await settle(page, "dialog#fieldHelpDialog");
		await expect(helpDialog(page)).toBeVisible();
		await expect(helpDialog(page).locator(".field-help-selection")).toHaveCount(1);
	});
});

test("the ? is a target a thumb can hit, not only a cursor", async ({ page }) => {
	await test.step("open the editor", () => page.goto("/"));

	await test.step("measure every ? on screen", async () => {
		const shapes = await page.evaluate(() =>
			[...document.querySelectorAll("[data-field-help]")]
				.map((node) => {
					const box = node.getBoundingClientRect();
					const reached = (x, y) => document.elementFromPoint(x, y) === node;
					return {
						key: node.dataset.fieldHelp,
						drawn: reached(box.left + box.width / 2, box.top + box.height / 2),
						width: box.width + 8,
						height: box.height + 8,
						left: reached(box.left - 3, box.top + box.height / 2),
						top: reached(box.left + box.width / 2, box.top - 3),
					};
				})
				.filter((shape) => shape.drawn),
		);
		expect(shapes.length).toBeGreaterThanOrEqual(3);
		for (const shape of shapes) {
			expect(Math.min(shape.width, shape.height), `${shape.key}: 24px is the floor for a target`).toBeGreaterThanOrEqual(24);
			expect([shape.left, shape.top], `${shape.key}: the hit area reaches 3px past the ink`).toEqual([true, true]);
		}
	});
});

test("the popover leaves by an exit, not by vanishing", async ({ page }) => {
	await test.step("open the editor and a field's help", async () => {
		await page.goto("/");
		await openHelp(page, "ref");
	});

	await test.step("closing runs a keyframe with its content still in it", async () => {
		const leaving = await page.evaluate(() => new Promise((resolve) => {
			document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
			const node = document.querySelector(".field-help-pop");
			const style = getComputedStyle(node);
			requestAnimationFrame(() => {
				const rect = node.getBoundingClientRect();
				const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
				resolve({
					animation: style.animationName,
					duration: style.animationDuration,
					mounted: !node.hidden,
					copy: Boolean(node.querySelector(".field-help-why")),
					eatsClicks: hit === node || node.contains(hit),
				});
			});
		}));
		expect(leaving.animation, "it leaves by a keyframe, not by a display toggle").toBe("mo-pop-out");
		expect(leaving.duration, "and for the length of time the code waits on it").toBe("0.15s");
		expect(leaving.mounted, "still on screen while it leaves").toBe(true);
		expect(leaving.copy, "with its copy, not as an empty box shrinking").toBe(true);
		expect(leaving.eatsClicks, "a box on its way out does not sit between the reader and the next click").toBe(false);
		await expect(pop(page)).toBeHidden();
	});

	await test.step("opening it again does not inherit the exit", async () => {
		await openHelp(page, "ref");
		await expect(pop(page).locator(".field-help-why")).not.toBeEmpty();
		await expect(pop(page)).not.toHaveClass(/closing/);
	});
});

test("the popover rides with its field when the page scrolls, and comes back with it", async ({ page }) => {
	const snapshot = (key) => page.evaluate((name) => {
		const node = document.querySelector(".field-help-pop");
		const anchor = document.querySelector(`[data-field-help="${name}"]`).getBoundingClientRect();
		const pop = node.getBoundingClientRect();
		return { open: !node.hidden, popTop: pop.top, popBottom: pop.bottom, anchorBottom: anchor.bottom };
	}, key);
	let before;

	await test.step("open the editor and the help of a field", async () => {
		await page.goto("/");
		await page.evaluate(() => {
			const spacer = document.createElement("div");
			spacer.style.height = "2400px";
			spacer.style.clear = "both";
			document.body.appendChild(spacer);
		});
		await openHelp(page, "ref");
		before = await snapshot("ref");
		expect(before.open, "the help is open to begin with").toBe(true);
	});

	await test.step("scroll that field past the top edge", async () => {
		await page.evaluate(() => window.scrollTo(0, 900));
		await settle(page, POP);
		const after = await snapshot("ref");
		expect(after.anchorBottom, "the field is above the viewport now").toBeLessThan(0);
		expect(after.open, "scrolling is not a dismissal: the page can be scrolled back").toBe(true);
		expect(after.popBottom, "the help left with its field instead of staying on screen").toBeLessThan(0);
		expect(Math.abs(after.popTop - before.popTop + 900), "it moved exactly as far as the page did").toBeLessThanOrEqual(1);
	});

	await test.step("scroll back and it is where it was, still attached", async () => {
		await page.evaluate(() => window.scrollTo(0, 0));
		await settle(page, POP);
		const back = await snapshot("ref");
		expect(back.open, "still the same open help").toBe(true);
		expect(Math.abs(back.popTop - before.popTop), "back at the spot it left from").toBeLessThanOrEqual(1);
		await expectAgainstItsOwnField(page, "ref");
	});
});

test("the help never paints over the header the document list lives in", async ({ page }) => {
	await test.step("open the editor and a field's help", async () => {
		await page.goto("/");
		await page.evaluate(() => {
			const spacer = document.createElement("div");
			spacer.style.height = "2400px";
			spacer.style.clear = "both";
			document.body.appendChild(spacer);
		});
		await openHelp(page, "ref");
	});

	await test.step("while its field is still on screen it keeps clear of the header", async () => {
		await page.evaluate(() => window.scrollTo(0, 140));
		await settle(page, POP);
		const clear = await page.evaluate(() => ({
			popTop: document.querySelector(".field-help-pop").getBoundingClientRect().top,
			headerBottom: document.querySelector(".app-header").getBoundingClientRect().bottom,
		}));
		expect(clear.popTop, "the room above a popup stops under the sticky bar, not at the top of the screen")
			.toBeGreaterThanOrEqual(clear.headerBottom - 1);
	});

	await test.step("scroll until the help rides up into the header band", async () => {
		await page.evaluate(() => window.scrollTo(0, 200));
		await settle(page, POP);
		const at = await page.evaluate(() => {
			const node = document.querySelector(".field-help-pop");
			const pop = node.getBoundingClientRect();
			const bar = document.querySelector(".app-header").getBoundingClientRect();
			const answer = document.elementFromPoint(pop.left + 12, Math.min(pop.top + 12, bar.bottom - 2));
			return {
				popTop: Math.round(pop.top),
				headerBottom: Math.round(bar.bottom),
				who: answer ? `${answer.tagName}.${String(answer.className).split(" ")[0]}` : null,
				onHeader: Boolean(answer?.closest(".app-header")),
			};
		});
		expect(at.popTop, "the help has climbed up into the header band").toBeLessThan(at.headerBottom);
		expect(at.onHeader, `the header must be the one in front there, not ${at.who}`).toBe(true);
	});

	await test.step("and the document list shares that place in the stack", async () => {
		const nested = await page.evaluate(() => {
			const bar = document.querySelector(".app-header");
			return { group: bar.querySelector('[data-header-action-group="notes"]')?.dataset.headerActionGroup ?? null, sticky: getComputedStyle(bar).position };
		});
		expect(nested.group, "文件清單 hangs off the header, so it is painted with it").toBe("notes");
		expect(nested.sticky, "and the header is the sticky bar that content slides under").toBe("sticky");
	});
});

test("a short window gets a popover that fits in it, not one that runs off the screen", async ({ page }) => {
	for (const height of [720, 560, 480, 400]) {
		await test.step(`a ${height}px tall window`, async () => {
			await page.setViewportSize({ width: 1280, height });
			await page.goto("/");
			await openHelp(page, "summary");
			await expectAgainstItsOwnField(page, "summary");
		});
	}

	await test.step("at the shortest of them the copy scrolls inside the popover", async () => {
		const cramped = await pop(page).evaluate((node) => ({
			height: node.getBoundingClientRect().height,
			scrolls: node.scrollHeight > node.clientHeight,
			view: window.innerHeight,
		}));
		expect(cramped.height, "it never grows past the window it is in").toBeLessThanOrEqual(cramped.view - 12);
		expect(cramped.scrolls, "and the copy that does not fit is scrolled inside it").toBe(true);
	});
});

test("selecting text and right-clicking opens the very menu the copy promises", async ({ page }) => {
	await test.step("open the editor and type a line", async () => {
		await page.goto("/");
		await page.fill("#summary", "SOL output restored after the reboot");
	});

	const menu = page.locator("#textColorMenu");

	await test.step("without a selection there is nothing to offer", async () => {
		await page.locator("#summary").click({ position: { x: 30, y: 16 } });
		await page.locator("#summary").click({ button: "right", position: { x: 30, y: 16 } });
		await expect(menu).not.toHaveClass(/show/);
	});

	await test.step("select the line and right-click inside it", async () => {
		await page.locator("#summary").evaluate((box) => {
			box.focus();
			box.setSelectionRange(0, box.value.length);
		});
		const box = await page.locator("#summary").boundingBox();
		await page.mouse.click(box.x + 40, box.y + 16, { button: "right" });
		await expect(menu).toHaveClass(/show/);
		await expect(menu.locator('[data-color="red"]')).toBeVisible();
		expect(await menu.locator("[data-background-color]").count()).toBeGreaterThan(0);
		expect(await menu.locator("[data-inline-code]").count()).toBeGreaterThan(0);
	});

	await test.step("and the expanded help says what it inserts", async () => {
		await page.keyboard.press("Escape");
		const dialog = await expandHelp(page, "summary");
		await dialog.locator('[data-role="close"]').click();
		await expect(helpDialog(page)).toBeHidden();
		const note = await dialog.locator(".field-help-selection").textContent();
		expect(note).toContain("%{color:red}");
		expect(note).toContain("%{background:yellow}");
		expect(note).toContain("@…@");
	});

	await test.step("and a phone-width screen keeps the whole menu on it", async () => {
		await page.keyboard.press("Escape");
		await page.setViewportSize({ width: 375, height: 667 });
		await page.locator("#summary").evaluate((box) => {
			box.focus();
			box.setSelectionRange(0, box.value.length);
		});
		const field = await page.locator("#summary").boundingBox();
		await page.mouse.click(field.x + field.width - 4, field.y + 14, { button: "right" });
		await expect(menu).toHaveClass(/show/);
		const onScreen = await menu.boundingBox();
		const size = page.viewportSize();
		expect(onScreen.x + onScreen.width, "the menu does not hang off the right edge").toBeLessThanOrEqual(size.width);
		expect(onScreen.y + onScreen.height, "nor off the bottom edge").toBeLessThanOrEqual(size.height);
	});
});

test("the help is written in the language the interface is in", async ({ page }) => {
	let first;
	await test.step("open the editor and read the reference help", async () => {
		await page.goto("/");
		await openHelp(page, "ref");
		first = await pop(page).locator(".field-help-head").textContent();
		await page.keyboard.press("Escape");
		await expect(pop(page)).toBeHidden();
	});

	await test.step("switch the interface language", async () => {
		const lang = await page.evaluate(() => document.documentElement.lang);
		await page.locator('[data-header-action-group="more"] .header-action-group-toggle').click();
		await page.click("#settingsOpen");
		await page.click("#langToggle");
		await expect.poll(async () => page.evaluate(() => document.documentElement.lang)).not.toBe(lang);
		await page.locator(".settings-dialog .dialog-actions button").click();
		await expect(page.locator(".settings-dialog")).toBeHidden();
	});

	await test.step("the same help is now in the other language", async () => {
		await openHelp(page, "ref");
		const other = await pop(page).locator(".field-help-head").textContent();
		expect(other.trim()).not.toBe(first.trim());
		expect((await pop(page).locator(".field-help-why").textContent()).trim()).not.toBe("");
		await expect(pop(page).locator(".field-help-output")).toContainText("h2.");
	});
});
