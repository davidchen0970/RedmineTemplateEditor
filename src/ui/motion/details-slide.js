// The lead-in and closing-paragraph boxes are <details>, and a closed <details> renders none of
// its content, so there is nothing for a CSS height transition to travel over. This drives the
// box's own height instead: measure both states, animate between them, and only then let
// `open` land where the user asked.
//
// It deliberately does not use ::details-content or interpolate-size: neither exists in
// Firefox here, and a height of `auto` that cannot be interpolated is exactly the no-animation
// behaviour this module exists to remove.
import { PARTS_EASE, PARTS_MS } from "./timing.js";

const PART_SELECTOR = ".block-part";
const SLIDING_CLASS = "is-sliding";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

// Everything is read through the element's own window, so a test with its own document drives
// the same code the browser does.
const viewOf = (element) => element.ownerDocument?.defaultView ?? globalThis;

function prefersReducedMotion(element) {
	const view = viewOf(element);
	return typeof view.matchMedia === "function" && view.matchMedia(REDUCED_MOTION).matches;
}

// jsdom and any browser without the Web Animations API get the plain toggle: the box still
// opens and closes, it just arrives there in one frame.
function canAnimate(element) {
	return typeof element.animate === "function" && typeof element.getAnimations === "function";
}

function boxHeight(element) {
	return element.getBoundingClientRect().height;
}

// The chrome a `.block-part[open]` adds besides height - its bottom padding and its fill - so the
// end of a collapse matches what a closed box would look like from the stylesheet anyway.
function lookOf(element) {
	const style = viewOf(element).getComputedStyle(element);
	return { paddingBottom: style.paddingBottom, backgroundColor: style.backgroundColor };
}

function stateOf(element, open) {
	element.open = open;
	return { height: boxHeight(element), ...lookOf(element) };
}

function runningAnimations(element) {
	return typeof element.getAnimations === "function" ? [...element.getAnimations()] : [];
}

export function slidePart(details, opening) {
	if (!canAnimate(details) || prefersReducedMotion(details)) {
		details.open = opening;
		return null;
	}

	// Where the box actually is right now, which is mid-flight when the user clicks again.
	const from = { height: boxHeight(details), ...lookOf(details) };
	runningAnimations(details).forEach((animation) => animation.cancel());

	// Both states, measured in one task so nothing paints in between. Closing leaves `open`
	// true: the content has to stay in the layout for a collapse to be visible at all.
	const closed = stateOf(details, false);
	const open = stateOf(details, true);
	const to = opening ? open : closed;

	details.classList.add(SLIDING_CLASS);
	const animation = details.animate(
		[
			{ height: `${from.height}px`, paddingBottom: from.paddingBottom, backgroundColor: from.backgroundColor },
			{ height: `${to.height}px`, paddingBottom: to.paddingBottom, backgroundColor: to.backgroundColor },
		],
		{ duration: PARTS_MS, easing: PARTS_EASE },
	);
	const settle = () => details.classList.remove(SLIDING_CLASS);
	animation.onfinish = settle;
	animation.oncancel = settle;
	if (!opening) animation.finished.then(() => { details.open = false; }, () => {});
	return animation;
}

// One listener for the whole document: block cards are rebuilt on every render, and the dialog
// reuses one set of boxes, so neither can hold the wiring itself.
export function setupDetailsSlide(root = document) {
	root.addEventListener("click", (event) => {
		if (event.defaultPrevented || (event.button ?? 0) !== 0) return;
		const summary = event.target?.closest?.("summary");
		if (!summary) return;
		const details = summary.closest(PART_SELECTOR);
		if (!details) return;
		event.preventDefault();
		slidePart(details, !details.open);
	});
	return root;
}
