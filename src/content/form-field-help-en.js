export const formFieldHelpEn = {
	ref: {
		labelKey: "form.ref",
		why: "The free paragraph that sits under the title, before h3. 結論. Use it for where this note came from: the Redmine issue, the upstream commit, a spec sheet or a wiki page.",
		tips: [
			"This box reaches the output untouched, so Textile still works here: \"link text\":https://example.com, *bold*, %{color:red}warning%.",
			"It lands right below the h2. title, so write it as a summary of the whole note rather than as a conclusion.",
			"Leave it empty and nothing is added: h3. 結論 follows the title straight away.",
		],
		sample: {
			source: "textile",
			field: "relatedRef",
			input: "Relates to [[RM-1234]].\nChecked against \"AST2600 SOL guide\":https://example.com/sol, chapter 4.",
		},
	},
	change: {
		labelKey: "form.change",
		why: "What this round of work touched: files, modules, registers or the device tree, one point per line. This box grows into the h3. 修改目標 section on its own, so do not type a heading.",
		tips: [
			"One line only → the output is 修改內容: that line.",
			"Several lines → 修改內容: followed by a run of # list items, one per line.",
			"A leading *, # or 1. you typed yourself is stripped and re-added, so typing it changes nothing.",
			"Leave it empty and the whole h3. 修改目標 section is skipped.",
			"A single capital X is passed through as 修改內容: X — the convention for \"no code changed\".",
		],
		sample: {
			source: "textile",
			field: "changeContent",
			input: "sol-main.cpp: rebind the socket after restarting obmc-console\nentity_manager: add status = \"okay\" to uart4",
		},
	},
	summary: {
		labelKey: "form.summary",
		why: "The bullet points of the conclusion section: what was observed, what was verified, what is still open. One line is one bullet.",
		tips: [
			"One line per bullet; the output prefixes each with *.",
			"Do not type the leading * yourself, or you get * * nested twice.",
			"Blank lines and surrounding spaces are dropped, so separating the box into paragraphs is harmless.",
			"The execution status comes from the dropdown next to this panel, not from this box.",
		],
		sample: {
			source: "textile",
			field: "summary",
			input: "SOL output restored, 20 reboots in a row without losing it\nobmc-console still needs a manual restart, not automated yet",
		},
	},
	envValue: {
		labelKey: "form.env.title",
		why: "The actual value of this test item: firmware version, kernel version, board stepping. The item's name is the row above this box, so only the value goes here.",
		tips: [
			"One line → the output is * Item name: value.",
			"Several lines → * Item name: first, then every line indented one level as *#; that is how several values share one item.",
			"A leading *, # or 1. is stripped and re-laid out, same as the other boxes.",
			"Whether this section is exported at all is the 測試環境 checkbox above, not emptying this box.",
		],
		sample: {
			source: "env",
			label: "BMC Version",
			input: "2.11.0-dev-43-g0a1b2c3\nkernel 5.4.0-mi\ncpld v1.7",
		},
	},
	sectionDesc: {
		labelKey: "section.descLabel",
		why: "The text between the section heading (h3.) and this section's first block. Say what the section proves and how to read the result.",
		tips: [
			"Full Textile is available here: lists, tables, code boxes and {{collapse}} can all be written by hand.",
			"It is output verbatim with nothing prefixed, so a list needs its own *.",
			"Leave it empty and the blocks follow the h3. directly.",
		],
		sample: {
			source: "sections",
			title: "Steps and results",
			input: "Check the UART routing, then SOL reachability:\n* uart4 must be status = \"okay\"\n* the host must show a login prompt",
		},
	},
	blockWork: {
		labelKey: "block.workPath",
		why: "The annotation next to a block. For a diff body it is the path the patch applies to; other bodies usually record a file path, the machine a command ran on, or where a log came from.",
		tips: [
			"It becomes a {{collapse(...)}} box with a shell code frame inside, folded by default in Redmine so it never upstages the block.",
			"The text inside is literal — no Textile markup — so paste terminal output as it is.",
			"Rename the little box with the title field under 可收合項目 above.",
			"Empty (or switched off) and the box is not emitted at all.",
		],
		sample: {
			source: "block",
			part: "workPath",
			type: "implementation",
			input: "(docker)$ cd /home/work/linux-aspeed\n(docker)$ git diff HEAD~1 -- drivers/tty/serial/",
		},
	},
	blockIntro: {
		labelKey: "block.intro",
		why: "A lead-in so the code box is not standing there on its own: what to look at in this block and why it was run.",
		tips: [
			"Textile markup works; the paragraph is output as it is written.",
			"It lands after the block title and before the body's box.",
			"Empty means nothing is added — no blank line either.",
		],
		sample: {
			source: "block",
			part: "intro",
			type: "command",
			input: "First check on the BMC whether the service came up:",
		},
	},
	blockOutro: {
		labelKey: "block.outro",
		why: "A closing line after the block: what this output proves and what to do next because of it.",
		tips: [
			"Textile markup works; the paragraph is output as it is written.",
			"It lands after the body's box, so the reader sees box → conclusion in order.",
			"Empty means nothing is added — no blank line either.",
		],
		sample: {
			source: "block",
			part: "outro",
			type: "command",
			input: "client connected means the socket was rebound — press Enter on the host now.",
		},
	},
	blockContent: {
		labelKey: "block.content",
		why: "The body of this block: code, commands, a run log or plain text. Which box it becomes is decided by the 主體 field above. 新增內容段落 adds another segment, so one block can show a before and an after.",
		tips: [
			"Every segment gets its own box: two segments are two boxes, and no heading is inserted between them.",
			"For an implementation body, every segment after the first grows a Language field, so segments can use different languages.",
			"A segment whose content is blank adds nothing to the output.",
			"The right-click menu adds colour, background and inline code (`@code@`) to plain text.",
		],
		sample: {
			source: "block",
			part: "content",
			type: "command",
			bodyHelp: true,
		},
	},
};
