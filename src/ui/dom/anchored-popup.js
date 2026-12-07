import { POPUP_LEAVE_SETTLE_MS } from "../motion/timing.js";

const LEAVING = "closing";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const MIN_POPUP_HEIGHT = 120;

export function createAnchoredPopup({ className, flipClass = "flip", gap = 4, margin = 6, chrome = ".app-header" } = {}) {
	let element = null;
	let anchor = null;
	let host = null;
	let flipped = false;
	let leave = null;

	function chromeBottom() {
		const bar = chrome ? document.querySelector?.(chrome) : null;
		if (!bar) return 0;
		const rect = bar.getBoundingClientRect();
		return rect.height ? rect.bottom : 0;
	}

	function bounds() {
		if (!host || host === document.body) {
			return { top: chromeBottom(), left: 0, right: window.innerWidth, bottom: window.innerHeight };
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
		const below = rect.bottom + gap;
		const above = rect.top - gap;
		const roomBelow = Math.round(ceiling - below);
		const roomAbove = Math.round(above - floor);
		element.style.maxHeight = "";
		const natural = element.offsetHeight;
		const nextFlipped = natural > roomBelow && roomAbove > roomBelow;
		const room = nextFlipped ? roomAbove : roomBelow;
		const ridesAway = host === document.body;
		const beside = rect.bottom >= box.top && rect.top <= box.bottom;
		const cap = Math.max(MIN_POPUP_HEIGHT, room);
		element.style.maxHeight = beside && natural > cap ? `${cap}px` : "";
		const height = element.offsetHeight;
		const top = nextFlipped ? above - height : below;
		if (nextFlipped !== flipped) {
			flipped = nextFlipped;
			element.classList.remove(flipClass);
			if (flipped) {
				void element.offsetWidth;
				element.classList.add(flipClass);
			}
		}
		element.style.left = `${Math.max(wall, Math.min(rect.right - width, box.right - margin - width))}px`;
		element.style.top = `${ridesAway ? top : Math.max(floor, Math.min(top, ceiling - height))}px`;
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
		const wasOpen = () => element && !element.hidden && !element.classList.contains(LEAVING);
		for (const animation of hostElement.getAnimations()) {
			if (!animation || typeof animation.finished?.then !== "function") continue;
			animation.finished.then(() => {
				if (wasOpen()) reposition();
			}, () => {});
		}
	}

	function followsPointer(node) {
		const view = node.ownerDocument?.defaultView ?? globalThis;
		if (typeof node.getAnimations !== "function") return false;
		return !(typeof view.matchMedia === "function" && view.matchMedia(REDUCED_MOTION).matches);
	}

	function cancelLeave() {
		if (!leave) return;
		const stop = leave;
		leave = null;
		stop();
	}

	function onScroll(event) {
		const from = event?.target;
		if (element && from && from.nodeType === 1 && element.contains(from)) return;
		reposition();
	}

	function detach() {
		window.removeEventListener("scroll", onScroll, true);
		window.removeEventListener("resize", reposition);
		anchor = null;
		host = null;
		flipped = false;
	}

	function hide() {
		if (!element) return;
		const node = element;
		detach();
		if (leave || !followsPointer(node)) {
			cancelLeave();
			node.hidden = true;
			return;
		}
		let timer = 0;
		const finish = () => {
			clearTimeout(timer);
			node.removeEventListener("animationend", onEnd);
			node.classList.remove(LEAVING);
			leave = null;
			node.hidden = true;
		};
		const onEnd = (event) => {
			if (event?.target && event.target !== node) return;
			finish();
		};
		leave = () => {
			clearTimeout(timer);
			node.removeEventListener("animationend", onEnd);
			node.classList.remove(LEAVING);
		};
		node.classList.add(LEAVING);
		node.addEventListener("animationend", onEnd);
		timer = setTimeout(finish, POPUP_LEAVE_SETTLE_MS);
	}

	const api = {
		element: mount,
		get current() {
			return element;
		},
		get anchorElement() {
			return anchor;
		},
		get leaving() {
			return Boolean(leave);
		},
		show(anchorElement) {
			if (leave) cancelLeave();
			anchor = anchorElement;
			const node = mount();
			const mountHost = hostFor(anchorElement);
			host = mountHost;
			if (node.parentElement !== mountHost) mountHost.appendChild(node);
			node.hidden = false;
			const inner = (mountHost === document.body ? window.innerWidth : mountHost.getBoundingClientRect().width) - 2 * margin;
			node.style.setProperty("--combo-host", `${Math.max(160, inner)}px`);
			reposition();
			if (host !== mountHost) return node;
			placeWhenHostSettles(mountHost);
			window.addEventListener("scroll", onScroll, true);
			window.addEventListener("resize", reposition);
			return node;
		},
		hide,
		place: reposition,
	};
	return api;
}
