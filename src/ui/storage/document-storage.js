import {
	createDocument,
	createSection,
	deleteDocument,
	ensureDocumentIndex,
	getActiveDocument,
	getActiveDocumentId,
	loadState,
	makeState,
	normalizeState,
	renameDocument,
	setActiveDocumentId,
} from "../../core/state.js";
import { resetPreviewScroll } from "../editor/preview-scroll-burst.js";
import { openNewDocDialog } from "../dialogs/new-doc-dialog.js";
import { confirmDelete } from "../dialogs/confirm-dialog.js";
import { t } from "../../i18n.js";

function asciiCompare(leftValue, rightValue) {
	const left = String(leftValue || "");
	const right = String(rightValue || "");
	const length = Math.min(left.length, right.length);
	for (let characterIndex = 0; characterIndex < length; characterIndex++) {
		const diff = left.charCodeAt(characterIndex) - right.charCodeAt(characterIndex);
		if (diff !== 0) return diff;
	}
	return left.length - right.length;
}

export function setupDocumentStorage({
	getState,
	getActiveId,
	setDocument,
	renderer
}) {
	const select = document.getElementById("storageDocSelect");
	const nameInput = document.getElementById("storageDocName");
	const newBtn = document.getElementById("storageNew");
	const renameBtn = document.getElementById("storageRename");
	const deleteBtn = document.getElementById("storageDelete");
	if (!select || !nameInput || !newBtn || !renameBtn || !deleteBtn) return () => {};

	const renderPicker = () => {
		const documents = ensureDocumentIndex().sort((leftDocument, rightDocument) => asciiCompare(leftDocument.name, rightDocument.name));
		select.replaceChildren(...documents.map((documentRecord) => {
			const option = document.createElement("option");
			option.value = documentRecord.id;
			option.textContent = documentRecord.name || t("storage.unnamed");
			return option;
		}));
		select.value = getActiveId();
		if (document.activeElement !== nameInput) {
			nameInput.value = documents.find((documentRecord) => documentRecord.id === getActiveId())?.name || "";
		}
	};

	const activate = (documentId, message) => {
		resetPreviewScroll();
		setActiveDocumentId(documentId);
		const nextState = normalizeState(loadState(documentId)) || makeState();
		setDocument(documentId, nextState, message);
		renderer.render();
		resetPreviewScroll();
		const preview = document.getElementById("preview");
		if (preview) preview.scrollTop = 0;
		window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
		document.querySelectorAll(".panel-body, textarea, pre, code").forEach((element) => {
			element.scrollTop = 0;
		});
		renderPicker();
		renderer.toast(message);
	};

	select.onchange = () => {
		if (select.value && select.value !== getActiveId()) {
			activate(select.value, t("storage.toast.loaded", { name: getActiveDocument()?.name || t("storage.unnamed") }));
		}
	};
	nameInput.onkeydown = (event) => {
		if (event.key === "Enter") renameBtn.click();
	};
	renameBtn.onclick = () => {
		const documentRecord = renameDocument(getActiveId(), nameInput.value);
		renderPicker();
		renderer.toast(documentRecord ? t("storage.toast.renamed") : t("storage.toast.missing"));
	};
	newBtn.onclick = async () => {
		const current = getState();
		const choice = await openNewDocDialog(current.title || t("ndd.defaultName"), current.noteType);
		if (!choice) return;
		const nextState = makeState(choice.noteType);
		nextState.title = choice.name;
		nextState.sections = choice.sections.map((row) => createSection(row.title, row.enabled));
		const documentRecord = createDocument(choice.name, nextState);
		activate(documentRecord.id, t("storage.toast.created", { name: documentRecord.name }));
	};
	deleteBtn.onclick = () => {
		const documentRecord = getActiveDocument();
		if (!documentRecord) return;
		confirmDelete({
			heading: t("confirm.deleteTitle"),
			text: t("confirm.deleteMsg", { name: documentRecord.name }),
			confirmLabel: t("delete"),
			onConfirm: () => {
				if (!deleteDocument(getActiveId())) {
					renderer.toast(t("storage.toast.guard"));
					return;
				}
				activate(getActiveDocumentId(), t("storage.toast.deleted"));
			},
		});
	};

	renderPicker();
	return renderPicker;
}