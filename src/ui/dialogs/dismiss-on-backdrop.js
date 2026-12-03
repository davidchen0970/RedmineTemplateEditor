export function dismissOnBackdrop(dialog, beforeClose) {
	dialog.addEventListener("click", (event) => {
		if (event.target !== dialog) return;
		if (beforeClose) beforeClose();
		dialog.close();
	});
	return dialog;
}
