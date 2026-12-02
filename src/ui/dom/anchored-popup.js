// A popup that hangs on document.body instead of inside the control that opens it, so it can
// escape that control's transform / overflow clipping (a block card animates its height, and a
// menu inside it would be cut off).
//
// Hanging on body costs three things the browser would otherwise do for free, and they are the
// whole reason this module exists:
//   - the popup must be re-anchored on every scroll, because it no longer moves with its owner
//   - it must flip above the anchor when the bottom of the viewport is too close
//   - it must be clamped horizontally when the anchor sits near an edge
//
// The block "more" menu and the body/language picker both need exactly this. main.js has a
// third, smaller copy for the section menu (.more-items): it is positioned by CSS inside its own
// box, so it only ever needed the flip rule — and the comment on its anchorMoreItems() documents
// the jitter bug a careless flip causes. That is why the measurements below read the popup's
// layout box rather than its animated rect.
export function createAnchoredPopup({ className, flipClass = "flip", gap = 4, margin = 6 } = {}) {
	let element = null;
	let anchor = null;
	let flipped = false;

	// Measure the popup's untransformed box (offsetWidth/offsetHeight), never its own
	// getBoundingClientRect(): the popup opens with a scale-in animation, so its rendered rect is
	// mid-transform and a flip decided from it can change on the next pass. This is the bug the
	// section menu in main.js documents — it jittered up and down forever because it measured its
	// own animated bounds and, once flipped, decided it "fit" again.
	function reposition() {
		if (!element || element.hidden || !anchor) return;
		const rect = anchor.getBoundingClientRect();
		const width = element.offsetWidth;
		const height = element.offsetHeight;
		let top = rect.bottom + gap;
		let nextFlipped = false;
		if (top + height > window.innerHeight - margin) {
			top = rect.top - gap - height;
			if (top < margin) top = margin;
			nextFlipped = true;
		}
		let left = rect.right - width;
		if (left < margin) left = margin;
		if (left + width > window.innerWidth - margin) {
			left = window.innerWidth - margin - width;
			if (left < margin) left = margin;
		}
		// Only replay the flip animation when the direction actually changes.
		if (nextFlipped !== flipped) {
			flipped = nextFlipped;
			element.classList.remove(flipClass);
			if (flipped) {
				void element.offsetWidth;
				element.classList.add(flipClass);
			}
		}
		element.style.left = `${left}px`;
		element.style.top = `${Math.max(margin, top)}px`;
	}

	function mount() {
		if (element) return element;
		element = document.createElement("div");
		element.className = className;
		element.hidden = true;
		document.body.appendChild(element);
		return element;
	}

	return {
		element: mount,
		// The mounted node, or null while it has never been opened: callers that clear the
		// popup's content on close must not be the reason it gets created.
		get current() {
			return element;
		},
		get anchorElement() {
			return anchor;
		},
		// Anchor first, then measure: the popup has to be laid out to know its own size, so it
		// is unhid before placing and placed once more if the content arrived after show().
		show(anchorElement) {
			anchor = anchorElement;
			mount().hidden = false;
			reposition();
			window.addEventListener("scroll", reposition, true);
			window.addEventListener("resize", reposition);
			return element;
		},
		hide() {
			if (!element) return;
			element.hidden = true;
			element.classList.remove(flipClass);
			anchor = null;
			flipped = false;
			window.removeEventListener("scroll", reposition, true);
			window.removeEventListener("resize", reposition);
		},
		place: reposition,
	};
}
