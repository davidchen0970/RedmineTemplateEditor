import { registerPreviewImage } from "../../textile/preview.js";
import { readFileAsDataUrl } from "../io/read.js";
import { t } from "../../i18n.js";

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
			if (!img || img.tagName !== "IMG" || !img.dataset.previewName) return;
			if (img.classList.contains("preview-image-pick")) return;
			img.classList.add("preview-image-pick");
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
