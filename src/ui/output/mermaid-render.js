const READY_EVENT = "mermaid:ready";

export function createMermaidRenderer({ decorate = null } = {}) {
	const cache = new Map();
	let lastHeights = [];
	let waiting = null;
	let runToken = 0;
	const stopWaiting = () => {
		if (!waiting || typeof window === "undefined") return;
		window.removeEventListener(READY_EVENT, waiting);
		waiting = null;
	};
	const measure = (hosts) =>
		hosts.map((host) => {
			const svg = host.querySelector("svg");
			if (!svg) return 0;
			host.classList.add("mermaid-drawn");
			const height = Math.round(svg.getBoundingClientRect().height) || 0;
			if (height > 0) host.style.height = height + "px";
			const source = host.getAttribute("data-mermaid-source");
			if (source != null && height > 0) {
				cache.set(source, { html: svg.outerHTML, height });
			}
			return height;
		});

	return function renderMermaidDiagrams(root) {
		if (!root) return Promise.resolve();
		stopWaiting();
		const token = ++runToken;
		const hosts = [...root.querySelectorAll(".mermaid")];
		const toRender = [];
		hosts.forEach((host, index) => {
			const source = host.getAttribute("data-mermaid-source") ?? "";
			const cached = cache.get(source);
			if (cached) {
				host.innerHTML = cached.html;
				if (cached.height > 0) host.style.height = Math.round(cached.height) + "px";
				host.classList.add("mermaid-drawn");
			} else {
				const reserved = lastHeights[index];
				if (reserved && reserved > 0) {
					host.style.height = Math.round(reserved) + "px";
				}
				toRender.push(host);
			}
		});
		decorate?.(root);
		if (toRender.length === 0) return Promise.resolve();

		const draw = () =>
			window.mermaid.run({ nodes: toRender }).then(
				() => {
					lastHeights = measure(hosts);
					decorate?.(root);
				},
				() => {},
			);
		const ready = () => {
			waiting = null;
			if (token !== runToken) return Promise.resolve();
			return draw();
		};

		return new Promise((resolve) => {
			if (typeof window === "undefined") {
				resolve();
				return;
			}
			if (window.mermaid) {
				ready().then(resolve, resolve);
				return;
			}
			waiting = () => ready().then(resolve, resolve);
			window.addEventListener(READY_EVENT, waiting, { once: true });
		});
	};
}
