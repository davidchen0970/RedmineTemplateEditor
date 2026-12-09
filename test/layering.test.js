import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

// docs/ARCHITECTURE.md states the layering as a table; this file is what makes
// "the codebase enforces strict unidirectional dependencies" (README.md) a fact
// rather than an aspiration. A new upward edge fails CI here, not in review.

const SRC = fileURLToPath(new URL("../src/", import.meta.url));

// The areas, and which areas each may import. "ui" may import "ui" — a sibling
// inside one area is not an upward edge.
const ALLOWED = {
	core: ["core"],
	i18n: ["i18n", "locales"],
	locales: ["locales"],
	textile: ["textile", "core", "i18n"],
	content: ["content", "core", "i18n"],
	ui: ["ui", "core", "textile", "content", "i18n"],
	app: ["app", "ui", "core", "textile", "content", "i18n"],
	main: ["main", "app", "ui", "core", "textile", "content", "i18n", "locales"],
};

// Upward edges the tree has today and that docs/ARCHITECTURE.md names as
// deviations. The test below asserts this list in both directions: a new upward
// edge fails, and so does an edge listed here that has since been fixed, which
// is what keeps this list from quietly becoming the new status quo.
const WAIVERS = [
	{
		from: "ui/dialogs/add-block-dialog.js",
		to: "app/import-actions.js",
		because:
			"patchItemPath() and splitPatch() are pure text helpers that live one layer too high; move them into core/ and drop this waiver.",
	},
	{
		from: "ui/dialogs/shortcut-help-dialog.js",
		to: "app/keyboard-shortcuts.js",
		because:
			"SHORTCUTS is a data table the help dialog renders and the handler reads; a shared constant belongs below ui/, not in the coordinator. Move it and drop this waiver.",
	},
];

function sourceFiles(dir, found = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) sourceFiles(full, found);
		else if (entry.name.endsWith(".js")) found.push(full);
	}
	return found;
}

function areaOf(path) {
	if (path === "main.js") return "main";
	if (path === "i18n.js") return "i18n";
	return path.split("/")[0];
}

const SPECIFIER = /(?:\bfrom|\bimport)\s*["']([^"']+\.js)["']/g;

function importsOf(file) {
	const code = readFileSync(join(SRC, file), "utf8");
	const specifiers = [];
	for (const match of code.matchAll(SPECIFIER)) specifiers.push(match[1]);
	return specifiers;
}

function resolveImport(from, specifier) {
	return normalize(from.includes("/") ? dirname(from) + "/" + specifier : specifier)
		.split(sep)
		.join("/");
}

function edges() {
	return sourceFiles(SRC)
		.map((full) => full.slice(SRC.length).split(sep).join("/"))
		.flatMap((file) =>
			importsOf(file).map((specifier) => ({
				from: file,
				specifier,
				to: resolveImport(file, specifier),
			}))
		);
}

test("layering: every import in src/ resolves to a file that exists", () => {
	// Also what keeps the scanner honest: a specifier only counts as an edge when
	// it lands on a real module, so prose in src/content/ cannot be read as one.
	const dangling = edges()
		.filter((edge) => !existsSync(join(SRC, edge.to)))
		.map((edge) => `${edge.from} -> ${edge.specifier}`);
	assert.deepEqual(dangling, []);
});

test("layering: src/ imports nothing but its own relative paths", () => {
	// The zero-build claim: no bundler, so no bare specifier and no node: builtin
	// can appear in shipped code. Everything the browser is asked to load is here.
	const bare = edges()
		.filter((edge) => !edge.specifier.startsWith("."))
		.map((edge) => `${edge.from} -> ${edge.specifier}`);
	assert.deepEqual(bare, []);
});

test("layering: every import points at an area its area may depend on", () => {
	const waived = new Set(WAIVERS.map((waiver) => `${waiver.from} -> ${waiver.to}`));
	const violations = [];
	for (const edge of edges()) {
		const from = areaOf(edge.from);
		const to = areaOf(edge.to);
		if (from === to) continue;
		if (!ALLOWED[from].includes(to)) {
			const label = `${edge.from} -> ${edge.to}`;
			if (!waived.has(label)) violations.push(label);
		}
	}
	assert.deepEqual(
		violations,
		[],
		`New upward import. docs/ARCHITECTURE.md > Design rule lists what each area may depend on; ` +
			`if the edge is deliberate, add it to WAIVERS with the reason it is deliberate:\n${violations.join("\n")}`
	);
});

test("layering: every waiver is still an edge that needs waiving", () => {
	const actual = new Set(edges().map((edge) => `${edge.from} -> ${edge.to}`));
	const stale = WAIVERS.filter((w) => !actual.has(`${w.from} -> ${w.to}`));
	assert.deepEqual(
		stale,
		[],
		`These imports no longer exist, so drop them from WAIVERS — the deviation they describe is fixed:\n${stale
			.map((w) => `${w.from} -> ${w.to} (${w.because})`)
			.join("\n")}`
	);
});

test("layering: core/ stays free of the DOM", () => {
	// What makes core/ testable under plain `node --test`. localStorage and
	// location are allowed — test/core/storage.test.js shims those two and
	// nothing else — but no node may be reached for.
	//
	// `document.` on its own cannot be the marker: core/storage.js names a local
	// parameter `document`, and documents.find((document) => document.id) is not
	// the DOM. Match the members only the DOM has.
	const domMember =
		/\bwindow\.|\bdocument\.(?:getElementById|querySelect|addEventListener|removeEventListener|createElement|documentElement|body|activeElement|elementFromPoint|title|hidden)\b|\.innerHTML\b|\.outerHTML\b|\.classList\b|\.dataset\b|\.appendChild\(|\bHTMLElement\b/;
	const touches = [];
	for (const file of ["core/state.js", "core/model.js", "core/storage.js", "core/text.js"]) {
		readFileSync(join(SRC, file), "utf8")
			.split("\n")
			.forEach((line, index) => {
				if (domMember.test(line)) touches.push(`${file}:${index + 1}: ${line.trim()}`);
			});
	}
	assert.deepEqual(touches, []);
});

test("layering: nothing that writes into stored state reads the locale", () => {
	// docs/ARCHITECTURE.md > Design rule > Locale at write time. Generated Textile
	// is persisted and re-read under another UI language, so the outputer takes its
	// words from the textileOptions() argument instead of resolving them itself.
	// preview.js, which is rebuilt per keystroke and never stored, is deliberately
	// not covered by this test.
	for (const file of ["core/state.js", "textile/generator.js"]) {
		const code = readFileSync(join(SRC, file), "utf8");
		assert.ok(!/["']\.\.\/i18n\.js["']|["']\.\/i18n\.js["']/.test(code), `${file} must not import i18n.js`);
		assert.ok(!/\bt\(/.test(code), `${file} must not resolve a dictionary key; take it from options`);
	}
});

test("layering: the composition root has no importers", () => {
	// main.js wires the app. If a module could import it, module load order would
	// become part of the graph and the bootstrap would no longer be one place.
	const importers = edges()
		.filter((edge) => edge.to === "main.js")
		.map((edge) => edge.from);
	assert.deepEqual(importers, []);
});
