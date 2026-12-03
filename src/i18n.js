import { zh } from "./locales/zh.js";
import { en } from "./locales/en.js";

export const LOCALES = { zh, en };

const LOCALE_STORAGE_KEY = "redmine.locale";

function readStoredLocale() {
	try {
		const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
		if (saved === "zh" || saved === "en") return saved;
	} catch {
	}
	return null;
}

let locale = detectLocale();

function detectLocale() {
	const stored = readStoredLocale();
	if (stored) return stored;
	if (typeof navigator !== "undefined" && navigator.language) {
		return /^zh/i.test(navigator.language) ? "zh" : "en";
	}
	return "zh";
}

export function getLocale() {
	return locale;
}

export function setLocale(next) {
	if (!(next in LOCALES) || next === locale) return;
	locale = next;
	try {
		localStorage.setItem(LOCALE_STORAGE_KEY, next);
	} catch {
	}
	if (typeof document !== "undefined") {
		applyStaticText();
		document.dispatchEvent(new CustomEvent("i18n:change", { detail: { locale } }));
	}
}

export function t(key, vars) {
	const value = LOCALES[locale][key];
	if (value === undefined) return key;
	if (!vars) return value;
	return String(value).replace(/\{(\w+)\}/g, (match, name) =>
		Object.prototype.hasOwnProperty.call(vars, name) ? vars[name] : match
	);
}

export function applyStaticText(root) {
	const scope = root || document;
	scope.querySelectorAll?.("[data-i18n]").forEach((el) => {
		const key = el.dataset.i18n;
		if (LOCALES[locale][key]) el.textContent = LOCALES[locale][key];
	});
	scope.querySelectorAll?.("[data-i18n-ph]").forEach((el) => {
		const key = el.dataset.i18nPh;
		if (LOCALES[locale][key]) el.placeholder = LOCALES[locale][key];
	});
	scope.querySelectorAll?.("[data-i18n-title]").forEach((el) => {
		const key = el.dataset.i18nTitle;
		if (LOCALES[locale][key]) el.title = LOCALES[locale][key];
	});
	scope.querySelectorAll?.("[data-i18n-aria]").forEach((el) => {
		const key = el.dataset.i18nAria;
		if (LOCALES[locale][key]) el.setAttribute("aria-label", LOCALES[locale][key]);
	});
}
