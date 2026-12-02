import { textile } from "../textile/generator.js";
import { textileOptions } from "../textile/output-options.js";
import { exportMermaidPng } from "../ui/output/mermaid-export.js";
import { t } from "../i18n.js";

// Single source of truth for every shortcut the app registers. The keydown handler
// and the shortcut-help dialog both read from this list so they can never drift.
export const SHORTCUTS = [
	{ code: "KeyC", keys: "Ctrl/⌘ + Shift + C", actionKey: "shortcut.copy" },
	{ code: "KeyJ", keys: "Ctrl/⌘ + Shift + J", actionKey: "shortcut.json" },
	{ code: "KeyS", keys: "Ctrl/⌘ + Shift + S", actionKey: "shortcut.mermaid" },
];

// Screenshot_YYYYMMDD_HHMMSS.png (local time); disambiguate repeats.
// `now` is injectable so the timestamp logic is unit-testable without a clock.
// The app never passes it; the default is the real local clock.
export function screenshotPngName(index, names, now = () => new Date()) {
	const d = now();
	const pad = (n) => String(n).padStart(2, "0");
	const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
		`_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
	let name = `Screenshot_${stamp}.png`;
	while (names.includes(name)) name = `Screenshot_${stamp}_${index + 1}.png`;
	return name;
}

// The two spellings a diagram arrives in: the code frame the outputer writes, and the {{mermaid macro
// it used to write -- still accepted so a note whose text carries one cannot leave a screenshot behind
// with its block intact (exportMermaidAndCopy pairs hosts to blocks by order, so an unswapped block
// would shift every later name by one).
const MERMAID_OPENS = new Set(["{{mermaid", '<pre><code class="mermaid">']);

// Replace every diagram block in the generated textile with "!name!", one name per block in order.
// Leaves everything outside a diagram untouched.
export function replaceMermaidBlocks(textileText, fileNames) {
	const lines = String(textileText || "").split("\n");
	const names = [...fileNames];
	const out = [];
	let inMermaid = false;
	let macroForm = false;
	let pendingName = "";
	for (const line of lines) {
		const trimmed = line.trim();
		if (!inMermaid) {
			if (MERMAID_OPENS.has(trimmed)) {
				inMermaid = true;
				macroForm = trimmed === "{{mermaid";
				inMermaid = true;
				pendingName = names.shift() ?? "";
				continue;
			}
			out.push(line);
			continue;
		}
		// The macro closes with "}}"; the frame closes with its own </code></pre> -- which the outputer
		// glues onto the last line of the diagram (applyPreCodeWorkarounds), so "ends with" is the real
		// case, not the tidy one. It only counts while inside a frame: every other code block ends with
		// the same tag and has to pass through untouched.
		const closed = macroForm
			? trimmed === "}}" || trimmed.endsWith("}}")
			: trimmed === "</code></pre>" || trimmed.endsWith("</code></pre>");
		if (closed) {
			out.push(`!${pendingName}!`);
			inMermaid = false;
			continue;
		}
	}
	if (inMermaid) out.push(`!${pendingName}!`);
	return out.join("\n");
}

export function setupKeyboardShortcuts({ getState, renderer, setExportStatus }) {
	document.addEventListener("keydown", async (event) => {
		if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
		const shortcut = SHORTCUTS.find((item) => item.code === event.code);
		if (!shortcut) return;
		event.preventDefault();
		try {
			if (event.code === "KeyC") {
				await navigator.clipboard.writeText(textile(getState(), textileOptions()));
				renderer.toast(t("toast.copied"));
			} else if (event.code === "KeyJ") {
				await navigator.clipboard.writeText(JSON.stringify(getState(), null, 2));
				setExportStatus("json");
				renderer.toast(t("toast.json"));
			} else {
				await exportMermaidAndCopy(getState());
				renderer.toast(t("toast.mermaid"));
			}
		} catch (error) {
			console.error(t("shortcut.err.run", { msg: error.message || error }));
		}
	});
}

async function exportMermaidAndCopy(state) {
	const hosts = [...document.querySelectorAll("#preview .mermaid")];
	const names = [];
	for (const host of hosts) {
		const svg = host.querySelector("svg");
		if (!svg) continue;
		const name = screenshotPngName(names.length, names);
		names.push(name);
		await exportMermaidPng(svg, name);
	}
	let text = textile(state, textileOptions());
	if (names.length) text = replaceMermaidBlocks(text, names);
	await navigator.clipboard.writeText(text);
}
