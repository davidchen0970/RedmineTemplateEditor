import { test, before } from "node:test";
import assert from "node:assert/strict";

function makeLocalStorageShim() {
	const store = new Map();
	return {
		getItem: (key) => (store.has(key) ? store.get(key) : null),
		setItem: (key, value) => store.set(key, String(value)),
		removeItem: (key) => store.delete(key),
	};
}

before(() => {
	globalThis.location = { origin: "https://rt.example", pathname: "/editor" };
	globalThis.localStorage = makeLocalStorageShim();
});

const {
	pageStoragePrefix,
	DOCUMENT_INDEX_KEY,
	ACTIVE_DOCUMENT_KEY,
	documentStateKey,
	makeDocumentId,
	readDocumentIndex,
	writeDocumentIndex,
	setActiveDocumentId,
	getActiveDocument,
	safeDocumentName,
	ensureDocumentIndex,
	createDocument,
	deleteDocument,
	renameDocument,
	getActiveDocumentId,
	DEFAULT_DOCUMENT_ID,
	loadState,
	saveState,
	LEGACY_STORAGE_KEY,
} = await import("../../src/core/storage.js");
const stateModule = await import("../../src/core/state.js");

test("pageStoragePrefix encodes origin+path and strips a trailing slash", () => {
	const prefix = pageStoragePrefix();
	assert.ok(prefix.includes("https%3A%2F%2Frt.example%2Feditor"));
	assert.ok(!prefix.endsWith("/"));
});

test("safeDocumentName trims, collapses whitespace and clips to 80 chars", () => {
	assert.equal(safeDocumentName("  a   b  "), "a b");
	assert.equal(safeDocumentName(), "未命名");
	assert.equal(safeDocumentName("x".repeat(200)).length, 80);
});

test("ensureDocumentIndex seeds a default document on first run", () => {
	ensureDocumentIndex();
	const docs = JSON.parse(localStorage.getItem("redmine-template-editor:v4-output-first:page:https%3A%2F%2Frt.example%2Feditor:documents"));
	assert.equal(docs.length, 1);
	assert.equal(docs[0].id, DEFAULT_DOCUMENT_ID);
});

test("createDocument becomes active and unshifts a fresh record", () => {
	const doc = createDocument("  測 試  ");
	assert.equal(doc.name, "測 試");
	assert.equal(getActiveDocumentId(), doc.id);
	const docs = JSON.parse(localStorage.getItem("redmine-template-editor:v4-output-first:page:https%3A%2F%2Frt.example%2Feditor:documents"));
	assert.equal(docs[0].id, doc.id);
	assert.ok(localStorage.getItem("redmine-template-editor:v4-output-first:page:https%3A%2F%2Frt.example%2Feditor:state:" + doc.id));
});

test("deleteDocument refuses to remove the last remaining document", () => {
	localStorage.setItem("redmine-template-editor:v4-output-first:page:https%3A%2F%2Frt.example%2Feditor:documents",
		JSON.stringify([{ id: DEFAULT_DOCUMENT_ID, name: "x" }]));
	assert.equal(deleteDocument(DEFAULT_DOCUMENT_ID), false);
});

test("renameDocument updates the name and timestamp of an existing doc", () => {
	const doc = createDocument("old");
	const renamed = renameDocument(doc.id, "new name");
	assert.ok(renamed);
	assert.equal(renamed.name, "new name");
	assert.equal(renameDocument("no-such-id", "x"), null);
});

test("saveState stamps a fresh updatedAt on the state", () => {
	const s = stateModule.makeState("blank");
	s.updatedAt = "2000-01-01T00:00:00.000Z";
	const saved = saveState(s);
	assert.ok(saved || true);
	assert.notEqual(s.updatedAt, "2000-01-01T00:00:00.000Z");
	assert.ok(!Number.isNaN(Date.parse(s.updatedAt)), `${s.updatedAt} 應是合法 ISO 時間`);
});

test("loadState falls back to the legacy storage key for the default document", () => {
	const legacy = { title: "舊資料", status: "N/A", sections: [], changeContent: "", relatedRef: "" };
	globalThis.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacy));
	const loaded = loadState(DEFAULT_DOCUMENT_ID);
	assert.equal(loaded.title, "舊資料");
	assert.equal(loaded.enabled, undefined);
});

test("loadState swallows corrupt JSON and returns null", () => {
	globalThis.localStorage.setItem("redmine-template-editor:v4-output-first:page:https%3A%2F%2Frt.example%2Feditor:state:nonexistent", "{ nope");
	const out = loadState("nonexistent");
	assert.equal(out, null);
});

