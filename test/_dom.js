import { JSDOM, VirtualConsole } from "jsdom";

export function makeDom(bodyHtml = "") {
	const errors = [];
	const virtualConsole = new VirtualConsole();
	virtualConsole.on("jsdomError", (error) => {
		errors.push(error.detail?.stack || error.detail?.message || error.message);
	});

	const dom = new JSDOM(`<!DOCTYPE html><html lang="en"><head></head><body>${bodyHtml}</body></html>`, {
		url: "https://example.test/",
		virtualConsole,
	});
	const w = dom.window;

	for (const name of [
		"window", "document", "navigator", "location", "localStorage",
		"Event", "CustomEvent", "HTMLElement", "HTMLDialogElement",
	]) {
		try {
			Object.defineProperty(globalThis, name, {
				configurable: true,
				writable: true,
				value: name in w ? w[name] : globalThis[name],
			});
		} catch {
		}
	}

	const counts = { showed: 0, closed: 0 };
	Object.defineProperty(w.HTMLDialogElement.prototype, "showModal", {
		configurable: true,
		value() {
			counts.showed += 1;
			this.setAttribute("open", "");
		},
	});
	Object.defineProperty(w.HTMLDialogElement.prototype, "close", {
		configurable: true,
		value() {
			counts.closed += 1;
			this.removeAttribute("open");
		},
	});

	Object.defineProperty(w, "matchMedia", {
		configurable: true,
		value() {
			return {
				matches: false,
				addEventListener() {},
				removeEventListener() {},
				addListener() {},
				removeListener() {},
			};
		},
	});
	globalThis.matchMedia = w.matchMedia;

	return { w, dom, counts, body: w.document.body, errors };
}
