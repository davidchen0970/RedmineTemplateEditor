import { test, expect } from "@playwright/test";
import { bodyList, cardBodyInput, dialogBodyInput, openAddBlock, openBodyList, openSectionBody, pickBody, settle, typeBody } from "../body-picker.js";

async function settled(page, selector) {
	await page.waitForFunction((target) => {
		const el = document.querySelector(target);
		return el && el.getAnimations().every((animation) => animation.playState === "finished");
	}, selector);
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

test("the list belongs to its field: inside the dialog, under the field, showing everything", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("open the list", async () => {
		await openBodyList(page, dialog);
		await expect(dialog.locator("#abBody")).toHaveAttribute("aria-expanded", "true");
	});

	const list = bodyList(page);

	await test.step("expect every choice, not the ones matching what is typed", async () => {
		const offered = await list.locator(".combo-value").allInnerTexts();
		for (const language of ["c", "cpp", "python", "shell", "diff", "log", "json", "yaml"]) {
			expect(offered).toContain(language);
		}
		const groups = list.locator('[role="group"]');
		await expect(groups).toHaveCount(2);
		const sizes = await Promise.all((await groups.all()).map(async (group) => (await group.locator(".combo-option").count())));
		expect(sizes, "three bodies that have no language, then the suggested languages").toEqual([3, 8]);
	});

	await test.step("expect it drawn under the field, inside the dialog", async () => {
		await settled(page, ".body-combo");
		const box = await list.boundingBox();
		const field = await dialog.locator("#abBody").boundingBox();
		const frame = await dialog.boundingBox();
		expect(box.y, "below the field rather than at the viewport origin").toBeGreaterThan(field.y);
		expect(box.x, "inside the dialog's left edge").toBeGreaterThanOrEqual(frame.x - 1);
		expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
		expect(box.y + box.height, "and none of it hanging out of the dialog").toBeLessThanOrEqual(frame.y + frame.height + 1);
	});

	await test.step("typing narrows it and offers the word as a language", async () => {
		await dialog.locator("#abBody").fill("");
		await dialog.locator("#abBody").pressSequentially("dts");
		await expect(list.locator(".combo-option")).toHaveCount(1);
		await expect(list.locator(".combo-value")).toContainText("dts");
	});

	await test.step("Escape closes the list and keeps the dialog", async () => {
		await page.keyboard.press("Escape");
		await expect(list).toBeHidden();
		await expect(dialog).toBeVisible();
		await expect(dialog.locator("#abBody")).toHaveValue("dts", "the word is still there to carry on with");
	});

	await test.step("picking a row fills the field without adding the block", async () => {
		await pickBody(page, dialog, "python");
		await expect(dialog.locator("#abBody")).toHaveValue("python");
		await expect(dialog).toBeVisible();
		await dialog.locator("#abMain textarea").fill("print(1)");
		await submit(dialog);
	});

	await test.step("expect the picked language in the output", async () => {
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="python">\nprint\(1\)/);
	});
});

