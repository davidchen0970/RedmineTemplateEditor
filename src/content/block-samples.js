// One small, realistic sample per body, used only by the add-block help dialog: the sample block
// is fed through the real generator (blocksTextile), so the example in the help dialog cannot drift
// from what the app actually outputs.
//
// Pure on purpose — no DOM, no i18n — so it runs under `node --test`. File names, paths and log
// lines are identical in both languages and live here; the few strings that carry prose come in
// through the `sample` overrides from the zh / en help dictionaries.
import { block, createImplementationBlock } from "../core/state.js";

const BASE_SAMPLES = {
	implementation: {
		lang: "cpp",
		content: "if (sol_enabled()) {\n\tstart_console_bridge(ttyS0);\n}",
		// No `description`: the editor no longer offers that field, so an example must not teach it.
		// No workPathTitle either: that heading is a label, and the help dialog supplies it in the
		// language being read rather than quoting one language's wording into the other's example.
		workPath: "(docker)$ pwd\n/home/work/build/ast2600",
	},
	command: {
		content: "root@bmc-host:~# systemctl status obmc-console@ttyS0.service -l",
	},
	diff: {
		content: [
			"diff --git a/src/sol-main.cpp b/src/sol-main.cpp",
			"--- a/src/sol-main.cpp",
			"+++ b/src/sol-main.cpp",
			"@@ -12,6 +12,8 @@",
			"+if (sol_enabled())",
			"+\tstart_console_bridge(ttyS0);",
		].join("\n"),
	},
	log: {
		content: "obmc-console[412]: bound socket to /dev/ttyS0\nobmc-console[412]: client connected",
	},
	none: {
		content: "* Check the UART routing first.\n* Then restart obmc-console.",
	},
	image: {
		content: "sol-uart-routing.png",
	},
	mermaid: {
		content: "graph TD;\n  A[Power on] --> B[SOL ready];\n  B --> C{Host ping?};",
	},
};

// `title` is whatever the picker's body brings as its default heading (defaultTitle), so the sample
// looks like the block the user is about to create. Parts (intro / outro / fold / showTitle) come
// only from the `sample` overrides, so a body's example shows the body unless its help text has a
// reason to show a part as well.
export function sampleBlockFor(type, sample = {}, title = "") {
	const data = { ...(BASE_SAMPLES[type] || {}), ...(sample || {}) };
	let created;
	if (type === "implementation") {
		created = createImplementationBlock(
			title || data.name || "sol-main.cpp",
			data.workPath,
			data.lang,
			data.content,
			data.description,
			data.workPathTitle,
			true,
		);
	} else {
		created = block(type, title || "", data.content || "");
	}
	created.level = 1;
	for (const part of ["showTitle", "intro", "outro", "fold"]) {
		if (data[part] !== undefined) created[part] = data[part];
	}
	return created;
}

// The bodies the help dialog knows, in the order the picker lists them: the ones with no language
// first (they are words, not languages), then the words that are really a body of their own, then
// code. The help dialog's own switcher and the content tests both read this, so a body cannot be
// added to the picker and quietly left undocumented.
export const HELP_BODIES = ["none", "image", "mermaid", "command", "diff", "log", "implementation"];
