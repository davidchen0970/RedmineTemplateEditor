export function createAnchoredPopup({ className, flipClass = "flip", gap = 4, margin = 6 } = {}) {
	let element = null;
	let anchor = null;
	let host = null;
	let flipped = false;

	function bounds() {
		if (!host || host === document.body) {
			return { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
		}
		const rect = host.getBoundingClientRect();
		return { top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom };
	}

	function reposition() {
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

	function placeWhenHostSettles(hostElement) {
		if (typeof hostElement.getAnimations !== "function") return;
		const wasOpen = () => element && !element.hidden;
		for (const animation of hostElement.getAnimations()) {
			if (!animation || typeof animation.finished?.then !== "function") continue;
			animation.finished.then(() => {
				if (wasOpen()) reposition();
			}, () => {});
		}
	}

	const api = {
		element: mount,
		get current() {
			return element;
		},
		get anchorElement() {
			return anchor;
		},
		show(anchorElement) {
			anchor = anchorElement;
			const node = mount();
			host = hostFor(anchorElement);
			if (node.parentElement !== host) host.appendChild(node);
			node.hidden = false;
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