test("the same field switches to a body of its own", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("pick shell", async () => {
		await dialog.locator("#abTitle").fill("開機流程");
		await expect(dialog.locator("#abTitle")).toHaveAttribute("placeholder", "api.c");
		await typeBody(dialogBodyInput(dialog), "shell");
		await expect(dialog.locator("#abTitle")).toHaveValue("開機流程");
		await expect(dialog.locator("#abTitle")).not.toHaveAttribute("placeholder", "api.c");
	});

	await test.step("add it and expect a shell box with no annotation", async () => {
		await dialog.locator("#abMain textarea").fill("systemctl status obmc-console@ttyS0.service");
		await submit(dialog);
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="shell">\nsystemctl status/);
		await expect(page.locator("#out")).not.toHaveValue(/\{\{collapse\(/);
	});
});

test("changing the language on an existing block re-tags its code box", async ({ page }) => {
	await test.step("open the add-block dialog and add a code block with an annotation", async () => {
		const dialog = await openAddBlock(page);
		await dialog.locator("#abTitle").fill("api.c");
		await dialog.locator("#abMain textarea").fill("int x;");
		await dialog.locator("#abExtraWrap").locator("summary").click();
		await dialog.locator('[data-ab="workPathTitle"]').fill("build dir");
		await dialog.locator('[data-ab="workPath"]').fill("/home/work/build");
		await submit(dialog);
	});

	await test.step("pick cpp from the card's own list", async () => {
		const block = page.locator("#sections [data-block]").first();
		await expect(cardBodyInput(block)).toHaveValue("c");
		await openBodyList(page, block);
		await expect(page.locator("body > .body-combo")).toBeVisible();
		await bodyList(page).locator(".combo-option")
			.filter({ has: page.locator('.combo-value:text-is("cpp")') })
			.click();
	});

	await test.step("expect the new tag with its annotation still attached", async () => {
		await expect(page.locator("#sections [data-block]").first().locator("[data-btype]")).toHaveValue("cpp");
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="cpp">\nint x;/);
		await expect(page.locator("#out")).toHaveValue(/\{\{collapse\(build dir\)/);
	});
});

test("a narrow window holds the list inside the dialog instead of scrolling sideways", async ({ page }) => {
	await page.setViewportSize({ width: 586, height: 900 });
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("open the list", async () => {
		await openBodyList(page, dialog);
		await settled(page, ".body-combo");
	});

	await test.step("expect the dialog not to scroll sideways", async () => {
		const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
		expect(overflow, "no horizontal scrollbar appeared").toBeLessThanOrEqual(0);
	});

	await test.step("expect the whole list inside the dialog", async () => {
		const box = await bodyList(page).boundingBox();
		const frame = await dialog.boundingBox();
		expect(box.x).toBeGreaterThanOrEqual(frame.x - 1);
		expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
		expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
	});
});

test("the toggle closes the list it just opened", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));
	const list = bodyList(page);

	await test.step("open it with ▾", async () => {
		await dialog.locator(".combo-toggle").click();
		await expect(list).toBeVisible();
	});

	await test.step("press ▾ again", async () => {
		await dialog.locator(".combo-toggle").click();
		await expect(list).toBeHidden();
		await expect(dialog.locator("#abBody")).toHaveAttribute("aria-expanded", "false");
	});

	await test.step("and it opens a third time", async () => {
		await dialog.locator(".combo-toggle").click();
		await expect(list).toBeVisible();
	});

	await test.step("clicking outside the list closes it", async () => {
		await dialog.locator(".dialog-head").click();
		await expect(list).toBeHidden();
		await expect(dialog).toBeVisible();
	});
});

