import { t } from "../../i18n.js";

export function setupMobileHeaderCollapse() {
	setupHeaderActionGroups();
}

function setupHeaderActionGroups() {
	const actions = document.getElementById("headerActions");
	if (!actions || actions.dataset.headerActionGroupsReady === "true") return;

	const storageActions = actions.querySelector(".storage-actions");
	if (!storageActions) return;

	const originalChildren = Array.from(actions.children);
	const extraNodes = originalChildren.filter((node) => node !== storageActions);

	const byId = new Map();
	extraNodes.forEach((node) => {
		if (node.id) byId.set(node.id, node);
	});

	const groups = [];

	const storageGroup = createActionGroup({
		name: "notes",
		labelKey: "header.group.notes",
		panelId: "headerNotesActionsPanel",
	});
	storageGroup.panel.appendChild(storageActions);
	actions.appendChild(storageGroup.root);
	groups.push(storageGroup);

	const groupSpecs = [
		{
			name: "file",
			labelKey: "header.group.file",
			ids: ["copy", "copySections", "txt", "json", "import", "patch"],
		},
		{
			name: "more",
			labelKey: "header.group.settings",
			ids: ["source_code", "reset"],
		},
	];

	groupSpecs.forEach((spec) => {
		const group = createActionGroup({
			name: spec.name,
			labelKey: spec.labelKey,
			panelId: `header${cap(spec.name)}ActionsPanel`,
		});
		spec.ids.forEach((id) => {
			const node = byId.get(id);
			if (node) group.panel.appendChild(node);
		});
		if (spec.name === "more") {
			const open = document.createElement("button");
			open.id = "settingsOpen";
			open.type = "button";
			open.textContent = t("settings.open");
			group.panel.prepend(open);
		}
		actions.appendChild(group.root);
		groups.push(group);
	});

	actions.insertBefore(storageGroup.root, actions.firstChild);

	groups.forEach((group) => {
		group.toggle.addEventListener("click", () => {
			const isAlreadyOpen = group.root.classList.contains("is-open");
			openGroups(groups, isAlreadyOpen ? null : group);
		});
	});

	actions.addEventListener("click", (event) => {
		const command = event.target.closest(".header-action-group-panel button");
		if (command) openGroups(groups, null);
	});

	document.addEventListener("pointerdown", (event) => {
		if (!actions.contains(event.target)) openGroups(groups, null);
	});

	document.addEventListener("keydown", (event) => {
		if (event.key !== "Escape") return;
		const openGroup = groups.find((group) => group.root.classList.contains("is-open"));
		if (!openGroup) return;
		openGroups(groups, null);
		openGroup.toggle.focus();
	});

	openGroups(groups, null);
	actions.dataset.headerActionGroupsReady = "true";

	document.addEventListener("i18n:change", () => {
		groups.forEach((group) => {
			group.toggle.textContent = t(group.labelKey);
		});
	});
}

function openGroups(groups, targetGroup) {
	groups.forEach((group) => {
		const isOpen = group === targetGroup;
		group.root.classList.toggle("is-open", isOpen);
		group.toggle.setAttribute("aria-expanded", String(isOpen));
	});
}

function cap(value) {
	return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

function createActionGroup({ name, labelKey, panelId }) {
	const root = document.createElement("section");
	root.className = "header-action-group";
	root.dataset.headerActionGroup = name;

	const toggle = document.createElement("button");
	toggle.type = "button";
	toggle.className = "header-action-group-toggle";
	toggle.setAttribute("aria-expanded", "false");
	toggle.setAttribute("aria-controls", panelId);
	toggle.textContent = t(labelKey);

	const panel = document.createElement("div");
	panel.id = panelId;
	panel.className = "header-action-group-panel";

	root.appendChild(toggle);
	root.appendChild(panel);

	return { root, toggle, panel, labelKey };
}

setupMobileHeaderCollapse();
