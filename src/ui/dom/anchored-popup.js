// A popup that hangs outside the control that opens it — on document.body, or on the <dialog> the
// control lives in — so it can escape that control's transform / overflow clipping (a block card
// animates its height, and a menu inside it would be cut off).
//
// Hanging outside costs four things the browser would otherwise do for free, and they are the
// whole reason this module exists:
//   - the popup must be re-anchored on every scroll, because it no longer moves with its owner
//   - it must flip above the anchor when the bottom of its box is too close
//   - it must be clamped inside that box: the viewport on a page, the dialog when it was opened
//     from one, because a popup wider than its dialog makes the dialog scroll sideways and drags
//     the fields off screen with it
//   - it must be re-placed when an ancestor's animation makes that ancestor its containing block
//
// The block "more" menu and the body/language picker both need exactly this. main.js has a
// third, smaller copy for the section menu (.more-items): it is positioned by CSS inside its own
// box, so it only ever needed the flip rule — and the comment on its anchorMoreItems() documents
// the jitter bug a careless flip causes. That is why the measurements below read the popup's
// layout box rather than its animated rect.
export function createAnchoredPopup({ className, flipClass = "flip", gap = 4, margin = 6 } = {}) {
	let element = null;
	let anchor = null;
	let host = null;
	let flipped = false;

	// What the popup has to stay inside: the viewport when it hangs on body, the host's own box when
	// it hangs inside a <dialog>. Overflowing the dialog does not just look wrong — the dialog
	// scrolls, and a dialog that grows a sideways scrollbar takes its fields off screen with it.
	function bounds() {
		if (!host || host === document.body) {
			return { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
		}
		const rect = host.getBoundingClientRect();
		return { top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom };
	}

	// Measure the popup's untransformed box (offsetWidth/offsetHeight), never its own
	// getBoundingClientRect(): the popup opens with a scale-in animation, so its rendered rect is
	// mid-transform and a flip decided from it can change on the next pass. This is the bug the
	// section menu in main.js documents — it jittered up and down forever because it measured its
	// own animated bounds and, once flipped, decided it "fit" again.
	function reposition() {
		// A card that is re-rendered while its menu is open takes the anchor away with it; a
		// popup left hanging where its owner used to be is worse than one that closes.
		if (!element || element.hidden || !anchor) return;
		if (!anchor.isConnected) {
			api.hide();
			return;
		}
		const rect = anchor.getBoundingClientRect();
		const box = bounds();
		const floor = box.top + margin;
		const ceiling = box.bottom - margin;
		const wall = box.left + margin;
		const width = element.offsetWidth;
		const height = element.offsetHeight;
		let top = rect.bottom + gap;
		let nextFlipped = false;
		if (top + height > ceiling) {
			top = rect.top - gap - height;
			if (top < floor) top = floor;
			nextFlipped = true;
		}
		let left = rect.right - width;
		if (left < wall) left = wall;
		if (left + width > box.right - margin) {
			left = Math.max(wall, box.right - margin - width);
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
		element.style.top = `${Math.max(floor, top)}px`;
	}

	// Which element the popup hangs on: the nearest <dialog> when the anchor is inside one,
	// otherwise body. Not a stylistic choice — a modal dialog is rendered in the top layer, and
	// anything outside it paints underneath no matter its z-index. Measured in both Blink and
	// Gecko: a position:fixed element appended to body, and even an element opened with
	// showPopover(), both hit-test as the dialog's own content while the dialog is modal. A fixed
	// child OF the dialog is the one arrangement that lands where it is told to.
	function hostFor(anchorElement) {
		const dialog = anchorElement && typeof anchorElement.closest === "function"
			? anchorElement.closest("dialog")
			: null;
		return dialog || document.body;
	}

	function mount() {
		if (!element) {
			element = document.createElement("div");
			element.className = className;
			element.hidden = true;
			document.body.appendChild(element);
		}
		return element;
	}

	// The host's own transform makes it the containing block for fixed-position descendants, so a
	// popup opened during the host's entrance animation is placed against the host instead of the
	// viewport and lands in the wrong corner. dialog[open] no longer *keeps* that transform (see
	// motion.css), but it does have one while animating — so place again when it settles.
	function placeWhenHostSettles(hostElement) {
		if (typeof hostElement.getAnimations !== "function") return;
		const wasOpen = () => element && !element.hidden;
		for (const animation of hostElement.getAnimations()) {
			if (!animation || typeof animation.finished?.then !== "function") continue;
			animation.finished.then(() => {
				if (wasOpen()) reposition();
			}, () => { /* cancelled: another pass will come */ });
		}
	}

	const api = {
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
			const node = mount();
			host = hostFor(anchorElement);
			if (node.parentElement !== host) host.appendChild(node);
			node.hidden = false;
			// Tell the popup how wide the box it must stay inside is, so CSS can cap it against
			// both that and its own design maximum (see .body-combo). A popup wider than its dialog
			// would be clamped back inside anyway, and would have pushed the dialog into scrolling.
			const inner = (host === document.body ? window.innerWidth : host.getBoundingClientRect().width) - 2 * margin;
			node.style.setProperty("--combo-host", `${Math.max(160, inner)}px`);
			reposition();
			placeWhenHostSettles(host);
			window.addEventListener("scroll", reposition, true);
			window.addEventListener("resize", reposition);
			return node;
		},
		hide() {
			if (!element) return;
			element.hidden = true;
			element.classList.remove(flipClass);
			anchor = null;
			host = null;
			flipped = false;
			window.removeEventListener("scroll", reposition, true);
			window.removeEventListener("resize", reposition);
		},
		place: reposition,
	};
	return api;
}