test("every document key hangs off the page prefix", () => {
	assert.equal(DOCUMENT_INDEX_KEY(), `${pageStoragePrefix()}:documents`);
	assert.equal(ACTIVE_DOCUMENT_KEY(), `${pageStoragePrefix()}:activeDocument`);
	assert.equal(documentStateKey(), `${pageStoragePrefix()}:state:${DEFAULT_DOCUMENT_ID}`, "no id means the default document");
	assert.equal(documentStateKey("abc"), `${pageStoragePrefix()}:state:abc`);
	assert.notEqual(DOCUMENT_INDEX_KEY(), ACTIVE_DOCUMENT_KEY(), "two different things cannot share a slot");
});

test("makeDocumentId is unique enough to create two hundred of them in a row", () => {
	const ids = Array.from({ length: 200 }, () => makeDocumentId());
	assert.equal(new Set(ids).size, ids.length);
	for (const id of ids) assert.match(id, /^[0-9a-z-]+$/, `${id} has to be safe as a storage key`);
});

test("readDocumentIndex refuses anything that is not a list", () => {
	writeDocumentIndex([{ id: "a", name: "A" }]);
	assert.deepEqual(readDocumentIndex(), [{ id: "a", name: "A" }], "what was written comes back");

	localStorage.setItem(DOCUMENT_INDEX_KEY(), JSON.stringify({ not: "a list" }));
	assert.deepEqual(readDocumentIndex(), [], "an object where a list belongs is an empty library");

	localStorage.setItem(DOCUMENT_INDEX_KEY(), "{ broken");
	assert.deepEqual(readDocumentIndex(), [], "a half-written file is an empty library, not a crash");

	localStorage.removeItem(DOCUMENT_INDEX_KEY());
	assert.deepEqual(readDocumentIndex(), [], "nothing stored is an empty library");
});

test("the active document falls back to the first record", () => {
	writeDocumentIndex([
		{ id: "one", name: "One" },
		{ id: "two", name: "Two" },
	]);
	localStorage.removeItem(ACTIVE_DOCUMENT_KEY());
	assert.equal(getActiveDocumentId(), "one", "nothing stored, so the first document");

	setActiveDocumentId("two");
	assert.equal(getActiveDocumentId(), "two");
	assert.equal(getActiveDocument().id, "two");

	setActiveDocumentId("deleted-while-we-were-away");
	assert.equal(getActiveDocumentId(), "one", "an id that no longer exists is not active");
	assert.equal(getActiveDocument().name, "One");
});

test("deleting the active document moves the reader to what survives", () => {
	const first = createDocument("first");
	const second = createDocument("second");
	assert.equal(getActiveDocumentId(), second.id, "creating one opens it");
	saveState(stateModule.makeState("blank"), second.id);
	assert.ok(localStorage.getItem(documentStateKey(second.id)), "its state is its own");

	assert.equal(deleteDocument(second.id), true);
	assert.equal(localStorage.getItem(documentStateKey(second.id)), null, "the state goes with the document");
	assert.equal(getActiveDocumentId(), first.id, "and the reader lands on what is left");
	const ids = readDocumentIndex().map((doc) => doc.id);
	assert.ok(!ids.includes(second.id), "the deleted record is off the list");
	assert.ok(ids.includes(first.id), "and the document that survives is still on it");
});

test("saving a document's state stamps the index as well", () => {
	const doc = createDocument("stamped");
	writeDocumentIndex([{ id: doc.id, name: "stamped", updatedAt: "2000-01-01T00:00:00.000Z" }]);

	saveState(stateModule.makeState("blank"), doc.id);

	const stored = readDocumentIndex().find((item) => item.id === doc.id);
	assert.notEqual(stored.updatedAt, "2000-01-01T00:00:00.000Z", "the list knows the document changed");
	assert.ok(Date.parse(stored.updatedAt) > 0);
	assert.equal(stored.name, "stamped", "a save never rewrites the name");
});

test("loadState reads one document without borrowing another's", () => {
	const doc = createDocument("mine");
	const state = stateModule.makeState("porting");
	state.title = "only mine";
	saveState(state, doc.id);

	assert.equal(loadState(doc.id).title, "only mine");
	assert.notEqual(loadState(doc.id).title, "Porting SOL function", "the preset is a starting point, not the stored answer");
	assert.equal(loadState(`${doc.id}-never-written`), null, "an unknown document has no state rather than someone else's");
});
