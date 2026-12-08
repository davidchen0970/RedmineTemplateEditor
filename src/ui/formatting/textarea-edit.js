const TEXT_TYPES = new Set(["text", "search", "url", "email", "password", "tel"]);

function isEditable(el) {
	if (!el || el.readOnly || el.disabled) return false;
	if (el.tagName === "TEXTAREA") return true;
	return el.tagName === "INPUT" && TEXT_TYPES.has(el.type || "text");
}

function prefixLength(before, after) {
	const room = Math.min(before.length, after.length);
	let n = 0;
	while (n < room && before[n] === after[n]) n += 1;
	return n;
}

function suffixLength(before, after, room) {
	let n = 0;
	while (n < room && before[before.length - 1 - n] === after[after.length - 1 - n]) n += 1;
	return n;
}

export function editedRange(before, after) {
	const from = prefixLength(before, after);
	const room = Math.min(before.length, after.length) - from;
	const suffix = suffixLength(before.slice(from), after.slice(from), room);
	return { from, to: before.length - suffix, text: after.slice(from, after.length - suffix) };
}

function writeThroughEngine(el, from, to, text, next) {
	el.focus();
	el.setSelectionRange(from, to);
	let applied = false;
	try {
		applied = document.execCommand("insertText", false, text) !== false;
	} catch {
		applied = false;
	}
	if (!applied || el.value !== next) return false;
	el.setSelectionRange(from, from + text.length);
	return true;
}

function writeDirectly(el, next, from, text) {
	el.value = next;
	el.focus();
	el.setSelectionRange(from, from + text.length);
	if (typeof InputEvent === "function") {
		el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
		return;
	}
	el.dispatchEvent(new Event("input", { bubbles: true }));
}

export function writeRange(el, from, to, text) {
	if (!isEditable(el)) return false;
	const before = el.value ?? "";
	const next = before.slice(0, from) + text + before.slice(to);
	if (before === next) return false;
	if (typeof document.execCommand === "function" && writeThroughEngine(el, from, to, text, next)) return true;
	writeDirectly(el, next, from, text);
	return false;
}

export function writeValue(el, result) {
	const next = typeof result === "string" ? { value: result } : result;
	if (!el || !next || typeof next.value !== "string") return false;
	const before = el.value ?? "";
	if (before === next.value) {
		if (typeof next.start === "number") el.setSelectionRange(next.start, next.end ?? next.start);
		return false;
	}
	const { from, to, text } = editedRange(before, next.value);
	const viaEngine = writeRange(el, from, to, text);
	if (typeof next.start === "number") el.setSelectionRange(next.start, next.end ?? next.start);
	return viaEngine;
}
