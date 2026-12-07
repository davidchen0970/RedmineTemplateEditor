export function placeMenuAt(menu, x, y, margin = 6) {
	const width = menu.offsetWidth;
	const height = menu.offsetHeight;
	const left = Math.max(margin, Math.min(x, window.innerWidth - margin - width));
	const top = Math.max(margin, Math.min(y, window.innerHeight - margin - height));
	menu.style.left = `${left}px`;
	menu.style.top = `${top}px`;
}
