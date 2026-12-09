# Project Architecture

## Entry points

- `index.html`: application shell and markup.
- `src/main.js`: application bootstrap, state coordination, and event wiring.
- `assets/styles/main.css`: application presentation.

## Data flow

`state` is the only thing the application keeps. Everything in the right-hand pane — the Textile, the preview, the JSON — is derived from it on demand, and no derived value is ever written back.

```text
writer ──► mutates `state` ──► changed() ──┬─► exportStatus = not exported
                                            ├─► save() ──► saveState(state, id) ──► localStorage
                                            └─► renderOut() ──► renderOutput(state, view)
```

The writers are every editable surface in the form — a field, a toggle, a dialog, an import, a formatting menu. The views:

| `view` | What lands in the right-hand pane |
| --- | --- |
| `raw` | `textile(state, textileOptions())` |
| `preview` | `textileToPreviewHtml(raw)`, then `renderMermaidDiagrams()` paints the Mermaid blocks in place |
| `json` | `JSON.stringify(state, null, 2)` |

`renderOutput()` computes `raw` for all three, including `json`, and the character/line counter under the pane reads it. So the derived Textile is rebuilt on every keystroke no matter which view is showing; nothing caches it.

**One write path.** `bindInput()` in `src/ui/editor/form-renderer.js` sets `element.oninput = () => { setter(value); changed(); }`, and every other writer takes the same route through `changed()` — the add-block dialog, a section toggle, the verification snippet, and an import, which does `setState(normalizeState(value)); changed(); renderer.render();`. That is why `src/ui/formatting/textarea-edit.js` refuses to synthesize a second `input` event: the editing engine already fires the one this path listens for, and a field that hears it twice is rebuilt under the reader's caret.

**A value change and a shape change are two different asks.** `changed()` saves and re-derives the output but never rebuilds the form, which is what keeps the caret and the scroll position through typing. A change that alters the *structure* of the form adds the full pass itself, straight after:

```text
 changed();  render();
                └─► presets · fields · toggles · sections · renderOut · save status · syncFieldHelp
```

Those two overlap on purpose: `render()` ends with `renderOut()`, so a structural edit derives the output twice rather than the caller having to know which half of the render a given change needs.

**The preview parses the generated Textile, not the state.** `renderOutput()` computes `textile(state, textileOptions())` once and hands that string to `textileToPreviewHtml()`, so the preview is a rendering of the exact markup the server will receive — not a second, independent interpretation of the model. This is also why the help dialogs label it as the editor's own rendering: the generator's output is the contract, Redmine's CSS is not.

**Locale sits outside the funnel.** `setLocale()` repaints static text and broadcasts `i18n:change`; `main.js` answers by calling `render()` and `renderOut()`. It never calls `changed()`. Because the words the outputer invents are resolved from `textileOptions()` at render time, switching language re-derives the Textile without mutating anything stored — see *Locale at write time* under **Design rule**.

**Loading a document swaps the reference, it does not merge.** `setupDocumentStorage` calls back into `main.js`'s `setDocument`, which replaces `state`, resets `exportStatus` and sets the save line, and then the module calls `renderer.render()`. Two documents' state can therefore never interleave, and a partially-loaded document cannot render.

## Source modules

The `src/` tree is organised in layers, listed below in the same order as the Design rule section: from the most dependency-free to the most UI-coupled.

### `src/core/` — the state layer: no DOM, no locale, imports nothing outside `core/`

`src/core/state.js` is the layer's only public entry: it contains nothing but `export *` from the three files below, and every consumer in `src/` imports through it. The other three are internal splits of one module, not three modules — import `core/state.js`.

`core/storage.js` reads `localStorage` and `location`, and that is the full extent of what `core/` needs from a browser: `test/core/storage.test.js` shims those two and nothing else. No module in `core/` reaches for a node, which is what the DOM check in `test/layering.test.js` holds.

- `state.js`: the facade (re-exports `text.js`, `model.js`, `storage.js`).
- `model.js`: the state shape, factories and normalization (`makeState`, `normalizeState`, `createSection`, `createEnvItem`, `createId`), and the `presets` / `presetsEn` templates.
- `storage.js`: document index / active-document / per-document `localStorage` persistence (`loadState`, `saveState`, `LEGACY_STORAGE_KEY`).
- `text.js`: small shared text helpers (`safe`, `toNonEmptyTrimmedLines`, `escapeHtml`, `DEFAULT_CODE_LANG`).

