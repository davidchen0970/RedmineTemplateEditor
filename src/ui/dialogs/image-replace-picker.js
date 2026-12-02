import { registerPreviewImage } from "../../textile/preview.js";
import { readFileAsDataUrl } from "../io/read.js";
import { t } from "../../i18n.js";

/*
 * An image name in a note is a Redmine attachment, and this browser usually cannot fetch it: the note
 * is written before the picture is uploaded. So a picture that fails to load does not stay a broken
 * icon -- it grows words saying what is missing, and both it and those words open the picker that
 * supplies the file.
 *
 * Listeners sit on the document, not on one container, because two places render Textile: the preview
 * panel and the add-block help dialog. The reader who is being shown what a note looks like deserves
 * the same recovery as the reader looking at their own note. And an image that does resolve -- one
 * dropped into this session, or a file the site serves -- is left completely alone: it renders itself.
 */
export function setupImageReplacePicker(renderPreview) {
	const fileInput = document.createElement("input");
	fileInput.type = "file";
	fileInput.accept = "image/*";
	fileInput.hidden = true;
	document.body.appendChild(fileInput);

	let pendingName = null;

	document.addEventListener(
		"error",
		(event) => {
			const img = event.target;
			// tagName rather than `instanceof HTMLImageElement`: any element that fails to load reaches
			// a document-level listener, and the name check below is what actually identifies one of ours.
			if (!img || img.tagName !== "IMG" || !img.dataset.previewName) return;
			// One re-render per failure: an image can error again while the label is already there.
			if (img.classList.contains("preview-image-pick")) return;
			img.classList.add("preview-image-pick");
			// The title is the whole sentence for a mouse; the words next to the frame are what a
			// reader sees without hovering, and what a keyboard reader reaches.
			img.title = t("image.loadFailTitle");
			const hint = document.createElement("button");
			hint.type = "button";
			hint.className = "preview-image-pick-hint";
			hint.dataset.previewName = img.dataset.previewName;
			hint.textContent = t("image.pickHint");
			img.insertAdjacentElement("afterend", hint);
		},
		true,
	);

	document.addEventListener("click", (event) => {
		const target = event.target.closest
			? event.target.closest("[data-preview-name].preview-image-pick, [data-preview-name].preview-image-pick-hint")
			: null;
		if (!target) return;
		pendingName = target.dataset.previewName;
		fileInput.value = "";
		fileInput.click();
	});

	fileInput.addEventListener("change", () => {
		const file = fileInput.files[0];
		pendingName = file && file.type && file.type.startsWith("image/") ? pendingName : null;
		if (!pendingName) return;
		readFileAsDataUrl(file)
			.then((dataUrl) => {
				const name = pendingName;
				pendingName = null;
				registerPreviewImage(name, dataUrl);
				if (typeof renderPreview === "function") renderPreview();
			})
			.catch(() => {
				pendingName = null;
			});
	});

	return () => fileInput.remove();
}
