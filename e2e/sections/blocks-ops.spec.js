import { test, expect } from "@playwright/test";
import { cardBodyInput, typeBody } from "../body-picker.js";

// Block-level operations (up/down move, type switch, add-content), each grounded
// in src/ui/editor/block-renderer.js:
//   [data-bup]/[data-bdown] -> move() (block-renderer.js:140-141), which does
//        slideReorder() then renderAll(); the reorder lands in #out, so assert
//        order via toHaveValue(RegExp) whose retries absorb the animation.
//   [data-btype]             -> onchange (block-renderer.js): applyChoice(block, value) then
//        changed(); the card is rebuilt only when the choice actually changed the block.
//        applyDefaults() used to sit between those two and write the interface's label into the
//        annotation's heading, which is why painting a card could change #out; it is gone, and
//        block-parts-card.test.js pins that rendering writes nothing.
//        Switching back to a language re-renders the card so the annotation group
//        ([data-work-part]) appears again, empty.
//   [data-work-part]         -> the annotation disclosure on the card, closed while it holds nothing
//   [data-add-content]       -> onclick (block-renderer.js:142-146) pushes one
//        more content slot; fill the new [data-cont-index=N] textarea
//        (block-view.js:146) so generator.js:209-217 echoes a second <pre>.
// The porting preset ships zero blocks and section.enabled=false, so every test
// seeds a block through the add-block dialog and checks [data-se] first.
async function seedBlock(page, section, { title = "seed", content = "int x;" } = {}) {
	await section.locator("[data-more-toggle]").first().click();
	await section.locator("[data-more]").first().locator("[data-add]").click();
	const dialog = page.locator("dialog#abDialog");
	await dialog.locator("#abTitle").fill(title);
	await dialog.locator("#abMain textarea").fill(content);
	await dialog.locator("#abForm button[type=submit]").click();
	await expect(dialog).toBeHidden();
}

// Porting renders only enabled sections (generator.js:134-143), so a block only
// reaches #out once its section checkbox is checked.
async function enableFirstSection(page) {
	await page.locator("#sections .section").first().locator("[data-se]").first().check();
}

test("block move up/down swaps block order in the section", async ({ page }) => {
	await test.step("open the editor and seed two distinguishable blocks", async () => {
		await page.goto("/");
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int a;" });
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int b;" });
		await enableFirstSection(page);
	});
	const blocks = page.locator("#sections [data-block]");
	await test.step("seed both implementation blocks in order", async () => {
		await expect(blocks).toHaveCount(2);
	});
	await test.step("b then bdown: a is emitted before b initially", async () => {
		await expect(page.locator("#out")).toHaveValue(/int a;[\s\S]*int b;/);
	});
	await test.step("move the first block down one slot", async () => {
		await blocks.first().locator("[data-bdown]").click();
	});
	await test.step("the Textile output swaps to b before a", async () => {
		// move() swaps then renderAll; toHaveValue retries until #out settles.
		await expect(page.locator("#out")).toHaveValue(/int b;[\s\S]*int a;/);
	});
});

// The code body owns the annotation, the prose body does not: switching away removes the group,
// switching back brings it empty — an annotation nobody typed must not reach the output, which is
// what the placeholder path used to do here.
test("switching the body re-applies the code defaults and brings an empty annotation back", async ({ page }) => {
	await test.step("open the editor and seed one block in an enabled section", async () => {
		await page.goto("/");
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int x;" });
		await enableFirstSection(page);
	});
	const block = page.locator("#sections [data-block]").first();
	await test.step("switch to the prose body: the annotation group disappears", async () => {
		await typeBody(cardBodyInput(block), "只有文字");
		await expect(page.locator("#sections [data-block]").first().locator("[data-work]")).toHaveCount(0);
	});
	await test.step("switch back to a language: the annotation is there again, and empty", async () => {
		await typeBody(cardBodyInput(page.locator("#sections [data-block]").first()), "c");
		await expect(page.locator("#sections [data-block]").first().locator("[data-work]")).toHaveValue("");
	});
	await test.step("an empty annotation prints no box, typed text prints one", async () => {
		await expect(page.locator("#out")).toHaveValue(/<pre><code class="c">\nint x;/);
		await expect(page.locator("#out")).not.toHaveValue(/\{\{collapse\(/);
		const card = page.locator("#sections [data-block]").first();
		const group = card.locator("[data-work-part]");
		if (!(await group.evaluate((el) => el.open))) await group.locator("summary").click();
		const annotation = card.locator("[data-work]");
		await annotation.fill("/home/work/build");
		await expect(page.locator("#out")).toHaveValue(/\{\{collapse\([\s\S]*\/home\/work\/build/);
	});
});

test("add content pushes a second content segment into the block output", async ({ page }) => {
	await test.step("open the editor and seed one block in an enabled section", async () => {
		await page.goto("/");
		await seedBlock(page, page.locator("#sections .section").first(), { content: "int x;" });
		await enableFirstSection(page);
	});
	const block = page.locator("#sections [data-block]").first();
	await test.step("expand the freshly seeded block body", async () => {
		// enableFirstSection re-renders without openBlockId, which collapses the
		// new block (block-view.js:106-118 setOpen open=false), hiding the
		// [data-add-content] button behind the block-summary. Open it first and
		// assert via the toggle's aria so the click below stays actionnable.
		const toggle = block.locator("[data-block-toggle]");
		if ((await toggle.getAttribute("aria-expanded")) !== "true") {
			await toggle.click();
		}
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
	});
	await test.step("add a second content slot", async () => {
		await block.locator("[data-add-content]").click();
		// implementation + add-content push {content:"",lang} (block-renderer.js:143);
		// renderContents re-renders both textareas (block-view.js:131-148).
		await expect(block.locator("[data-cont-index]")).toHaveCount(2);
	});
	await test.step("fill the new slot so it survives the empty-content filter", async () => {
		// generator.js:196 filters empty contents, so fill slot #2 before checking #out.
		await block.locator('[data-cont-index="1"]').fill("int y;");
	});
	await test.step("the Textile output now carries two code segments", async () => {
		await expect(page.locator("#out")).toHaveValue(/int x;[\s\S]*int y;/);
	});
});