### `src/i18n.js` and `src/locales/` — the active locale and the dictionaries

- `src/i18n.js`: owns the active locale and the two ways a string is read. `t(key, vars)` resolves a key (with `{name}` placeholders filled from `vars`) and falls back to the key itself when nothing matches, so a missing entry shows up as a visible key rather than an empty box. `applyStaticText(root)` walks `data-i18n`, `data-i18n-ph`, `data-i18n-title` and `data-i18n-aria` and repaints the markup that was written into `index.html` rather than rendered from state. The locale is stored under `redmine.locale`, falls back to `navigator.language`, and defaults to `zh`.
- `src/locales/zh.js`, `src/locales/en.js`: flat key → string dictionaries. They import nothing and hold no behaviour, which is what lets `test/i18n/locale-parity.test.js` compare them as two key sets: same keys, all strings, no key translated in one language and blanked in the other.

Switching language is a broadcast, not a re-render of everything: `setLocale()` repaints the static text itself and dispatches `i18n:change`, and each module that owns a node built outside the render path (menus, dialogs, the header) listens and repaints its own. `main.js` answers the same event by re-rendering the form and the output. A new locale-sensitive surface therefore subscribes on its own; nothing has to be added to a central list.

### `src/textile/` — Redmine Textile output & preview (may depend on core and `i18n.js`)

