import { block, createImplementationBlock } from "../core/state.js";

const BASE_SAMPLES = {
	implementation: {
		lang: "cpp",
		content: "if (sol_enabled()) {\n\tstart_console_bridge(ttyS0);\n}",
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

export const HELP_BODIES = ["none", "image", "mermaid", "command", "diff", "log", "implementation"];