test("no folding for a new block, and a stored fold can still be undone", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog on a code body", () => openAddBlock(page));

	await test.step("the dialog asks nothing about folding", async () => {
		await expect(dialog.locator("#abFold")).toHaveCount(0);
		await expect(dialog.locator("#abFoldWrap")).toHaveCount(0);
	});

	await test.step("add a block with an annotation: one box, no fold row", async () => {
		await dialog.locator("#abExtraWrap").locator("summary").click();
		await dialog.locator('[data-ab="workPath"]').fill("/home/work/build");
		await dialog.locator("#abMain textarea").fill("int x;");
		await submit(dialog);
		const block = page.locator("#sections [data-block]").first();
		await expect(block.locator("[data-b-fold]")).toHaveCount(0);
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(/\{\{collapse\([\s\S]*\/home\/work\/build/);
	});

	await test.step("store a fold the way an old note has one", async () => {
		await page.evaluate(() => {
			const key = Object.keys(localStorage).find((k) => {
				try { return JSON.parse(localStorage.getItem(k))?.sections?.length; } catch { return false; }
			});
			const state = JSON.parse(localStorage.getItem(key));
			const block = state.sections.flatMap((s) => s.blocks).find((b) => b.type === "implementation");
			block.fold = true;
			localStorage.setItem(key, JSON.stringify(state));
		});
		await page.reload();
		await page.waitForTimeout(300);
	});

	await test.step("its card shows the switch and the badge, and unchecking clears both", async () => {
		const section = page.locator("#sections .section").first();
		await openSectionBody(page, section);
		const block = section.locator("[data-block]").first();
		const toggle = block.locator("[data-block-toggle]");
		if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
		await settle(page, "#sections [data-block]");
		await expect(block.locator(".block-fold-label")).toBeVisible();
		const foldSwitch = block.locator("[data-b-fold]");
		await expect(foldSwitch).toBeChecked();
		await foldSwitch.click();
		await expect(block.locator("[data-b-fold]")).toHaveCount(0);
		await expect(block.locator(".block-fold-label")).toHaveCount(0);
		await expect(page.locator("#out")).not.toHaveValue(/\{\{collapse\(detail\)/);
		await expect(page.locator("#out")).toHaveValue(/\{\{collapse\([\s\S]*\/home\/work\/build/);
	});
});

test("every field a card shows is the same box", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog and add a code block", () => openAddBlock(page));
	await dialog.locator("#abMain textarea").fill("int x;");
	await submit(dialog);

	const card = page.locator("#sections [data-block]").first();
	const toggle = card.locator("[data-block-toggle]");
	if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
	await card.locator("[data-work-part] > summary").click();

	const styles = await card.evaluate((el) => {
		const fields = ["[data-btitle]", "[data-work-title]", "[data-work]", "[data-b-intro]", "[data-cont-index]", "[data-b-outro]"];
		const read = (sel) => {
			const node = el.querySelector(sel);
			const cs = getComputedStyle(node);
			return {
				box: [cs.borderTopWidth, cs.borderTopStyle, cs.borderTopLeftRadius, cs.paddingTop, cs.paddingLeft, cs.backgroundColor].join(" "),
				font: `${cs.fontSize} ${cs.lineHeight}`,
				multiline: node.tagName === "TEXTAREA",
			};
		};
		return fields.map(read);
	});
	const boxes = new Set(styles.map((style) => style.box));
	expect(boxes.size, `每個欄位同一個框：\n${styles.map((s) => s.box).join("\n")}`).toBe(1);
	const fonts = new Set(styles.filter((style) => style.multiline).map((style) => style.font));
	expect(fonts.size, `三個段落框與主體框同一字級：\n${[...fonts].join("\n")}`).toBe(1);
});

test("the parts reach the output around the body", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));

	await test.step("write a lead-in, a body and a closing paragraph", async () => {
		await typeBody(dialogBodyInput(dialog), "log");
		await dialog.locator("#abTitle").fill("重試前");
		await dialog.locator("#abIntroWrap").locator("summary").click();
		await dialog.locator("#abIntro").fill("先確認服務在跑");
		await dialog.locator("#abMain textarea").fill("obmc-console[412]: client connected");
		await dialog.locator("#abOutroWrap").locator("summary").click();
		await dialog.locator("#abOutro").fill("回程超過 3 秒就回頭看 UART");
		await submit(dialog);
	});

	await test.step("expect the three parts in order", async () => {
		await enableFirstSection(page);
		await expect(page.locator("#out")).toHaveValue(
			/# 重試前\n先確認服務在跑\n <pre><code class="log">\nobmc-console\[412\]: client connected<\/code><\/pre>\n回程超過 3 秒就回頭看 UART/,
		);
	});
});

// Clicks the summary and watches the box from inside the page, frame by frame. An animation
// starts at its first keyframe, so a single frame after the click can still read the starting
// height; what proves the slide is a height in between, somewhere in the run.
const FRAMES = 6;

const sampleSlide = (box) =>
	box.evaluate(async (element, frames) => {
		const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
		for (let idle = 0; idle < 120; idle += 1) {
			if (!document.getAnimations().some((animation) => animation.playState !== "finished")) break;
			await nextFrame();
		}
		const before = element.getBoundingClientRect().height;
		element.querySelector("summary").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

		const series = [];
		let animated = 0;
		let sliding = false;
		let openDuring = false;
		for (let frame = 0; frame < frames; frame += 1) {
			await nextFrame();
			series.push(element.getBoundingClientRect().height);
			animated = Math.max(animated, element.getAnimations().length);
			sliding = sliding || element.classList.contains("is-sliding");
			openDuring = openDuring || element.open;
		}

		element.getAnimations().forEach((animation) => animation.finish());
		await nextFrame();
		return {
			before,
			series,
			animated,
			sliding,
			openDuring,
			after: element.getBoundingClientRect().height,
			open: element.open,
			slidingLeft: element.classList.contains("is-sliding"),
		};
	}, FRAMES);

const between = (series, low, high) => series.filter((height) => height > low && height < high);

test("the lead-in and closing boxes slide instead of snapping open", async ({ page }) => {
	const dialog = await test.step("open the add-block dialog", () => openAddBlock(page));
	const box = dialog.locator("#abIntroWrap");

	const opened = await test.step("expect the box to pass through heights in between", () => sampleSlide(box));
	const closedHeight = opened.before;
	const openHeight = opened.after;

	expect(closedHeight, "the closed box is the summary alone").toBeGreaterThan(0);
	expect(openHeight, "the open box holds the textarea too").toBeGreaterThan(closedHeight);
	expect(opened.animated, "the slide is one animation on the box itself").toBe(1);
	expect(between(opened.series, closedHeight, openHeight).length, `heights between the two states: ${opened.series}`).toBeGreaterThan(0);
	expect(opened.sliding, "the box clips only while the slide runs").toBe(true);
	expect(opened.open, "the details is open once it lands").toBe(true);
	expect(opened.slidingLeft, "and the clip goes when the animation does").toBe(false);

	const closed = await test.step("expect the closing to keep the text on screen while it collapses", () => sampleSlide(box));

	expect(closed.before, "it starts from the open height").toBeCloseTo(openHeight, 0);
	expect(closed.openDuring, "open stays true until the collapse is over, or the text would vanish at once").toBe(true);
	expect(between(closed.series, closed.after, closed.before).length, `heights between the two states: ${closed.series}`).toBeGreaterThan(0);
	expect(closed.open, "and only then does it close").toBe(false);
	expect(closed.after, "it lands back on the closed height").toBeCloseTo(closedHeight, 0);
	expect(closed.slidingLeft).toBe(false);

	await test.step("expect the text still to be editable afterwards", async () => {
		await box.locator("summary").click();
		await dialog.locator("#abIntro").fill("先確認服務在跑");
		await expect(dialog.locator("#abIntro")).toHaveValue("先確認服務在跑");
	});

	const snapped = await test.step("expect a reader who asked for less motion to get no slide", async () => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		const sample = await sampleSlide(box);
		await page.emulateMedia({ reducedMotion: null });
		return sample;
	});

	expect(snapped.animated, "nothing is animated").toBe(0);
	expect(snapped.series[0], "the box is simply already there").toBeCloseTo(snapped.after, 0);
	expect(snapped.sliding, "and it never clips").toBe(false);
});

test("a part box on a block card slides the same way", async ({ page }) => {
	await test.step("add a block so a card exists", async () => {
		const dialog = await openAddBlock(page);
		await typeBody(dialogBodyInput(dialog), "log");
		await dialog.locator("#abTitle").fill("摺疊測試");
		await dialog.locator("#abForm button[type=submit]").click();
		await expect(dialog).toBeHidden();
	});

	await test.step("expect the card to be expanded", async () => {
		const card = page.locator("#sections .block").first();
		const toggle = card.locator("[data-block-toggle]");
		if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
		await expect(card.locator(".block-collapsible")).toBeVisible();
	});

	const opened = await test.step("expect its lead-in box to grow over frames", () =>
		sampleSlide(page.locator("#sections .block details.block-part").first()));

	expect(opened.animated).toBe(1);
	expect(between(opened.series, opened.before, opened.after).length, `heights between the two states: ${opened.series}`).toBeGreaterThan(0);
	expect(opened.after, "the card's box ends open at its natural height").toBeGreaterThan(opened.before);
	expect(opened.open).toBe(true);
});
