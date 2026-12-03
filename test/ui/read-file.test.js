import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "../_dom.js";

async function reader() {
	const { w } = makeDom("");
	globalThis.FileReader = w.FileReader;
	globalThis.Blob = w.Blob;
	globalThis.File = w.File;
	const { readFileAsDataUrl } = await import("../../src/ui/io/read.js");
	return { w, readFileAsDataUrl };
}

const decode = (dataUrl) => Buffer.from(dataUrl.split(",")[1] ?? "", "base64").toString("utf8");

test("readFileAsDataUrl hands back the bytes as a data url", async () => {
	const { w, readFileAsDataUrl } = await reader();
	const url = await readFileAsDataUrl(new w.Blob(["hello world"], { type: "text/plain" }));

	assert.ok(url.startsWith("data:text/plain;base64,"), url);
	assert.equal(decode(url), "hello world");
});

test("readFileAsDataUrl keeps the type a dropped file carried", async () => {
	const { w, readFileAsDataUrl } = await reader();
	const png = new w.File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "diagram.png", { type: "image/png" });
	const url = await readFileAsDataUrl(png);

	assert.ok(url.startsWith("data:image/png;base64,"), url);
	assert.equal(Buffer.from(url.split(",")[1], "base64").subarray(0, 4).toString("hex"), "89504e47");
});

test("an empty file is still a file", async () => {
	const { w, readFileAsDataUrl } = await reader();
	const url = await readFileAsDataUrl(new w.Blob([], { type: "text/plain" }));

	assert.ok(url.startsWith("data:text/plain;base64,"), url);
	assert.equal(decode(url), "");
});

test("text that is not ascii survives the round trip", async () => {
	const { w, readFileAsDataUrl } = await reader();
	const text = "附記：中文、emoji 🎉、以及 \\ 與 \" 字元";
	const url = await readFileAsDataUrl(new w.Blob([text], { type: "text/plain" }));

	assert.equal(decode(url), text);
});

test("readFileAsDataUrl answers with a promise, so a caller can await a drop", async () => {
	const { w, readFileAsDataUrl } = await reader();
	const pending = readFileAsDataUrl(new w.Blob(["x"], { type: "text/plain" }));

	assert.ok(pending instanceof Promise);
	await pending;
});
