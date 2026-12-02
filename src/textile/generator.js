import { toNonEmptyTrimmedLines, DEFAULT_CODE_LANG } from "../core/state.js";

const MERMAID_CLASSIC_FRONTMATTER = [
	"---",
	"config:",
	"  layout: dagre",
	"  look: classic",
	"  theme: default",
	"---",
].join("\n");

export function itemContent(contentItem) {
	return typeof contentItem === "object" ? String(contentItem?.content ?? "") : String(contentItem ?? "");
}

export function itemLang(contentItem, fallback = DEFAULT_CODE_LANG) {
	if (typeof contentItem === "object" && String(contentItem?.lang || "").trim())
		return String(contentItem.lang).trim();
	return fallback;
}

export function ensureBlockContents(blockData) {
	const isImpl = blockData.type === "implementation";
	if (!Array.isArray(blockData.contents)) blockData.contents = [""];
	if (!blockData.contents.length) blockData.contents.push("");
	blockData.contents = blockData.contents.map((contentItem) =>
		isImpl
			? (typeof contentItem === "object"
				? { content: String(contentItem.content ?? ""), lang: String(contentItem.lang || "").trim() || DEFAULT_CODE_LANG }
				: { content: String(contentItem ?? ""), lang: DEFAULT_CODE_LANG })
			: (typeof contentItem === "string" ? contentItem : itemContent(contentItem)),
	);
	return blockData.contents;
}

function addH3(outputLines, title) {
	outputLines.push("h3. " + title, "");
}

function status(executionStatus) {
	return executionStatus === "PASS"
		? "%{color:green}PASS%"
		: executionStatus === "FAILED"
			? "%{color:red}FAILED%"
			: executionStatus === "WIP"
				? "%{color:orange}WIP%"
				: "N/A";
}

