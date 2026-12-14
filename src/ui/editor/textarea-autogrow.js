export const MAX_LINES = 20;

const LINE_HEIGHT_FALLBACK = 17.4;
const HAND_SIZED_CLASS = "is-hand-sized";

const handSized = new WeakSet();
const sized = new WeakMap();

let installed = false;
let observer = null;
let pending = null;
let queued = false;

function isField(box) {
	return !!box && box.tagName === "TEXTAREA" && !box.readOnly && !box.disabled;
}

function hasLayout(box) {
	return typeof box.getClientRects === "function" ? box.getClientRects().length > 0 : true;
}

function metricsOf(box) {
	const style = getComputedStyle(box);
	const px = (value) => Number.parseFloat(value) || 0;
	return {
		lineHeight: px(style.lineHeight) || px(style.fontSize) * 1.45 || LINE_HEIGHT_FALLBACK,
		padding: px(style.paddingTop) + px(style.paddingBottom),
		border: px(style.borderTopWidth) + px(style.borderBottomWidth),
		outerBox: style.boxSizing === "border-box",
	};
}

function fieldsIn(root) {
	if (!root) return [];
	if (isField(root)) return [root];
	if (!root.querySelectorAll) return [];
	return [...root.querySelectorAll("textarea")].filter(isField);
}

function measure(box) {
	if (!hasLayout(box)) return null;
	const { lineHeight, padding, border, outerBox } = metricsOf(box);
	const text = Math.max(0, box.scrollHeight - padding);
	const used = Math.min(text, lineHeight * MAX_LINES);
	return {
		width: box.offsetWidth,
		height: Math.ceil(used + (outerBox ? padding + border : 0)),
	};
}

function watch(box) {
	if (observer) observer.observe(box);
}

function tell(box, size) {
	if (!size) return;
	const next = size.height + "px";
	if (box.style.height !== next) box.style.height = next;
	sized.set(box, size);
	watch(box);
}

function sizeOne(box) {
	if (!isField(box) || handSized.has(box)) return;
	box.style.height = "";
	tell(box, measure(box));
}

export function autogrowFields(root = document) {
	const boxes = fieldsIn(root).filter((box) => !handSized.has(box));
	for (const box of boxes) {
		box.style.height = "";
		watch(box);
	}
	const sizes = boxes.map((box) => measure(box));
	boxes.forEach((box, index) => tell(box, sizes[index]));
	return boxes.length;
}

function flush() {
	queued = false;
	const boxes = pending ? [...pending] : [];
	pending = null;
	boxes.forEach(sizeOne);
}

function sizeLater(boxes) {
	pending ||= new Set();
	for (const box of boxes) pending.add(box);
	if (queued) return;
	queued = true;
	if (typeof requestAnimationFrame !== "function") {
		flush();
		return;
	}
	requestAnimationFrame(flush);
}

function noticed(entries) {
	const rewrapped = [];
	for (const { target: box } of entries) {
		if (!isField(box) || handSized.has(box)) continue;
		const seen = sized.get(box);
		if (!hasLayout(box)) {
			sized.delete(box);
			continue;
		}
		if (!seen || seen.width !== box.offsetWidth) {
			rewrapped.push(box);
			continue;
		}
		if (Math.abs(seen.height - box.offsetHeight) > 1) {
			handSized.add(box);
			box.classList.add(HAND_SIZED_CLASS);
			sized.delete(box);
			if (observer) observer.unobserve(box);
		}
	}
	if (rewrapped.length) sizeLater(rewrapped);
}

export function setupTextareaAutogrow() {
	if (installed) return;
	installed = true;

	document.addEventListener("input", (event) => sizeOne(event.target), true);

	const opened = (event) => autogrowFields(event.target);
	document.addEventListener("toggle", opened, true);
	document.addEventListener("open", opened, true);

	if (typeof ResizeObserver === "function") observer = new ResizeObserver(noticed);
}
