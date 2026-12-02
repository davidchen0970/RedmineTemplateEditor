// The app renders Textile from several places -- the live panel, Ctrl+Shift+C, the download, "copy
// selected sections", the add-block help dialog -- and every one of them must ask the same question
// in the same language. A call site that forgets to pass the label still produces valid Textile, just
// with one English word inside a Chinese note, which is the bug this whole seam exists to prevent and
// exactly the kind of thing no other test would notice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { en } from "../../src/locales/en.js";
import { zh } from "../../src/locales/zh.js";
import { t } from "../../src/i18n.js";
import { textileOptions } from "../../src/textile/output-options.js";

const SRC = new URL("../../src", import.meta.url).pathname;
const EXEMPT = ["textile/generator.js", "textile/output-options.js"];
const CALL = /(^|[^.\w])(sectionsTextile|blocksTextile|textile)\s*\(/;

function scripts(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? scripts(path) : path.endsWith(".js") ? [path] : [];
	});
}

test("every place the app renders Textile passes the reader's language", () => {
	const offenders = [];
	for (const path of scripts(SRC)) {
		const rel = relative(SRC, path).split("\\").join("/");
		if (EXEMPT.includes(rel)) continue;
		readFileSync(path, "utf8").split("\n").forEach((line, index) => {
			if (line.trimStart().startsWith("import") || line.trimStart().startsWith("*")) return;
			if (CALL.test(line) && !line.includes("textileOptions()")) offenders.push(`${rel}:${index + 1}: ${line.trim()}`);
		});
	}
	assert.deepEqual(offenders, [], `這些地方渲染 Textile 卻沒有帶上語系標籤：\n${offenders.join("\n")}`);
});

// One word is the outputer's to invent, and it lands in the note. Both languages have to carry it, and
// the seam has to read the key the dictionaries actually define.
test("the annotation label is a word in both languages, and the seam reads that key", () => {
	assert.equal(zh["block.workPathLabel"], "檔案路徑");
	assert.equal(en["block.workPathLabel"], "file path");
	// Two words, because the box holds two different things. The card's field captions read the same
	// keys, so a heading and the field that edits it cannot end up naming different concepts.
	assert.equal(zh["block.workPathDiff"], "工作路徑");
	assert.equal(en["block.workPathDiff"], "working path");
	assert.equal(textileOptions().workPathDiffLabel, t("block.workPathDiff"));
	// t() answers an unknown key with the key itself, which would then be printed into the note as
	// "block.workPathLabel" -- so the wiring is checked, not only the dictionary.
	assert.equal(textileOptions().workPathLabel, t("block.workPathLabel"));
	assert.ok(!textileOptions().workPathLabel.startsWith("block."), "a real word, not a key name");
});
