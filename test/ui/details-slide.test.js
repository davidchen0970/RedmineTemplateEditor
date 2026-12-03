import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";
import { setupDetailsSlide } from "../../src/ui/motion/details-slide.js";
import { PARTS_EASE, PARTS_MS } from "../../src/ui/motion/timing.js";

const MARKUP = `
	<details class="block-part" id="part">
		<summary class="field-collapse">lead-in</summary>
		<textarea></textarea>
	</details>
	<details id="plain"><summary>not a part box</summary><span>x</span></details>
`;

const tick = (w) => new Promise((resolve) => w.setTimeout(resolve, 0));
const clickSummary = (part, init) => {
	const summary = part.querySelector("summary");
	const event = new (summary.ownerDocument.defaultView.MouseEvent)("click", { bubbles: true, cancelable: true, ...init });
	summary.dispatchEvent(event);
	return event;
};

// A <details> has no layout in jsdom, so the box reports the heights the browser would: the
// summary alone when closed, the summary plus its textarea when open.
function giveItHeights(part, { closed, open }) {
	part.getBoundingClientRect = () => ({ height: part.open ? open : closed });
	part.open = false;
}

// jsdom has no Web Animations API. This stands in for the parts slidePart() touches: the
// finished/cancelled handshake and getAnimations().
function installWAAPI(w) {
	const running = new Map();
	const forget = (element, animation) =>
		running.set(element, (running.get(element) || []).filter((item) => item !== animation));

	w.Element.prototype.animate = function (frames, options) {
		const element = this;
		let settle;
		let fail;
		const animation = {
			frames,
			options,
			state: "running",
			onfinish: null,
			oncancel: null,
			finished: new Promise((resolve, reject) => {
				settle = () => {
					animation.state = "finished";
					forget(element, animation);
					animation.onfinish?.();
					resolve();
				};
				fail = (error) => {
					animation.state = "cancelled";
					forget(element, animation);
					animation.oncancel?.();
					reject(error);
				};
			}),
			finish() {
				settle();
			},
			cancel() {
				if (animation.state === "running") fail(new Error("cancelled"));
			},
		};
		animation.finished.catch(() => {});
		running.set(element, [...(running.get(element) || []), animation]);
		return animation;
	};
	w.Element.prototype.getAnimations = function () {
		return [...(running.get(this) || [])];
	};
	return { of: (element) => running.get(element) || [] };
}

test("a click opens the part box, and the next click closes it", async () => {
	const { w } = makeDom(MARKUP);
	setupDetailsSlide(w.document);
	const part = w.document.getElementById("part");

	clickSummary(part);
	assert.equal(part.open, true, "jsdom has no Web Animations API, so the box just gets there");
	assert.equal(part.classList.contains("is-sliding"), false, "and there is nothing to clip while it does");

	clickSummary(part);
	assert.equal(part.open, false);
});

test("a summary that is not one of the part boxes is left to the browser", async () => {
	const { w } = makeDom(MARKUP);
	setupDetailsSlide(w.document);
	const plain = w.document.getElementById("plain");

	const event = clickSummary(plain);

	assert.equal(event.defaultPrevented, false, "nothing is claimed on a box this module is not about");
	assert.equal(plain.open, true, "and its own toggle still works, unanimated");
});

test("a click that is not the left button starts no slide", async () => {
	const { w } = makeDom(MARKUP);
	const waapi = installWAAPI(w);
	const part = w.document.getElementById("part");
	giveItHeights(part, { closed: 44, open: 120 });
	setupDetailsSlide(w.document);

	const event = clickSummary(part, { button: 1 });

	assert.equal(event.defaultPrevented, false, "a middle click is not ours to interpret");
	assert.deepEqual(waapi.of(part), [], "so nothing is animated");
});

test("opening animates the box from the closed height to the open one", async () => {
	const { w } = makeDom(MARKUP);
	const waapi = installWAAPI(w);
	const part = w.document.getElementById("part");
	giveItHeights(part, { closed: 44, open: 120 });
	setupDetailsSlide(w.document);

	clickSummary(part);

	const animations = waapi.of(part);
	assert.equal(animations.length, 1, "one animation, on the box itself");
	assert.equal(animations[0].frames[0].height, "44px");
	assert.equal(animations[0].frames[1].height, "120px");
	assert.equal(animations[0].options.duration, PARTS_MS);
	assert.equal(animations[0].options.easing, PARTS_EASE);
	assert.ok(animations[0].frames[0].paddingBottom, "the bottom padding travels with the height");
	assert.equal(part.open, true, "the content is in the layout for the whole slide");
	assert.ok(part.classList.contains("is-sliding"), "and the box clips while it grows");

	animations[0].finish();
	await tick(w);
	assert.equal(part.open, true);
	assert.equal(part.classList.contains("is-sliding"), false, "the clip goes when the slide does");
});

test("closing keeps the content on screen until the box has finished collapsing", async () => {
	const { w } = makeDom(MARKUP);
	const waapi = installWAAPI(w);
	const part = w.document.getElementById("part");
	giveItHeights(part, { closed: 44, open: 120 });
	part.open = true;
	setupDetailsSlide(w.document);

	clickSummary(part);

	const animations = waapi.of(part);
	assert.equal(animations.length, 1);
	assert.equal(animations[0].frames[0].height, "120px");
	assert.equal(animations[0].frames[1].height, "44px");
	assert.equal(part.open, true, "open is still true, or the collapse would show an empty box");
	assert.ok(part.classList.contains("is-sliding"));

	animations[0].finish();
	await tick(w);

	assert.equal(part.open, false, "and only now does it close");
	assert.equal(part.classList.contains("is-sliding"), false);
});

test("clicking again mid-slide takes over the box instead of fighting it", async () => {
	const { w } = makeDom(MARKUP);
	const waapi = installWAAPI(w);
	const part = w.document.getElementById("part");
	giveItHeights(part, { closed: 44, open: 120 });
	setupDetailsSlide(w.document);

	clickSummary(part);
	const first = waapi.of(part)[0];
	clickSummary(part);

	assert.equal(first.state, "cancelled", "the slide in flight is dropped");
	const second = waapi.of(part)[0];
	assert.equal(second.frames[0].height, "120px", "the new slide starts from where the box is");
	assert.equal(second.frames[1].height, "44px");
	second.finish();
	await tick(w);
	assert.equal(part.open, false);
});

test("a reader who asked for less motion gets the box without the slide", async () => {
	const { w } = makeDom(MARKUP);
	const waapi = installWAAPI(w);
	Object.defineProperty(w, "matchMedia", { configurable: true, value: () => ({ matches: true }) });
	const part = w.document.getElementById("part");
	giveItHeights(part, { closed: 44, open: 120 });
	setupDetailsSlide(w.document);

	clickSummary(part);

	assert.equal(part.open, true, "it still opens");
	assert.deepEqual(waapi.of(part), [], "it just does not animate on the way");
});

test("a box rebuilt by a later render is still wired", async () => {
	const { w } = makeDom(MARKUP);
	setupDetailsSlide(w.document);
	const original = w.document.getElementById("part");

	const rebuilt = w.document.createElement("div");
	rebuilt.innerHTML = original.outerHTML;
	original.replaceWith(rebuilt.firstElementChild);

	clickSummary(w.document.getElementById("part"));

	assert.equal(w.document.getElementById("part").open, true, "the wiring is on the document, not the node");
});
