import { ensureBlockContents, isDiffUnit, itemContent } from "../../textile/generator.js";
import { LOCALES, t } from "../../i18n.js";

export const CODE_LANGUAGES = ["c", "cpp", "python", "shell", "diff", "log", "json", "yaml"];

const SPECIAL_BODIES = [
	{ key: "blocktype.none", type: "none", hintKey: "bodysuggest.none" },
	{ key: "blocktype.image", type: "image", hintKey: "bodysuggest.image" },
	{ key: "blocktype.mermaid", type: "mermaid", hintKey: "bodysuggest.mermaid" },
];

const DEDICATED_BODIES = { shell: "command", diff: "diff", log: "log", mermaid: "mermaid" };

const BODY_NAMES = {
	implementation: "blocktype.implementation",
	command: "blocktype.command",
	diff: "blocktype.diff",
	log: "blocktype.log",
	none: "blocktype.none",
	image: "blocktype.image",
	mermaid: "blocktype.mermaid",
};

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

const LITERAL_BODIES = ["implementation", "command", "diff", "log", "mermaid", "image"];

export function bodyKeepsMarkupLiteral(type) {
	return LITERAL_BODIES.includes(String(type ?? ""));
}

function labelsOf(key) {
	return Object.values(LOCALES).map((dictionary) => String(dictionary[key] ?? "").trim().toLowerCase()).filter(Boolean);
}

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

export function parseChoice(text) {
	const value = String(text ?? "").trim().toLowerCase();
	if (!value) return null;
	const special = SPECIAL_BODIES.find((item) => labelsOf(item.key).includes(value));
	if (special) return { type: special.type, lang: "" };
	if (DEDICATED_BODIES[value]) return { type: DEDICATED_BODIES[value], lang: value };
	return { type: "implementation", lang: value };
}

export function choiceSignature(block) {
	const first = block.contents?.[0];
	const lang = typeof first === "object" ? String(first.lang || "") : "";
	return `${block.type}/${lang}`;
}

const STICKY_LANGUAGES = { shell: true, diff: true, log: true };

export function applyChoice(block, text) {
	const parsed = parseChoice(text);
	if (!parsed) return false;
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

const LANG_HINTS = { shell: "bodysuggest.shell", diff: "bodysuggest.diff", log: "bodysuggest.log" };

export const CHOICE_GROUPS = { body: "bodysuggest.groupBody", lang: "bodysuggest.groupLang" };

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
