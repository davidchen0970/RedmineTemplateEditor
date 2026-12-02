// One control picks what a block is filled with: a language ("c", "shell", "dts", anything)
// or one of the bodies that have no language (prose, image, diagram). The stored shape stays
// exactly what it always was — a diagram is not a language, and shell / diff / log each have
// their own emitter — so this module is the only place that knows how the two vocabularies
// map onto each other.
import { ensureBlockContents, itemContent } from "../../textile/generator.js";
import { LOCALES, t } from "../../i18n.js";

// The dropdown's language suggestions. Anything can be typed (dts, cfg, ini, systemd…),
// this is only what the list offers.
export const CODE_LANGUAGES = ["c", "cpp", "python", "shell", "diff", "log", "json", "yaml"];

const SPECIAL_BODIES = [
	{ key: "blocktype.none", type: "none" },
	{ key: "blocktype.image", type: "image" },
	{ key: "blocktype.mermaid", type: "mermaid" },
];

// Languages that are really a body of their own in the output.
const DEDICATED_BODIES = { shell: "command", diff: "diff", log: "log", mermaid: "mermaid" };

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

// Apply a choice to a block. Only the FIRST content segment follows the picker — later
// segments keep the language they were given ("新增內容" exists for exactly that).
export function applyChoice(block, text) {
	const parsed = parseChoice(text);
	if (!parsed) return false;
	// A code block is sticky about its language: an Implementation Unit whose lang is "diff"
	// (every patch import produces one) must stay a code block with its file name and
	// working path, not silently collapse into a bare diff box.
	const dedicatedAsLanguage = parsed.lang && block.type === "implementation" && DEDICATED_BODIES[parsed.lang];
	block.type = dedicatedAsLanguage ? "implementation" : parsed.type;
	if (block.type === "mermaid") block.fold = false;
	if (block.type !== "implementation") return true;
	ensureBlockContents(block);
	const lang = dedicatedAsLanguage ? parsed.lang : parsed.lang || "text";
	const first = block.contents[0];
	block.contents[0] = { content: itemContent(first), lang };
	return true;
}

// The shared option list. Every card and the dialog point at this one element by id, so
// the list never appears twice in the document.
const LIST_ID = "bodyChoiceList";

export function ensureBodyChoiceList() {
	if (typeof document === "undefined") return null;
	let list = document.getElementById(LIST_ID);
	if (list) return list;
	list = document.createElement("datalist");
	list.id = LIST_ID;
	document.body.appendChild(list);
	const fill = () => list.replaceChildren(
		...[...SPECIAL_BODIES.map((item) => t(item.key)), ...CODE_LANGUAGES].map((value) => {
			const option = document.createElement("option");
			option.value = value;
			return option;
		}),
	);
	fill();
	// Cards and the dialog reference this list by id, so its wording has to follow the locale.
	document.addEventListener("i18n:change", fill);
	return list;
}