function cleanInlineListLine(lineText) {
	return String(lineText ?? "")
		.trim()
		.replace(/^[*#]+\s+/, "")
		.replace(/^\d+[.)]\s+/, "");
}

function labeledTextileLines(label, value) {
	const formattedLines = String(value ?? "")
		.replace(/\r\n/g, "\n")
		.replace(/\r/g, "\n")
		.split("\n")
		.map(cleanInlineListLine)
		.filter(Boolean);
	if (!formattedLines.length) return [];
	if (formattedLines.length === 1) return [`${label}: ${formattedLines[0]}`];
	return [`${label}:`, ...formattedLines.map((lineText) => `# ${lineText}`)];
}

function cleanEnvListLine(lineText) {
	const input = String(lineText ?? "");
	const trimmed = input.trim();
	const noStarHash = trimmed.replace(/^[*#]+\s+/, "");
	const noNumber = noStarHash.replace(/^\d+[.)]\s+/, "");
	return noNumber;
}

function envTextileLines(label, value) {
	const raw = String(value ?? "");
	const formattedLines = raw
		.replace(/\r\n?/g, "\n")
		.split("\n")
		.map(cleanEnvListLine)
		.filter(Boolean);
	let result;

	if (!formattedLines.length) {
		result = [];
	} else if (formattedLines.length === 1) {
		result = ["* " + label + ": " + formattedLines[0]];
	} else {
		result = ["* " + label + ":", ...formattedLines.map((lineText) => "*# " + lineText)];
	}
	return result;
}

/*
 * The one word the outputer may still invent, and it invents it in the note: the heading of the
 * collapsed annotation. `options.workPathLabel` / `workPathDiffLabel` let the caller say it in the
 * language the document is written in (see output-options.js); with no caller -- tests, a bare export
 * -- the neutral default below keeps the outputer usable on its own.
 */
export const DEFAULT_WORK_PATH_LABEL = "file path";

const labelWord = (value) => String(value ?? "").trim() || DEFAULT_WORK_PATH_LABEL;

function resolveLabels(options) {
	return {
		workPathLabel: labelWord(options?.workPathLabel),
		// Two words, not one, because the box holds two different things: a patch import files its
		// units under the directory the diff came from, which is a path; a code block's is a remark.
		workPathDiffLabel: labelWord(options?.workPathDiffLabel),
	};
}

// The rule that tells those two apart, written down once: the editor's field captions and this
// heading both read it, so they cannot disagree about which block gets which word.
export function isDiffUnit(blockData) {
	return String(itemLang(blockData?.contents?.[0], "")).trim().toLowerCase() === "diff";
}

export function textile(state, options) {
	const labels = resolveLabels(options);
	const outputLines = [];
	outputLines.push("h2. " + (state.title || ""));

	if (state.relatedRef) {
		outputLines.push("", state.relatedRef);
	}

	outputLines.push("");
	addH3(outputLines, "結論");
	if (state.status !== "N/A") {
		outputLines.push("執行狀態: " + status(state.status));
	}
	const summaryLines = toNonEmptyTrimmedLines(state.summary);
	summaryLines.forEach((summaryLine) => outputLines.push("* " + summaryLine));
	const change = String(state.changeContent ?? "").trim();
	if (change) {
		outputLines.push("");
		addH3(outputLines, "修改目標");


		if (change === "X") {
			outputLines.push("修改內容: X");
		} else {
			outputLines.push(...labeledTextileLines("修改內容", state.changeContent));
		}

		outputLines.push("");
	} else {
		outputLines.push("");
	}
	const environmentLines = (state.environmentEnabled !== false ? state.environment || [] : [])
		.filter((item) => item.enabled)
		.flatMap((item) => envTextileLines(item.label, item.value));
	if (environmentLines.length) {
		addH3(outputLines, "測試環境");
		outputLines.push(...environmentLines, "");
	}
	state.sections
		.filter((section) => section.enabled)
		.forEach((section) => {
			addH3(outputLines, section.title);
			if ((section.description || "").trim()) {
				outputLines.push(section.description, "");
			}
			(section.blocks || []).forEach((blockData) => push(outputLines, blockData, section.unordered, labels));
			outputLines.push("");
		});

	const result =
		outputLines
			.join("\n")
			.replace(/\n{3,}/g, "\n\n")
			.trim() + "\n";
	return applyPreCodeWorkarounds(result);
}

// Render only the given sections as Textile, without the document header
// (title / conclusion / environment). Used by the "copy specified sections" button; the caller
// passes exactly the sections the user selected, so no `enabled` filter is applied.
export function sectionsTextile(sections = [], options) {
	const labels = resolveLabels(options);
	const outputLines = [];
	sections.forEach((section) => {
		addH3(outputLines, section.title);
		if ((section.description || "").trim()) {
			outputLines.push(section.description, "");
		}
		pushBlocks(outputLines, section.blocks, section.unordered, labels);
		outputLines.push("");
	});
	return joinTextile(outputLines);
}

// Render blocks only — no `h3.` heading, no document header. The add-block help dialog feeds one
// sample block through this so the example it shows is the outputer's real answer for that body,
// not a hand-written snippet that goes stale the next time the outputer changes.
export function blocksTextile(blocks = [], unordered, options) {
	return joinTextile(pushBlocks([], blocks, unordered, resolveLabels(options)));
}

function pushBlocks(outputLines, blocks = [], unordered, labels) {
	(blocks || []).forEach((blockData) => push(outputLines, blockData, unordered, labels));
	return outputLines;
}

function joinTextile(outputLines) {
	return outputLines
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim() + "\n";
}

function blockLevel(blockData) {
	const raw = Number(blockData?.level || 1);
	return Math.max(1, Number.isFinite(raw) ? Math.floor(raw) : 1);
}

function blockMarker(blockData, unordered) {
	const mark = unordered ? "*" : "#";
	return mark.repeat(blockLevel(blockData)) + " ";
}

function pushPlainText(outputLines, blockData, content, unordered) {
	const marker = blockMarker(blockData, unordered);
	const rawLines = String(content || "")
		.replace(/\r\n?/g, "\n")
		.split("\n");
	if (blockLevel(blockData) <= 1) {
		outputLines.push(content);
		return;
	}
	let firstTextLine = true;
	rawLines.forEach((line) => {
		if (firstTextLine && line.trim()) {
			outputLines.push(marker + line);
			firstTextLine = false;
		} else {
			outputLines.push(line);
		}
	});
}

function codeContentForTextile(content, codeLang) {
	const lang = String(codeLang || "").trim();
	const codeOpen = '<code' + (lang ? ' class="' + lang + '"' : '') + '>';
	return String(content ?? "").replace(
		/%\{([^}]+)\}([\s\S]*?)%/g,
		(fullMatch, style, body) => `</code>%{${style}}${body}%${codeOpen} `,
	);
}

// A block is up to four parts around one body: a title line, a lead-in paragraph (`intro`),
// the body itself, and a closing paragraph (`outro`). `fold` puts the body inside a Redmine
// collapse box so the reader opens it; `showTitle` is what used to be the plainText type.
//
// Each part is built into its own array before it is joined, because folding has to wrap
// the whole body and a body builder should not have to know whether it ends up in a box.
function push(outputLines, blockData, unordered, labels) {
	ensureBlockContents(blockData);
	pushTitleLine(outputLines, blockData, unordered);
	pushNarration(outputLines, blockData.intro);
	outputLines.push(...buildBody(blockData, unordered, labels));
	pushNarration(outputLines, blockData.outro);
}

// The block's body, wrapped in a collapse box when it asks for one. An empty body stays
// empty — a box with nothing in it is only noise in the note.
function buildBody(blockData, unordered, labels) {
	const body = [];
	pushBody(body, blockData, unordered, labels);
	if (!body.length || !blockData.fold) return body;
	const heading = (blockData.title || "").trim() || "detail";
	return [" {{collapse(" + heading + ")", ...body, "}}"];
}

function pushNarration(outputLines, text) {
	if (String(text ?? "").trim()) outputLines.push(text);
}

function showsTitleLine(blockData) {
	if (blockData.showTitle === false) return false;
	// Image blocks never headed their body, so they never take the switch.
	return blockData.type !== "image";
}

function pushTitleLine(outputLines, blockData, unordered) {
	if (!showsTitleLine(blockData)) return;
	const title = (blockData.title || "").trim();
	if (blockData.type === "implementation") {
		// A code block is its file name: an unnamed unit still needs a list item.
		outputLines.push(blockMarker(blockData, unordered) + (title || "api.c"));
		return;
	}
	if (title) outputLines.push(blockMarker(blockData, unordered) + title);
}

function pushImplementationBody(outputLines, blockData, contents, labels) {
	// The annotation box exists when it has something to say: an empty annotation emits nothing,
	// where it used to print a box around a placeholder path nobody typed. showWorkPath === false is
	// still honoured so notes saved under the old switch come out unchanged; the editor no longer
	// offers that switch to anyone who has not used it.
	const annotation = String(blockData.workPath || "").trim();
	if (annotation && blockData.showWorkPath !== false) {
		outputLines.push(
			" {{collapse(" + (blockData.workPathTitle || (isDiffUnit(blockData) ? labels.workPathDiffLabel : labels.workPathLabel)) + ")",
			'<pre><code class="shell">',
			blockData.workPath,
			"</code></pre>",
			"}}",
		);
	}
	if ((blockData.description || "").trim()) outputLines.push(blockData.description);
	// Same rule as every other body, applied one level down: pushBody already dropped segments with
	// no text, so a code block whose content was never typed prints no frame. The old fallback here
	// invented an empty <pre> the way it used to invent a placeholder path.
	contents.forEach((contentItem) => {
		const codeLang = itemLang(contentItem, DEFAULT_CODE_LANG);
		outputLines.push(
			' <pre><code class="' + codeLang + '">',
			...(codeLang === "mermaid" ? [MERMAID_CLASSIC_FRONTMATTER] : []),
			codeContentForTextile(itemContent(contentItem), codeLang),
			"</code></pre>",
		);
	});
}

// "none" is the old text / plainText pair: whether the title line shows decides how the
// content is indented. A folded body stays verbatim — a list marker inside a collapse box
// would only be noise.
function pushTextBody(outputLines, blockData, contents, unordered) {
	const title = (blockData.title || "").trim();
	if (blockData.fold) {
		contents.forEach((contentItem) => outputLines.push(contentItem));
		return;
	}
	if (!showsTitleLine(blockData)) {
		(contents.length ? contents : [""]).forEach((contentItem) =>
			pushPlainText(outputLines, blockData, contentItem, unordered),
		);
		return;
	}
	contents.forEach((contentItem) => {
		if (!title && blockLevel(blockData) > 1) pushPlainText(outputLines, blockData, contentItem, unordered);
		else outputLines.push(contentItem);
	});
}

function pushBody(outputLines, blockData, unordered, labels) {
	const contents = blockData.contents.filter((contentItem) => itemContent(contentItem).trim());
	if (blockData.type === "implementation") {
		pushImplementationBody(outputLines, blockData, contents, labels);
		return;
	}
	if (["command", "diff", "log"].includes(blockData.type))
		contents.forEach((contentItem) => {
			const codeLang = blockData.type === "command" ? "shell" : blockData.type;
			const content =
				blockData.type === "command" ? codeContentForTextile(contentItem, codeLang) : contentItem;
			outputLines.push(
				' <pre><code class="' + codeLang + '">',
				content + "</code></pre>",
			);
		});
	else if (blockData.type === "mermaid")
		contents.forEach((contentItem) => {
			// The same frame a content segment written in mermaid produces -- one output form for a
			// diagram. Deliberately not the "{{mermaid … }}" macro: that needs a Redmine plugin which the
			// sites these notes go to do not have, so every flowchart arrived as literal text. The form
			// that does render is the one client-side mermaid.js picks up, and the one this app's own
			// preview has always drawn.
			outputLines.push(' <pre><code class="mermaid">');
			outputLines.push(MERMAID_CLASSIC_FRONTMATTER);
			itemContent(contentItem)
				.split("\n")
				.forEach((line) => outputLines.push(line));
			outputLines.push("</code></pre>");
		});
	else if (blockData.type === "image")
		contents.forEach((contentItem) =>
			toNonEmptyTrimmedLines(contentItem).forEach((imageUrl) => outputLines.push("!" + imageUrl.replace(/^!|!$/g, "") + "!")),
		);
	else pushTextBody(outputLines, blockData, contents, unordered);
}

function applyPreCodeWorkarounds(text) {
	return String(text ?? "")
		.replace(/\n[\t ]*(<\/code><\/pre>)/gi, "$1")
		.replace(
			/(<\/code><\/pre>)([\s\S]*?)(?=<pre><code(?:\s|>))/gi,
			(match, closeTag, between) => {
				if (/^[\x20\n\r]*$/.test(between)) {
					return closeTag;
				}
				return match;
			}
		);
}
