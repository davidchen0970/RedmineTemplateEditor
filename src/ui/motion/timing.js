export const SLIDE_MS = 220;
export const SLIDE_SETTLE_MS = 320;
export const LEAVE_MS = 240;
// The <details> parts of a block card. Mirrors --mo / --mo-ease in assets/styles/motion.css,
// which the Web Animations API call cannot read from a stylesheet.
export const PARTS_MS = 260;
export const PARTS_EASE = "cubic-bezier(0.22, 0.9, 0.32, 1)";
export const DIALOG_LEAVE_MS = 260;
export const DIALOG_LEAVE_SETTLE_MS = 460;
// The popups anchored-popup.js mounts outside their owner. Mirrors --mo-fast in
// assets/styles/motion.css, which the animationend wait has to match by number.
export const POPUP_LEAVE_MS = 150;
export const POPUP_LEAVE_SETTLE_MS = 320;
