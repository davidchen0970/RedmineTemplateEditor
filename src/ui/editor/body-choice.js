// One control picks what a block is filled with: a language ("c", "shell", "dts", anything)
// or one of the bodies that have no language (prose, image, diagram). The stored shape stays
// exactly what it always was — a diagram is not a language, and shell / diff / log each have
// their own emitter — so this module is the only place that knows how the two vocabularies
// map onto each other.
import { ensureBlockContents, isDiffUnit, itemContent } from "../../textile/generator.js";
import { LOCALES, t } from "../../i18n.js";

// The dropdown's language suggestions. Anything can be typed (dts, cfg, ini, systemd…),
// this is only what the list offers.
export const CODE_LANGUAGES = ["c", "cpp", "python", "shell", "diff", "log", "json", "yaml"];

const SPECIAL_BODIES = [
	{ key: "blocktype.none", type: "none", hintKey: "bodysuggest.none" },
	{ key: "blocktype.image", type: "image", hintKey: "bodysuggest.image" },
	{ key: "blocktype.mermaid", type: "mermaid", hintKey: "bodysuggest.mermaid" },
];

// Languages that are really a body of their own in the output.
const DEDICATED_BODIES = { shell: "command", diff: "diff", log: "log", mermaid: "mermaid" };

// What a body is called as a thing, for prose (the help dialog's heading, its body switcher). The
// picker itself never shows these for code bodies — it calls them by their language — which is why
// they are not part of the dropdown's rows.
const BODY_NAMES = {
	implementation: "blocktype.implementation",
	command: "blocktype.command",
	diff: "blocktype.diff",
	log: "blocktype.log",
	none: "blocktype.none",
	image: "blocktype.image",
	mermaid: "blocktype.mermaid",
};

/*
 * What the annotation's fields are called for this block, and the word that stands in for a heading
 * the author left empty. A patch import files each unit under the directory its file came from and
 * writes the chunk as diff, so there the group really is a path (工作路徑); on a code block the same
 * box is a remark (附記). The same question is answered by isDiffUnit() in the outputer, which is what
 * prints the heading -- one rule, two readers.
 */
export function annotationWords(block) {
	const asPath = isDiffUnit(block);
	return {
		titleKey: asPath ? "block.workPathTitleDiff" : "block.workPathTitle",
		bodyKey: asPath ? "block.workPathDiff" : "block.workPath",
		showKey: asPath ? "block.showWorkPathDiff" : "block.showWorkPath",
		headingKey: asPath ? "block.workPathDiff" : "block.workPathLabel",
	};
}

export function bodyName(type) {
	const key = BODY_NAMES[type];
	return key ? t(key) : String(type ?? "");
}

// A saved note is read back with whatever language the browser is in now, and the list is
// localised; accept the wording of every bundled locale so switching language with the
// dialog open does not make a chosen body unreadable.
function labelsOf(key) {
	return Object.values(LOCALES).map((dictionary) => String(dictionary[key] ?? "").trim().toLowerCase()).filter(Boolean);
}

// The text the picker shows for a block.
export function choiceOf(block) {
	const special = SPECIAL_BODIES.find((item) => item.type === block.type);
	if (special) return t(special.key);
	const language = Object.keys(DEDICATED_BODIES).find((lang) => DEDICATED_BODIES[lang] === block.type);
	if (language) return language;
	if (block.type === "implementation") {
		const first = block.contents?.[0];
		return String((typeof first === "object" ? first.lang : "") || "").trim() || "text";
	}
	return String(block.type ?? "");
}

// null for empty text: the caller leaves the block as it is rather than guessing.
export function parseChoice(text) {
	const value = String(text ?? "").trim().toLowerCase();
	if (!value) return null;
	const special = SPECIAL_BODIES.find((item) => labelsOf(item.key).includes(value));
	if (special) return { type: special.type, lang: "" };
	if (DEDICATED_BODIES[value]) return { type: DEDICATED_BODIES[value], lang: value };
	return { type: "implementation", lang: value };
}

// What the picker shows for a block, and what it would become: the two callers compare this
// before and after applying a choice so that re-picking the word that is already there does not
// rebuild the fields around the picker and throw away what was typed into them.
export function choiceSignature(block) {
	const first = block.contents?.[0];
	const lang = typeof first === "object" ? String(first.lang || "") : "";
	return `${block.type}/${lang}`;
}

// A language may well be a code block's own language (every patch import produces
// lang="diff"), so re-picking it keeps the code body. A diagram never is one — typing its word
// on a code card means "make this a diagram", which is also what the list offers.
const STICKY_LANGUAGES = { shell: true, diff: true, log: true };

// Apply a choice to a block. Only the FIRST content segment follows the picker — later
// segments keep the language they were given ("新增內容" exists for exactly that).
export function applyChoice(block, text) {
	const parsed = parseChoice(text);
	if (!parsed) return false;
	// Sticky: an Implementation Unit whose lang is "diff" (every patch import produces one)
	// must stay a code block with its file name and working path, not silently collapse into a
	// bare diff box.
	const dedicatedAsLanguage = parsed.lang && block.type === "implementation" && STICKY_LANGUAGES[parsed.lang];
	block.type = dedicatedAsLanguage ? "implementation" : parsed.type;
	if (block.type === "mermaid") block.fold = false;
	if (block.type !== "implementation") return true;
	ensureBlockContents(block);
	const lang = dedicatedAsLanguage ? parsed.lang : parsed.lang || "text";
	const first = block.contents[0];
	block.contents[0] = { content: itemContent(first), lang };
	return true;
}

// One-line note on the entries whose name does not say what they emit. A language needs none:
// "c" already means "a code box tagged c", and repeating that eight times would be noise.
const LANG_HINTS = { shell: "bodysuggest.shell", diff: "bodysuggest.diff", log: "bodysuggest.log" };

export const CHOICE_GROUPS = { body: "bodysuggest.groupBody", lang: "bodysuggest.groupLang" };

// The list's rows, in display order: the bodies that have no language, then the suggested
// languages. A function, not a constant, because three of the values are translated words and
// the list is rebuilt every time it opens.
export function bodyChoices() {
	return [
		...SPECIAL_BODIES.map((item) => ({ group: "body", value: t(item.key), hint: t(item.hintKey) })),
		...CODE_LANGUAGES.map((value) => ({
			group: "lang",
			value,
			hint: LANG_HINTS[value] ? t(LANG_HINTS[value]) : "",
		})),
	];
}
