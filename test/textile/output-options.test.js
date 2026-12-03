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

test("the annotation label is a word in both languages, and the seam reads that key", () => {
	assert.equal(zh["block.workPathLabel"], "檔案路徑");
	assert.equal(en["block.workPathLabel"], "file path");
	assert.equal(zh["block.workPathDiff"], "工作路徑");
	assert.equal(en["block.workPathDiff"], "working path");
	assert.equal(textileOptions().workPathDiffLabel, t("block.workPathDiff"));
	assert.equal(textileOptions().workPathLabel, t("block.workPathLabel"));
	assert.ok(!textileOptions().workPathLabel.startsWith("block."), "a real word, not a key name");
});
