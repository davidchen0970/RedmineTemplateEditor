import { closeDialog } from "./animated-close.js";

export function dismissOnBackdrop(dialog, beforeClose) {
	dialog.addEventListener("click", (event) => {
		if (event.target !== dialog) return;
		if (beforeClose) beforeClose();
		closeDialog(dialog);
	});
	return dialog;
}
