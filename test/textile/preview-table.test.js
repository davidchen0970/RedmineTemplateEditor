import { test } from "node:test";
import assert from "node:assert/strict";
import {
	escapePreviewHtml,
	parseTableCellHead,
	parseTableCellStyle,
	parsePreviewTableRow,
	registerPreviewImage,
	getPreviewImage,
	renderPreviewImage,
} from "../../src/textile/preview-inline.js";

test("escapePreviewHtml escapes the four characters that build markup", () => {
	assert.equal(escapePreviewHtml('a & b < c > d " e'), "a &amp; b &lt; c &gt; d &quot; e");
	assert.equal(escapePreviewHtml(""), "");
	assert.equal(escapePreviewHtml(undefined), "");
	assert.equal(escapePreviewHtml(0), "0", "a zero is content, not nothing");
});

test("parseTableCellHead separates the markers from the cell body", () => {
	const header = parseTableCellHead("_. Header");
	assert.equal(header.highlight, true);
	assert.equal(header.body, "Header");

	const plain = parseTableCellHead("Plain");
	assert.equal(plain.highlight, false);
	assert.equal(plain.body, "Plain", "a cell with no markers is left as it was typed");

	assert.equal(parseTableCellHead("\\3.Wide").colspan, "3");
	assert.equal(parseTableCellHead("/2.Tall").rowspan, "2");
	assert.equal(parseTableCellHead("<.Left").align, "<");
	assert.equal(parseTableCellHead("=.Center").align, "=");
	assert.equal(parseTableCellHead(">.Right").align, ">");
	assert.equal(parseTableCellHead("^.Top").valign, "^");
	assert.equal(parseTableCellHead("-.Middle").valign, "-");
	assert.equal(parseTableCellHead("~.Bottom").valign, "~");
	assert.equal(parseTableCellHead("{color:red}.Styled").attr, "{color:red}");
});

test("parseTableCellHead takes every marker at once, in Textile's order", () => {
	const head = parseTableCellHead("_\\2<^{width:1px}. Both ");
	assert.equal(head.highlight, true);
	assert.equal(head.colspan, "2");
	assert.equal(head.align, "<");
	assert.equal(head.valign, "^");
	assert.equal(head.attr, "{width:1px}");
	assert.equal(head.body, "Both ", "the leading space goes with the dot, the trailing one is content");

	const colspanOnly = parseTableCellHead("\\2.x");
	assert.equal(colspanOnly.colspan, "2");
	assert.equal(colspanOnly.body, "x");

	const markersOutOfOrder = parseTableCellHead("{width:1px}<.x");
	assert.equal(markersOutOfOrder.align, "", "the style block only ever comes last, so this is no head at all");
	assert.equal(markersOutOfOrder.body, "{width:1px}<.x");

	const notAHead = parseTableCellHead("*. not a marker");
	assert.equal(notAHead.highlight, false);
	assert.equal(notAHead.colspan, "");
	assert.equal(notAHead.body, "*. not a marker");
});

test("parseTableCellStyle turns markers into declarations in a fixed order", () => {
	assert.equal(parseTableCellStyle(parseTableCellHead("{width:1px}.x")), "width:1px");
	assert.equal(parseTableCellStyle(parseTableCellHead("<.x")), "text-align:left");
	assert.equal(parseTableCellStyle(parseTableCellHead("=.x")), "text-align:center");
	assert.equal(parseTableCellStyle(parseTableCellHead(">.x")), "text-align:right");
	assert.equal(parseTableCellStyle(parseTableCellHead("^.x")), "vertical-align:top");
	assert.equal(parseTableCellStyle(parseTableCellHead("-.x")), "vertical-align:middle");
	assert.equal(parseTableCellStyle(parseTableCellHead("~.x")), "vertical-align:bottom");
	assert.equal(
		parseTableCellStyle(parseTableCellHead("<^{width:1px}.x")),
		"width:1px; text-align:left; vertical-align:top",
		"style, then alignment, then vertical alignment, whatever order they are read in",
	);
	assert.equal(
		parseTableCellStyle(parseTableCellHead("\\2<^{width:1px}.x")),
		"width:1px; text-align:left; vertical-align:top",
	);
	assert.equal(parseTableCellStyle(parseTableCellHead("x")), "", "a plain cell gets no style");
});

test("parseTableCellStyle drops what is not a usable declaration", () => {
	assert.equal(parseTableCellStyle(parseTableCellHead("{1px:2}.x")), "", "a property must be a property name");
	assert.equal(parseTableCellStyle(parseTableCellHead("{}.x")), "", "empty braces carry nothing");
	assert.equal(parseTableCellStyle(parseTableCellHead("{width:1!px}.x")), "width:1px", "the value loses what CSS cannot hold");
});

test("getPreviewImage only answers for a name that was registered", () => {
	registerPreviewImage("chart.png", "data:image/png;base64,AAA");
	assert.equal(getPreviewImage("chart.png"), "data:image/png;base64,AAA");
	assert.equal(getPreviewImage("never-sent.png"), undefined);
	assert.equal(getPreviewImage(""), undefined, "no name, no image");
	assert.equal(getPreviewImage(), undefined);

	registerPreviewImage("", "data:image/png;base64,BBB");
	assert.equal(getPreviewImage(""), undefined, "an unnamed registration is ignored");
	registerPreviewImage("no-bytes.png", "");
	assert.equal(getPreviewImage("no-bytes.png"), undefined);
});

test("renderPreviewImage falls back to the name when the bytes never arrived", () => {
	registerPreviewImage("dropped.png", "data:image/png;base64,CCC");
	const held = renderPreviewImage("dropped.png");
	assert.ok(held.includes('src="data:image/png;base64,CCC"'), held);
	assert.ok(held.includes('data-preview-name="dropped.png"'), held);
	assert.ok(held.includes('class="preview-image"'), held);

	const missing = renderPreviewImage("gone.png");
	assert.ok(missing.includes('src="gone.png"'), missing);
	assert.ok(missing.includes('alt="gone.png"'), missing);

	assert.equal(renderPreviewImage(""), "");
	assert.equal(renderPreviewImage("   "), "", "a blank name is not a picture");
	assert.ok(!renderPreviewImage('a"b<img>').includes("<img>"), "the name cannot close its own attribute");
});

test("parsePreviewTableRow turns header markers into th and everything else into td", () => {
	const allData = parsePreviewTableRow("|one|two|");
	assert.equal(allData.match(/<td/g).length, 2);
	assert.ok(!allData.includes("<th"), "nothing is marked, so nothing is a header");

	const marked = parsePreviewTableRow("|_. head|body|");
	assert.ok(marked.includes("<th>head</th>"), marked);
	assert.ok(marked.includes("<th>body</th>"), marked, "one marked cell makes the row a header row");

	const spans = parsePreviewTableRow("|\\2.wide|/3.tall|");
	assert.ok(spans.includes('colspan="2"'), spans);
	assert.ok(spans.includes('rowspan="3"'), spans);

	const styled = parsePreviewTableRow("|<{width:1px}.right aligned|");
	assert.ok(styled.includes('style="width:1px; text-align:left"'), styled);
});

test("parsePreviewTableRow still reads the inline markup inside a cell", () => {
	const row = parsePreviewTableRow("|*bold* and @code@|");
	assert.ok(row.includes("<strong>bold</strong>"), row);
	assert.ok(row.includes("<code>code</code>"), row);
});
