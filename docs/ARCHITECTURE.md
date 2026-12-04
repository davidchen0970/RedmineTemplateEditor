# Project Architecture

## Entry points

- `index.html`: application shell and markup.
- `src/main.js`: application bootstrap, state coordination, and event wiring.
- `assets/styles/main.css`: application presentation.

## Source modules

The `src/` tree is organised in layers, from the most dependency-free to the most UI-coupled:

### `src/core/` — pure, browser-independent state layer (no DOM, no imports from UI)

- `src/core/state.js`: state factories and normalization.
- `src/core/model.js`: the state shape, presets, and model-level helpers.
- `src/core/storage.js`: document index / active-document / per-document `localStorage` persistence.
- `src/core/text.js`: small shared text helpers (`safe`, `toNonEmptyTrimmedLines`, `escapeHtml`).

### `src/textile/` — Redmine Textile output & preview (may depend on core)

- `src/textile/generator.js`: Redmine Textile output generation and code-block normalization.
- `src/textile/output-options.js`: `textileOptions()`, the words the outputer is allowed to invent (the annotation box's heading, in both its spellings) in the language the app is showing. Every call site in `src/app/` and `src/ui/` passes it into `textile()` / `sectionsTextile()` / `blocksTextile()`, which is what keeps `i18n.js` out of `generator.js`.
- `src/textile/preview.js`: Textile-to-HTML preview parsing and inline rendering.
- `src/textile/preview-inline.js` / `preview-style.js`: inline/token rendering and CSS-style sanitization.

### `src/ui/` — DOM rendering and browser controls (may depend on core and Textile)

- `src/ui/editor/…`: editor controls and DOM rendering; `renderer.js` here is a small facade.
- `src/ui/editor/body-choice.js`: the one mapping between the body/language the user types (`c`, `shell`, `dts`, 「只有文字」…) and the stored `type` + first-segment language. Pure data, so the round trip every stored block must survive is unit-tested without a DOM.
- `src/content/…`: prose, not UI chrome — the per-body articles behind the body picker's `?` (`block-help-zh.js` / `block-help-en.js`), the per-field articles behind the `?` on every multi-line box (`form-field-help-zh.js` / `form-field-help-en.js`), and the sample block each article demonstrates with (`block-samples.js`). They stay out of the `t()` dictionaries whose key parity the locale test guards, but they reference fields *by dictionary key*, so renaming a button cannot leave the articles describing a label that no longer exists.
- `src/ui/dialogs/field-help-dialog.js`: the expanded view of a field's article — the same sections `field-help.js` puts in its popover, rendered into a `<dialog>` through the shared `renderHelpBody()`, plus the rendered note (`textileToPreviewHtml`, with Mermaid painted by `mermaid-render.js`) that the quick look leaves out. One source for both sizes, so they can never disagree. It closes through `closeDialog()` like every other dialog, which `test/ui/dialogs-leave-with-animation.test.js` holds it to.
- `src/ui/dialogs/block-help-dialog.js`: renders one of those articles and generates its example through `blocksTextile()`, so "what it outputs" is the outputer's real answer rather than a hand-copied snippet.
- `src/ui/editor/field-help.js`: the `?` in the label row of every multi-line box, and the one popover it opens. The articles are in `src/content/`; the "this is what it outputs" box runs `sample.source` through the real outputer, so the copy cannot drift from the generator. The popover's 展開 button hands the same `renderHelpBody()` to `src/ui/dialogs/field-help-dialog.js` for a larger read — one source for both sizes. The clicks are caught by one delegated `capture` listener rather than per field — the form is rebuilt constantly, and capture is what keeps a `?` inside a `<summary>` from folding the part it explains. `syncFieldHelp()` is called by the render path: a re-render that kept the `?` keeps the popover glued to it, one that threw it away closes it instead of leaving it floating. The `?` is never inside its field's `<label>`: a button in a label becomes that label's control, so clicking the field's name would open the help and the box would lose its accessible name.
- `src/ui/editor/body-combo.js`: the free-text field's suggestion list (bodies and languages, with a one-line note on the entries whose name does not say what they emit). Deliberately not a `<datalist>`: the browser positions that popup itself, and filters it by the value already in the field.
- `src/ui/dom/anchored-popup.js`: the shared placement for popups mounted outside their owner (re-anchor on scroll, flip above when the viewport edge is close, clamp horizontally, and mount inside the `<dialog>` that hosts the anchor — a modal dialog paints over anything outside it).
- `src/ui/dialogs/…`: block picker, new-doc dialog, image-replace picker.
- `src/ui/dialogs/animated-close.js`: how a dialog leaves. The browser gives a `<dialog>` an entrance from the stylesheet and no exit — `close()` hides the box in the frame the click is answered — so `closeDialog` holds it open for the `dialog[open].closing` keyframes and closes it when they are over, and `setupAnimatedDialogClose` (installed once in `main.js`) takes over the two closes no call site owns: Escape and a `method="dialog"` form submit. Every dialog therefore leaves by the same door, including one written later; `test/ui/dialogs-leave-with-animation.test.js` is what keeps them all honest.
- `src/ui/motion/…`: card slide / stage DOM animations (`card-slide.js`, `card-stage.js`, `details-slide.js`, `timing.js`). `timing.js` is the one place a duration is written in JS, and it mirrors the `--mo*` custom properties in `assets/styles/motion.css` rather than reading them, which the Web Animations API cannot do.
- `src/ui/io/…`: file download (`download.js`) and file/image read (`read.js`).
- `src/ui/formatting/…`: inline style / color / code context menus. All three share one menu node and open on any textarea or text input that has a selection; `field-help.js` says so in every field's article, and `test/content/form-field-help.test.js` checks the quoted markup against what `inline-styles.js` / `code-markers.js` actually build, while `test/ui/multiline-fields-have-help.test.js` fails if a menu stops targeting `textarea`.
- `src/ui/output/…`: output view and Mermaid SVG-to-PNG export.
- `src/ui/shell/…`: header, notifications, and workspace resize behaviors.
- `src/ui/storage/document-storage.js`: localStorage document picker.
- `src/ui/theme/theme.js`: light / dark theme switch.
- `src/ui/dom/card.js`: card lookup/helpers.

### `src/app/` — application-level actions that wire multiple concerns together

- `src/app/file-actions.js`, `export-actions.js`, `import-actions.js`, `image-drop.js`.

## Design rule

Core modules (`src/core/`) must not import UI modules. Textile modules may depend on core helpers. UI modules may depend on core and Textile modules. `src/app/` coordinates concerns that span more than one area. `main.js` composes the modules and owns application-level workflow.

## UI composition

`src/ui/editor/renderer.js` is a small facade. Feature modules own forms, sections, blocks, dialogs, output, notifications, and verification snippets independently.
