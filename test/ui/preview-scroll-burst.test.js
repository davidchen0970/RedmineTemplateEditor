import { test } from "node:test";
import assert from "node:assert/strict";

const burst = async () => await import("../../src/ui/editor/preview-scroll-burst.js");

test("the first render of a burst remembers where the reader was", async () => {
	const { onPreviewReRender, resetPreviewScroll } = await burst();
	resetPreviewScroll();

	const preview = { scrollTop: 120 };
	onPreviewReRender(preview);

	preview.scrollTop = 0;
	onPreviewReRender(preview);
	assert.equal(preview.scrollTop, 120, "a re-render must not throw the reader back to the top");

	preview.scrollTop = 40;
	onPreviewReRender(preview);
	assert.equal(preview.scrollTop, 120, "and it keeps that place for the whole burst, not just the second paint");
});

test("once the paints stop, the next burst anchors on wherever the reader ended up", async (t) => {
	const { onPreviewReRender, resetPreviewScroll } = await burst();
	t.mock.timers.enable({ apis: ["setTimeout"] });
	resetPreviewScroll();

	const preview = { scrollTop: 50 };
	onPreviewReRender(preview);

	preview.scrollTop = 200;
	t.mock.timers.tick(300);
	assert.equal(preview.scrollTop, 50, "releasing the burst lands on the place it was holding");

	preview.scrollTop = 260;
	onPreviewReRender(preview);
	preview.scrollTop = 3;
	onPreviewReRender(preview);
	assert.equal(preview.scrollTop, 260, "the next burst anchors on the new place, not the released one");
});

test("resetting mid-burst hands the position back to the reader", async () => {
	const { onPreviewReRender, resetPreviewScroll } = await burst();
	resetPreviewScroll();

	const preview = { scrollTop: 300 };
	onPreviewReRender(preview);
	resetPreviewScroll();

	preview.scrollTop = 7;
	onPreviewReRender(preview);
	assert.equal(preview.scrollTop, 7, "after a reset the next position is the new anchor");
});

test("a discarded burst cannot come back later and move the pane", async (t) => {
	const { onPreviewReRender, resetPreviewScroll } = await burst();
	t.mock.timers.enable({ apis: ["setTimeout"] });
	resetPreviewScroll();

	const preview = { scrollTop: 400 };
	onPreviewReRender(preview);
	preview.scrollTop = 55;
	resetPreviewScroll();

	t.mock.timers.tick(1000);
	assert.equal(preview.scrollTop, 55, "the pending release was cancelled along with the burst");
});

test("a preview that is not there is nothing to pin", async () => {
	const { onPreviewReRender, resetPreviewScroll } = await burst();
	resetPreviewScroll();

	assert.doesNotThrow(() => onPreviewReRender(null));
	assert.doesNotThrow(() => onPreviewReRender(undefined));
	assert.doesNotThrow(() => onPreviewReRender(null));

	const preview = { scrollTop: 20 };
	onPreviewReRender(preview);
	assert.equal(preview.scrollTop, 20, "the missed calls did not steal the anchor from the real pane");
});
