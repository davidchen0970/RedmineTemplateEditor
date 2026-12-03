function buildCode(text) {
	return `@${text}@`;
}

export function findCodeRange(value, start, end) {
	const codePattern = /@([^@]+)@/g;
	let match;
	while ((match = codePattern.exec(value))) {
		const matchStart = match.index;
		const contentStart = matchStart + 1;
		const contentEnd = matchStart + match[0].length - 1;
		const matchEnd = matchStart + match[0].length;
		if (start >= matchStart && end <= matchEnd) {
			return {
				matchStart,
				contentStart,
				contentEnd,
				matchEnd,
				inner: match[1],
			};
		}
	}
	return null;
}

function replaceRange(value, start, end, replacement) {
	return {
		value: value.slice(0, start) + replacement + value.slice(end),
		start,
		end: start + replacement.length,
	};
}

export function applyCodeWrap(value, start, end) {
	if (typeof start !== "number" || typeof end !== "number" || start === end) return null;
	const selected = value.slice(start, end);

	const whole = selected.match(/^@([^@]+)@$/);
	if (whole) {
		return replaceRange(value, start, end, buildCode(whole[1]), buildCode(whole[1]));
	}

	const range = findCodeRange(value, start, end);
	if (range && start >= range.contentStart && end <= range.contentEnd) {
		const beforeInner = value.slice(range.contentStart, start);
		const selectedInner = value.slice(start, end);
		const afterInner = value.slice(end, range.contentEnd);

		let replacement = "";
		if (beforeInner) replacement += buildCode(beforeInner);
		replacement += buildCode(selectedInner);
		if (afterInner) replacement += buildCode(afterInner);

		const newValue = value.slice(0, range.matchStart) + replacement + value.slice(range.matchEnd);
		const preservedBeforeLength = beforeInner ? buildCode(beforeInner).length : 0;
		return {
			value: newValue,
			start: range.matchStart + preservedBeforeLength,
			end: range.matchStart + preservedBeforeLength + buildCode(selectedInner).length,
		};
	}

	return replaceRange(value, start, end, buildCode(selected));
}

export function clearCodeWrap(value, start, end) {
	if (typeof start !== "number" || typeof end !== "number" || start === end) return null;

	const range = findCodeRange(value, start, end);

	if (range && start >= range.contentStart && end <= range.contentEnd) {
		const before = value.slice(range.contentStart, start);
		const selected = value.slice(start, end);
		const after = value.slice(end, range.contentEnd);

		let replacement = "";
		if (before) replacement += buildCode(before);
		replacement += selected;
		if (after) replacement += buildCode(after);

		const newValue = value.slice(0, range.matchStart) + replacement + value.slice(range.matchEnd);
		const preservedBeforeLength = before ? buildCode(before).length : 0;
		return {
			value: newValue,
			start: range.matchStart + preservedBeforeLength,
			end: range.matchStart + preservedBeforeLength + selected.length,
		};
	}

	const selected = value.slice(start, end);
	const cleaned = selected.replace(/@([^@]+)@/g, "$1");
	return replaceRange(value, start, end, cleaned);
}