- `src/textile/generator.js`: Redmine Textile output generation and code-block normalization. Imports `core/state.js` and nothing else — no locale.
- `src/textile/output-options.js`: `textileOptions()`, the words the outputer is allowed to invent (the annotation box's heading, in both its spellings) in the language the app is showing. Every call site in `src/app/` and `src/ui/` passes it into `textile()` / `sectionsTextile()` / `blocksTextile()`, which is what keeps `i18n.js` out of `generator.js`. See *Locale at write time* under **Design rule** for why that is a storage invariant rather than a layering preference.
- `src/textile/preview.js`: Textile-to-HTML preview parsing and inline rendering. Unlike `generator.js` this one *does* import `t()` from `i18n.js`, and that is not an oversight — see the same note.
- `src/textile/preview-inline.js` / `preview-style.js`: inline/token rendering and CSS-style sanitization.

### `src/content/` — the help articles, as data (may depend on core and `i18n.js`)

Prose, not UI chrome: the per-body articles behind the body picker's `?` (`block-help-zh.js` / `block-help-en.js`), the per-field articles behind the `?` on every multi-line box (`form-field-help-zh.js` / `form-field-help-en.js`), and the sample block each article demonstrates with (`block-samples.js`).

They stay out of the `t()` dictionaries whose key parity `test/i18n/locale-parity.test.js` guards — a page of prose is not a dictionary entry — but they name fields *by dictionary key* rather than by label, so renaming a button cannot leave an article describing a label that no longer exists. `test/content/form-field-help.test.js` checks that the markup an article quotes is still what the menus build.

`ui/` imports this area and never holds prose: `ui/editor/field-help.js` reads the articles and `ui/dialogs/*-help-dialog.js` renders them, so the copy has one home and both sizes of help view read the same source.

### `src/ui/` — DOM rendering and browser controls (may depend on core, Textile, content and `i18n.js`)

- `src/ui/editor/…`: editor controls and DOM rendering; `renderer.js` here is a small facade.
- `src/ui/editor/body-choice.js`: the one mapping between the body/language the user types (`c`, `shell`, `dts`, 「只有文字」…) and the stored `type` + first-segment language. Pure data, so the round trip every stored block must survive is unit-tested without a DOM.
- `src/ui/dialogs/field-help-dialog.js`: the expanded view of a field's article — everything `field-help.js` puts in its popover, rendered into a `<dialog>` through the shared `renderHelpBody()`, plus the two things the quick look leaves out: the rendered note (`textileToPreviewHtml`, with Mermaid painted by `mermaid-render.js`, and labelled as the editor's own rendering rather than the server's) and the note about the selection menu. One source for both sizes, so the larger read can add depth but cannot contradict the smaller one. It closes through `closeDialog()` like every other dialog, which `test/ui/dialogs-leave-with-animation.test.js` holds it to.
- `src/ui/dialogs/block-help-dialog.js`: renders one of those articles and generates its example through `blocksTextile()`, so "what it outputs" is the outputer's real answer rather than a hand-copied snippet.
- `src/ui/editor/field-help.js`: the `?` in the label row of every multi-line box, and the one popover it opens. The articles are in `src/content/`; the "this is what it outputs" box runs `sample.source` through the real outputer, so the copy cannot drift from the generator. The popover's 展開 button hands the same `renderHelpBody()` to `src/ui/dialogs/field-help-dialog.js` for a larger read — one source for both sizes, told apart by the `view` each is given: the quick look spends its height on that field's own `why` and tips, because a hint below its fold is a hint nobody finds, and leaves the note about the selection menu to the expanded view. There the note is also dropped for any box whose frame keeps markup literal (`bodyKeepsMarkupLiteral()` in `body-choice.js`), so no field offers to colour a code or log frame. The clicks are caught by one delegated `capture` listener rather than per field — the form is rebuilt constantly, and capture is what keeps a `?` inside a `<summary>` from folding the part it explains. `syncFieldHelp()` is called by the render path: a re-render that kept the `?` keeps the popover glued to it, one that threw it away closes it instead of leaving it floating. The `?` is never inside its field's `<label>`: a button in a label becomes that label's control, so clicking the field's name would open the help and the box would lose its accessible name.
- `src/ui/editor/body-combo.js`: the free-text field's suggestion list (bodies and languages, with a one-line note on the entries whose name does not say what they emit). Deliberately not a `<datalist>`: the browser positions that popup itself, and filters it by the value already in the field.
- `src/ui/dom/anchored-popup.js`: the shared placement for popups mounted outside their owner (re-anchor on scroll, flip above when the viewport edge is close, clamp horizontally, and mount inside the `<dialog>` that hosts the anchor — a modal dialog paints over anything outside it). Two things it refuses to do: **pin** — a page can be scrolled back, so a popup mounted on the page is placed against its anchor and rides off the top with it when the anchor does, rather than being clamped to the edge of the window where it would sit detached from the field it explains (a popup mounted inside a `<dialog>` cannot be scrolled back to, so there the dialog's edges do clamp it); and **overspill** — while the anchor is on screen the chosen side is measured and the box is capped to that room (never under 120px), so it stays against its field instead of hanging off the viewport, and the copy scrolls inside it. The room it measures is bounded below by the app's sticky header (the `chrome` option): the header is where the document list hangs off, it is painted above these popups, and a popup that treated the top of the screen as its floor would sit on top of chrome that outranks it. A scroll that started inside the popup is not a scroll of the page either — the anchor has not moved, so re-anchoring there would slide the box out from under the reader's own scroll or click. Both make a caller's own ordering matter: `show()` places the node from its current height, so anything that fills the node after opening has to call `place()` once the content is in — otherwise the popup is measured against whatever the *previous* field left behind. It owns the way out as well as the way in: `hide()` holds the node up for one `mo-pop-out` and closes on `animationend`, because a `[hidden]` toggle on a node that animated in reads as a glitch rather than a dismissal, and the three popups built on it (the field's help, the body picker's list, the block's more menu) would otherwise each have to remember that. Re-opening during the exit cancels it, and a node that cannot animate — reduced motion, or an engine without `getAnimations` — closes on the spot rather than waiting for a `POPUP_LEAVE_SETTLE_MS` that would only look like a lag.
- `src/ui/dom/menu-placement.js`: where a menu that follows the pointer goes. `anchored-popup.js` has an element to anchor to and can clamp against it; the three selection menus are summoned at a coordinate, so they get the one rule that fits a coordinate: never let the box hang off an edge. A phone-width e2e opens one at the far right of a field to hold them to it.
- `src/ui/dialogs/…`: block picker, new-doc dialog, image-replace picker.
- `src/ui/dialogs/animated-close.js`: how a dialog leaves. The browser gives a `<dialog>` an entrance from the stylesheet and no exit — `close()` hides the box in the frame the click is answered — so `closeDialog` holds it open for the `dialog[open].closing` keyframes and closes it when they are over, and `setupAnimatedDialogClose` (installed once in `main.js`) takes over the two closes no call site owns: Escape and a `method="dialog"` form submit. Every dialog therefore leaves by the same door, including one written later; `test/ui/dialogs-leave-with-animation.test.js` is what keeps them all honest. One consequence for anyone measuring the animations rather than triggering them: the entrance is a stylesheet animation on `dialog[open]`, so it is only created at the next style update, and a close answered in the frame the dialog opened in replaces `mo-pop` with `mo-pop-out` before it ever existed — a dialog dismissed that fast really does leave without arriving.
- `src/ui/dialogs/focus-back.js`: where the caret is when a dialog stops covering the page. A closed `<dialog>` hands focus back to whatever the browser thinks was focused before it opened, and for a dialog reached from a header menu that is the row the reader just pressed — which the menu folded away on the way in (`mobile-header.js` closes a group as soon as one of its rows is clicked, and a closed panel is `visibility: hidden`). Handing focus back to something that cannot take it leaves the page with no sequential-focus anchor, which is the same as the Tab key going nowhere (Safari/WebKit does this outright; elsewhere the browser happens to fall back to the top of the document). So the opening call site names its own row (`settings-dialog.js` reads it off the click, because by the time its `document`-level listener runs the menu has already closed; `new-doc-dialog.js` reads `document.activeElement`, because its handler is the row's own and runs before the menu's), and the menu toggle is looked up then too — while the menu is still on the page. On close, focus goes to the first of the two that actually accepts it. `e2e/editor/help-visibility.spec.js` starts its Tab traversal from a named box for the same reason: a traversal with no anchor of its own cannot tell a hidden `?` from a dead browser.
- `src/ui/motion/…`: card slide / stage DOM animations (`card-slide.js`, `card-stage.js`, `details-slide.js`, `timing.js`). `timing.js` is the one place a duration is written in JS, and it mirrors the `--mo*` custom properties in `assets/styles/motion.css` rather than reading them, which the Web Animations API cannot do.
- `src/ui/formatting/textarea-edit.js`: the one way a menu writes into a field the reader is typing in. `code-markers.js` and `inline-styles.js` compute the new text; this is where it lands, and it lands through `document.execCommand("insertText")` rather than the `value` setter because the setter **resets that field's undo list**: a reader who coloured a word and pressed Ctrl+Z got no step back at all, and one Ctrl+Y replayed everything they had typed into that box (measured in `chromium` and `firefox`, and the second one is data loss). Going through the editing pipeline costs nothing extra — the engine fires the `input` event that `form-renderer.js` listens for, so the nine places that used to synthesize an `input` event are gone with it — and `writeValue(el, { value, start, end })` derives the edited stretch itself from the common prefix and suffix of the old and new text, so the pure helpers keep their `{ value, start, end }` shape and never learn about the DOM. Two things it refuses: a box that is `readOnly` (the generated `#out` is not typed in on the reader's behalf), and a second `input` event when the engine already sent one (`changed()` hearing twice rebuilds the field and eats what the reader typed next). `document.execCommand` is a deprecated name with no replacement that reaches the native undo list, so `writeThroughEngine` **verifies the value actually changed** and falls back to the setter plus one synthetic event — which is also the whole reason `test/ui/text-*-menu.test.js` still passes untouched: jsdom has no `execCommand`, so the menu tests exercise the fallback while `e2e/editor/undo.spec.js` holds the real engines to the undo behaviour.
- `src/ui/io/…`: file download (`download.js`) and file/image read (`read.js`).
- `src/ui/formatting/…`: inline style / color / code context menus. All three share one menu node and open on any textarea or text input that has a selection, on right-click and on touch and hold alike — which is why the menu that closes on an outside click closes on `pointerdown` instead: the press of a long-press ends with a synthetic click on the field itself, and dismissing on that would close the menu the gesture just summoned. `field-help.js` says so in the articles whose output Redmine reads as Textile, and `test/content/form-field-help.test.js` checks the quoted markup against what `inline-styles.js` / `code-markers.js` actually build, while `test/ui/multiline-fields-have-help.test.js` fails if a menu stops targeting `textarea` or stops reading the selection.
- `src/ui/output/…`: output view and Mermaid SVG-to-PNG export.
- `src/ui/shell/…`: header, notifications, and workspace resize behaviors.
- `src/ui/storage/document-storage.js`: localStorage document picker.
- `src/ui/theme/theme.js`: light / dark theme switch.
- `src/ui/theme/help-visibility.js`: the Settings row that puts every `?` away. The switch only writes `body[data-help="off"]`, and one rule in `forms-components.css` hides both kinds of `?` with it — the field's (`.field-help-btn`) and the body picker's (`.body-help-btn`, styled in `editor-blocks.css`). Not rendering them instead would need a full re-render to flip (losing the caret and the scroll the reader was using), would leave the three `?` written into `index.html` to be pulled out by a second mechanism, and would make `test/ui/multiline-fields-have-help.test.js`'s promise — every multi-line box has a `?` — true or false depending on a preference. `main.js` closes an open popover on the way out; no renderer has to know the setting exists.
- `src/ui/dom/card.js`: card lookup/helpers.

### `src/app/` — application-level actions that wire multiple concerns together

- `src/app/file-actions.js`, `export-actions.js`, `import-actions.js`, `image-drop.js`.

## Design rule

Dependencies point one way, from the most dependent area down to the least:

| Area | May import | Why |
| --- | --- | --- |
| `src/core/` | `src/core/` only | No DOM, no locale. This is what lets the model run under plain `node --test` with no browser. |
| `src/i18n.js` | `src/locales/` | The dictionaries are leaves. `i18n.js` owns the active locale and the `i18n:change` event. |
| `src/textile/` | `src/core/`, `src/i18n.js` | Generation and preview both work on the model; the preview also names things for the reader. |
| `src/content/` | `src/core/`, `src/i18n.js` | Prose is data, not chrome. Articles reference fields *by dictionary key*, so a renamed label cannot silently strand them. |
| `src/ui/` | `src/core/`, `src/textile/`, `src/content/`, `src/i18n.js` | Everything that touches a node. |
| `src/app/` | any area below | The coordinator, and the only layer allowed to span areas. |
| `src/main.js` | anything | The composition root; owns application-level workflow. |

`test/layering.test.js` reads every `import` in `src/` and asserts this table, so the rule cannot drift from the code without CI failing. It is what lets `README.md` say the tree enforces one-way dependencies.

Two things this table says that the one-paragraph version of the rule hid:

### Locale at write time

`textile/` does not reach `i18n.js` uniformly, and the asymmetry is the actual rule. `generator.js` never imports the locale: every word the outputer invents arrives through the `textileOptions()` argument. `preview.js` imports `t()` directly. The difference is the lifetime of the string:

- Generated Textile is written into `localStorage` and read back later, possibly under another UI language. A heading resolved at generation time would freeze the language of stored data, so `output-options.js` is a port and `generator.js` stays locale-free.
- Preview HTML is rebuilt from state on every keystroke and never stored, so `preview.js` can resolve `t()` at read time and follow the UI language on its own.

So the invariant is **nothing that writes into stored state may read the locale at write time** — not "the textile layer is locale-free". Adding a `t()` call inside `generator.js` would be a data bug, not a style violation.

### Two edges currently point the wrong way

| Upward import | What it reaches | Why a dialog could reach it |
| --- | --- | --- |
| `ui/dialogs/add-block-dialog.js` → `app/import-actions.js` | `patchItemPath`, `splitPatch` | Pure text helpers: no DOM, no locale. |
| `ui/dialogs/shortcut-help-dialog.js` → `app/keyboard-shortcuts.js` | `SHORTCUTS` | A data table: the dialog renders it, the handler reads it. |

Both are `ui → app`, so each closes a cycle with the `app → ui` edges and neither belongs in the table above. They share one cause — something that is really data (two text transforms, one key-binding table) was written next to the coordinator that first needed it, and a dialog then needed the same value. The fix in both cases is to move the data down and delete the waiver, not to widen the table.

The two edges are listed in `WAIVERS` at the top of `test/layering.test.js`, with the reason each is tolerated there, so they stay visible and a third cannot arrive quietly.

## UI composition

`src/ui/editor/renderer.js` is a small facade. Feature modules own forms, sections, blocks, dialogs, output, notifications, and verification snippets independently.
