// en dictionary for the Redmine Textile Exporter.
export const en = {
	// header groups + flat actions
	"header.group.notes": "Note List",
	"header.group.file": "File",
	"header.group.settings": "More",

	"settings.open": "Settings",
	"settings.heading": "Settings",
	"settings.lang": "Language",
	"settings.theme": "Dark mode",
	"settings.shortcuts": "Keyboard Shortcuts",
	"settings.blockLevel": "Show block level",
	"blockLevel.hide": "Hide",
	"blockLevel.show": "Show",
	"close": "Close",

	// shortcut help dialog + shortcut toasts
	"shortcut.label": "Supported shortcuts",
	"shortcut.note": "Hold Ctrl (⌘ on Mac) + Shift, then press the matching letter key.",
	"shortcut.copy": "Copy Redmine Textile to clipboard",
	"shortcut.json": "Copy the full JSON",
	"shortcut.mermaid": "Export Mermaid PNG and copy Textile",
	"toast.copied": "Textile copied",
	"toast.json": "JSON copied",
	"toast.mermaid": "Mermaid PNG downloaded and Textile copied",

	"action.copy": "Copy Textile",
	"action.download": "Download .textile",
	"action.copySections": "Copy Sections",
	"action.export": "Export JSON",
	"action.import": "Import JSON",
	"action.patch": "Import Patch",
	"action.shortcuts": "Keyboard Shortcuts",
	"action.reset": "Reset",
	"action.source": "Source Code",

	// language toggle (label shows the OTHER language you'll switch to)
	"lang.toggle": "Chinese Mode",

	// brand
	"brand.title": "Redmine Textile Exporter",
	"brand.subtitle": "",
	"header.openMenuAria": "Open header menu",

	// storage
	"storage.selectTitle": "Load saved document",
	"storage.namePlaceholder": "Document name",
	"storage.nameTitle": "Current document name",
	"storage.rename": "Rename",
	"storage.new": "New Note",
	"storage.delete": "Delete Document",

	// generic
	"delete": "Delete",
	"copy": "Copy",
	"cancel": "Cancel",
	"add": "Add",
	"up": "Up",
	"down": "Down",

	// sections & blocks
	"section.newDefault": "New section",
	"section.newHeading": "New section",
	"section.titleLabel": "Section title (h3.)",
	"section.copySuffix": " (Copy)",
	"section.more": "More Options",
	"section.addBlock": "Add Block",
	"section.addSection": "Add Section",
	"section.duplicate": "Duplicate Section",
	"section.collapseBlocks": "Collapse All Blocks",
	"section.orderOrdered": "Convert to Ordered List",
	"section.orderUnordered": "Convert to Unordered List",
	"section.delete": "Delete Section",
	"section.descLabel": "Section Description",
	"section.delText": "Are you sure you want to delete section “{name}”?",
	"block.before": "Insert Block Before",
	"block.after": "Insert Block After",
	"block.copy": "Copy Block",
	"block.workPath": "Annotation",
	"block.workPathLabel": "file path",
	"block.workPathDiff": "working path",
	"block.workPathTitleDiff": "Working path title",
	"block.showWorkPathDiff": "Show working path",
	"block.delete": "Delete Block",
	"block.delText": "Are you sure you want to delete block “{name}”?",
	"block.more": "More",
	// the add-block dialog's collapsible group; block.more is the card's menu button, and the
	// two are different things that used to share one word
	"block.moreFields": "Collapsible items",
	"block.untitled": "Untitled",
	"block.type": "Body / language",
	"block.level": "Level",
	"block.title": "Block title",
	// the parts that wrap any body
	"block.showTitle": "Show title",
	"block.intro": "Add a lead-in paragraph",
	"block.outro": "Add a closing paragraph",
	"block.fold": "Collapse this block",
	"block.foldBadge": "folded",
	"block.foldNa": "This body already carries a collapse box, so it cannot be boxed again",
	"block.narrationHint": "Textile markup; leave empty to skip",
	"block.addContent": "Add content",
	"block.content": "Content",
	"block.contentLabel": "Content",
	"block.lang": "Language",
	"block.workPathTitle": "Annotation title",
	"block.showWorkPath": "Show annotation",
	"block.imageUrl": "Image URL",
	"block.diffFile": "Upload diff / patch",
	"block.diffFallback": "or paste content directly",

	// new-document dialog (New Note form)
	"ndd.name": "Document name",
	"ndd.template": "Templates",
	"ndd.sections": "Sections (check what to include; add/remove)",
	"ndd.addSectionPlaceholder": "New section name",
	"ndd.addSection": "＋ Add section",
	"ndd.remove": "Remove",
	"ndd.create": "Create",
	"ndd.defaultName": "New note",

	// confirm dialog (delete document)
	"confirm.deleteTitle": "Delete Document",
	"confirm.deleteMsg": "Are you sure you want to delete document “{name}”?",
	"storage.toast.deleted": "Document deleted",
	"storage.toast.guard": "You must keep at least one document",
	"storage.unnamed": "Untitled",
	"storage.toast.loaded": "Loaded {name}",
	"storage.toast.renamed": "Name updated",
	"storage.toast.missing": "Current document not found",
	"storage.toast.created": "Created {name}",

	// right-click formatting menus
	"fmt.red": "Mark red",
	"fmt.green": "Mark green",
	"fmt.orange": "Mark orange",
	"fmt.clearColor": "Clear color",
	"fmt.inlineCode": "Mark as code",
	"fmt.clearCode": "Clear code mark",
	"fmt.bgYellow": "Yellow background",
	"fmt.bgCyan": "Cyan background",
	"fmt.bgLightgreen": "Light-green background",
	"fmt.clearBg": "Clear background",

	// the three bodies that are not a language; code bodies are named by their language,
	// which the picker types directly, so they need no label here
	"blocktype.mermaid": "Flowchart",
	"blocktype.image": "Image",
	"blocktype.none": "Text only",
	// names for the bodies the picker does NOT spell out (a code body is called by its language):
	// the help dialog's heading and its body switcher use these
	"blocktype.implementation": "Code",
	"blocktype.command": "Terminal command",
	"blocktype.diff": "Code diff",
	"blocktype.log": "Run log",
	"blocktitle.command": "Command",
	"blocktitle.log": "Log",
	"blocktitle.mermaid": "Flowchart",

	// the body picker's list: group headings, and a one-line note on the entries whose
	// wording does not already say what they output (a language needs no note — its code
	// box is what it says on the tin)
	"bodysuggest.groupBody": "Body",
	"bodysuggest.groupLang": "Language",
	"bodysuggest.none": "Prose, no code box",
	"bodysuggest.image": "Emits !filename!",
	"bodysuggest.mermaid": "Mermaid, drawn in the preview",
	"bodysuggest.shell": "A terminal command box",
	"bodysuggest.diff": "Diff box, patch upload",
	"bodysuggest.log": "A run-log box",
	"bodysuggest.useWord": "Use \"{word}\" as the language",
	"bodysuggest.openList": "List bodies and languages",

	// the "?" beside the body/language field (the copy itself lives in src/content/block-help-*.js)
	"blockhelp.open": "How does “{type}” work?",
	"blockhelp.heading": "Using “{type}”",
	// used when the field holds a language rather than a body name, so the heading does not leave
	// the reader wondering whether python is yet another body
	"blockhelp.headingBody": "Using “{word}” (the {body} body)",
	"blockhelp.bodies": "Read about another body",
	"blockhelp.partsNote": "Every body has the same three parts: Show title, a lead-in paragraph and a closing paragraph. A part left empty adds no line to the output. Folding a whole block is no longer offered.",
	"blockhelp.why": "What belongs here",
	"blockhelp.fields": "How to fill each field",
	"blockhelp.output": "What it outputs",
	"blockhelp.tips": "Good to know",
	"blockhelp.outputSource": "The Textile behind it",
	"blockhelp.mermaidNote": "A diagram is drawn by the chart library, which help does not load: this is its source, and the document preview draws it.",
	"blockhelp.copySample": "Copy example",
	"blockhelp.copied": "Example Textile copied",
	"blockhelp.copyFail": "Copy failed — the example is selected, press Ctrl/⌘ + C",

	// render status
	"status.saveDefault": "Auto-saved --",
	"status.exported": "Exported",
	"status.notExported": "Not exported",

	// form
	"form.env.addCustom": "＋ Add Custom Test Item",
	"form.env.customPlaceholder": "Custom item name",
	"form.env.customDefault": "Custom Item",
	"form.env.command": "Command",
	"form.env.removeTitle": "Remove Item",
	"form.env.delHeading": "Delete Test Environment",
	"form.env.delText": "This environment will no longer be exported. Are you sure you want to delete it?",

	// form (static panel)
	"form.panel.title": "Interactive Form",
	"form.title": "Title (h2.)",
	"form.status": "Execution Status",
	"form.ref": "Summary / Reference",
	"form.change": "Changes / What Changed",
	"form.summary": "Summary Notes (one item per line)",
	"form.env.enabledTitle": "Include test environment in output",
	"form.env.title": "Test Environment",
	"form.env.addItem": "Add Test Item",
	"workspace.resizerAria": "Resize output and form panels",

	// output panel
	"output.eyebrow": "Workspace",
	"output.title": "Redmine Output",
	"output.preview": "Preview",
	"output.textile": "Textile",
	"output.json": "JSON",

	// theme toggle (label = the theme you will switch to)
	"theme.dark": "Dark Mode",
	"theme.light": "Light Mode",

	// copy-sections picker
	"copySections.heading": "Copy Sections",
	"copySections.all": "All",
	"copySections.copy": "Copy",
	"copySections.unnamed": "(Untitled section)",
	"toast.copySections.empty": "No sections to copy",
	"toast.copySections.cancelled": "Copy sections cancelled",
	"toast.copySections.copied": "Copied {count} sections",
	// import / patch
	"import.invalid": "Invalid format",
	"import.toast.done": "JSON data imported",
	"import.alert.fail": "JSON import failed: {msg}",
	"import.patch.none": "Patch import failed: no diff blocks found",
	"import.patch.progress": "Converting file {converted}/{total}: {name}",
	"import.patch.done": "Imported {total} files!",
	"import.toast.patchDone": "Imported {total} code units",
	"import.resetConfirm": "Clear the current document and reset?",
	// dialogs / confirm / prompt
	"dialog.confirm": "Confirm",
	"dialog.ok": "OK",
	// preset-switch guard / shortcuts
	"preset.confirmReplace": "Switching the template will replace the current form. Continue?",
	"shortcut.err.run": "Shortcut failed: {msg}",
	// preview / image replace
	"preview.empty": "Nothing to preview yet",
	"image.loadFailTitle": "Image failed to load; click to re-pick an image",
	"image.pickHint": "click to select preview image",
	// export toast
	"toast.exportCopied": "Textile copied, and a JSON file was also saved",
	// mermaid export / output stats
	"mermaid.exportTitle": "Download PNG",
	"mermaid.size": "Resize method",
	"mermaid.optionScale": "Scale (native resolution × factor)",
	"mermaid.optionWidth": "Fixed width (px)",
	"mermaid.scale": "Scale",
	"mermaid.width": "Width (px; height scales to keep the aspect)",
	"mermaid.download": "Download",
	"mermaid.error.download": "Mermaid PNG download failed:",
	"mermaid.error.svgSize": "Could not get the SVG size",
	"mermaid.error.svgLoad": "SVG could not be loaded as an image",
	"mermaid.error.canvas": "Browser could not create a Canvas 2D environment",
	"mermaid.error.png": "Browser could not create the PNG",
	"output.charLine": "{chars} chars · {lines} lines",

};
