// English: what each body in the Body / language picker is for, behind the `?` next to that field.
//
// Shape: { why, fields: [{ key, hint }], tips: [], sample: {} }
// - why: what belongs in this body (one or two sentences)
// - fields: how to fill each field of the dialog / card. `key` is that field's key in
//   src/locales/en.js, so the help shows whatever the interface shows today: copying the button's
//   wording instead would leave the article stale the next time someone renames the button.
// - tips: the traps and shortcuts, all of them what the code really does today
// - sample: the lines fed to the example output (the rest of the sample lives in block-samples.js)
//
// "What it outputs" is deliberately not written here: that block is produced by running the
// outputer on a sample block (blocksTextile), so changing the outputer cannot leave a stale example.
export const blockHelpEn = {
	none: {
		why:
			"Prose with no code box around it, passed through as Textile: bullets, tables, bold and links are written here. Also the one to use for a note that should sit under another block.",
		fields: [
			{ key: "block.type", hint: "Pick (or type) “Text only”. It has no language, because its output is not a code box." },
			{ key: "block.title", hint: "Comes out as a list item (# or *), not a heading — leave it empty to write just a paragraph." },
			{ key: "block.content", hint: "Written out verbatim, no escaping. One line per paragraph; start a line with # or * to make it a list." },
			{ key: "block.level", hint: "At 1 nothing is prefixed; from 2 on the first line gets a nested-list marker like ##." },
		],
		tips: [
			"To colour text or mark it as code: select it in the content box and use the right-click menu — faster than typing %{color:red} or @code@ by hand.",
			"A block with an empty title and empty content leaves no line at all in the output.",
			"“Text” and “Plain text” used to be two types that differed only in whether the title line printed. They are one body now, with the Show title switch.",
		],
		sample: { content: "* Check the UART routing first\n* Then restart obmc-console" },
	},
	image: {
		why: "The URL or file name of one picture, output as !xxx.png! — Redmine fetches the image itself.",
		fields: [
			{ key: "block.imageUrl", hint: "The attachment name Redmine shows after upload is enough, no full URL needed. With a bare file name the preview shows a broken image." },
			{ key: "block.title", hint: "Leave it empty for just the !file! line; fill it when the image should appear under a list item." },
		],
		tips: [
			"Dropping a file on a card's content box writes !filename! for you; clicking the broken image in the preview lets you pick the real file.",
			"A caption belongs in the lead-in or closing paragraph, not in a block of its own — that is how a reader knows which image it describes.",
		],
		sample: { content: "sol-uart-routing.png" },
	},
	mermaid: {
		why: "A Mermaid flowchart. The preview draws it live; the output is a <pre><code class=\"mermaid\"> block, which the Mermaid script in the page turns into a diagram.",
		fields: [
			{ key: "block.content", hint: "Paste Mermaid source (graph TD; …). The code wrapper and the config header are added on output; do not wrap it yourself." },
			{ key: "block.title", hint: "Left empty, no title line is printed — “Flowchart” in the field is only the hint. With several diagrams, name them (“SOL bring-up flow”)." },
		],
		tips: [
			"This body is never folded: it already ends with }}, so a collapse box around it would be closed by that one.",
			"The config block (layout / look / theme) in the output is added by the outputer — you did not type it wrong.",
		],
		sample: { content: "graph TD;\n  A[Power on] --> B[SOL ready];" },
	},
	command: {
		why: "The command you actually typed, prompt included, output as a code box tagged shell.",
		fields: [
			{ key: "block.type", hint: "Typing shell gets this body. It is a “language” like c or python, but it has its own emitter." },
			{ key: "block.title", hint: "Left empty, no title line is printed and the command box still comes out — “Command” is only the hint. A verb phrase (“read the BMC version”) reads better." },
			{ key: "block.content", hint: "Keep the prompt in (root@bmc-host:~# …) so it reads like a real terminal." },
		],
		tips: [
			"Long output belongs in its own log block rather than in the same box as the command.",
			"A code block whose language happens to be shell does not turn into this box by re-typing shell — there, shell is that file's language. That is deliberate.",
		],
		sample: { content: "root@bmc-host:~# ipmitool mc info | grep -i firmware" },
	},
	diff: {
		why: "A code diff. Upload a .diff / .patch / .txt file, or paste the diff into the content field.",
		fields: [
			{ key: "block.diffFile", hint: "After uploading, the files it parsed are listed with a checkbox each, so you choose what becomes a block." },
			{ key: "block.diffFallback", hint: "For one or two files, or when you would rather not upload." },
		],
		tips: [
			"A file containing several diff --git sections becomes one code block per file (title = file name, annotation = folder, language = diff) instead of one crowded box.",
			"A file with no diff --git headers parses to nothing — paste that content into the field instead.",
			"To apply a whole patch at once use “Import Patch” in the header: it turns every file into a block inside the implementation section.",
		],
		sample: {
			content: [
				"@@ -12,6 +12,8 @@",
				"+if (sol_enabled())",
				"+\tstart_console_bridge(ttyS0);",
			].join("\n"),
		},
	},
	log: {
		why: "Run logs and command output, as a code box tagged log.",
		fields: [
			{ key: "block.title", hint: "Left empty, no title line is printed — “Log” in the field is only the hint. A contrast title (“before the retry”) pairs well with the two paragraphs." },
			{ key: "block.content", hint: "Paste as-is: timestamps and spacing come out exactly as you pasted them." },
		],
		tips: [
			"The two paragraphs sit outside the body — the reader sees what the log is about without opening it.",
			"For before/after comparisons use two log blocks rather than one box with a divider line.",
		],
		sample: {
			content: "obmc-console[412]: bound socket to /dev/ttyS0\nobmc-console[412]: client connected",
			intro: "Check the service is up first",
		},
	},
	implementation: {
		why:
			"Which code changed: one file per block, the title is the file or unit name. Only this body records an annotation, and it can hold several code segments in different languages.",
		fields: [
			{ key: "block.type", hint: "Type any language (c / cpp / python / dts / cfg…) — anything the list has never heard of still works, and becomes the class of <pre><code class=\"…\">." },
			{ key: "block.title", hint: "The file or unit name (e.g. sol-main.cpp); it prints as this block's first line, and an unnamed unit falls back to api.c." },
			{ key: "block.content", hint: "The code itself. “Add content” appends a second segment, and every segment after the first has its own Language field." },
			{ key: "block.moreFields", hint: "Annotation title and annotation live here. An empty annotation prints nothing at all; edit or clear the text to change an existing one." },
		],
		tips: [
			"The annotation is itself a collapse box, and one body carries only one box.",
			"Typing diff / shell / log as the language keeps this body (it is that file's language) instead of downgrading to the diff or command box.",
			"“Add content” takes a second and third segment, each with its own language, output in order inside the same block.",
		],
		sample: {},
	},
};
