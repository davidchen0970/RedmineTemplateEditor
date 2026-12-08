import { registerPreviewImage } from "../textile/preview.js";
import { readFileAsDataUrl } from "../ui/io/read.js";
import { writeValue } from "../ui/formatting/textarea-edit.js";

export function setupImageDrop() {
	document.addEventListener("dragover", (event) => {
		if (imageFilesFromEvent(event).length) event.preventDefault();
	});

	document.addEventListener("drop", (event) => {
		const files = imageFilesFromEvent(event);
		if (!files.length) return;
		event.preventDefault();

		const target = event.target.closest("[data-cont-index]");
		if (!target) return;

		Promise.all(
			files.map((file) => readFileAsDataUrl(file).then((dataUrl) => ({ name: file.name, dataUrl }))),
		)
			.then((images) => {
			const firstImage = target.value != null ? target.value : "";
			const prefix = firstImage && firstImage.trim() ? "\n" : "";
			const markers = images.map(({ name, dataUrl }) => {
				registerPreviewImage(name, dataUrl);
				return "!" + name + "!";
			});
			if (!markers.length) return;
			writeValue(target, { value: firstImage + prefix + markers.join("\n") });
		})
			.catch(() => {});
	});
}

function imageFilesFromEvent(event) {
	const files = event.dataTransfer ? Array.from(event.dataTransfer.files) : [];
	return files.filter((file) => file && file.type && file.type.startsWith("image/"));
}
