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

Everything here touches a node. Each entry says what a module is for and what it refuses to do. *Why* a browser forced that shape is collected once, under **Browser behaviour** at the end of this area: it is the material several of these modules exist because of, and keeping it apart is what lets the list be read in one pass.

**Editor** — `src/ui/editor/`

- `renderer.js`: the facade `main.js` holds. See **UI composition** below.
- `body-choice.js`: the one mapping between the body/language the user types (`c`, `shell`, `dts`, 「只有文字」…) and the stored `type` + first-segment language. Pure data, so the round trip every stored block must survive is unit-tested without a DOM.
- `body-combo.js`: the body field's suggestion list — bodies and languages, with a one-line note on the entries whose name does not say what they emit. Deliberately not a `<datalist>`; see **Browser behaviour**.
- `field-help.js`: the `?` in the label row of every multi-line box, and the one popover it opens. The articles are in `src/content/`, and its "what it outputs" box runs `sample.source` through the real outputer, so the copy cannot drift from the generator. One renderer, `renderHelpBody()`, behind both this popover and `dialogs/field-help-dialog.js`, told apart by the `view` each is given. See **Browser behaviour** for the delegated listener and the `<label>` rule.
- The rest of the directory renders the form itself: the document fields and environment rows, the section and block cards, and the collapse and level state those cards read.

**Dialogs** — `src/ui/dialogs/`

- The block picker, the new-document dialog and the image-replace picker.
- `block-help-dialog.js`: renders one article from `src/content/` and generates its example through `blocksTextile()`, so "what it outputs" is the outputer's real answer rather than a hand-copied snippet.
- `field-help-dialog.js`: the expanded view of a field's article — what `field-help.js` puts in its popover, plus the two things the quick look leaves out: the rendered note (Mermaid painted by `mermaid-render.js`, and labelled as the editor's own rendering rather than the server's) and the note about the selection menu. One source for both sizes, so the larger read can add depth but cannot contradict the smaller one.
- `animated-close.js`: how a dialog leaves. Every dialog leaves through `closeDialog()`, including the two closes no call site owns — Escape, and a `method="dialog"` form submit — and `test/ui/dialogs-leave-with-animation.test.js` holds them all to it. *Why that is needed:* **Browser behaviour**.
- `focus-back.js`: where the caret is when a dialog stops covering the page, for the dialogs reached from a header menu. *Why the browser's own restore is not enough:* **Browser behaviour**.

**Placement** — `src/ui/dom/`

- `anchored-popup.js`: the shared placement for popups mounted outside their owner — re-anchor on scroll, flip above when a viewport edge is close, clamp horizontally, and mount inside the `<dialog>` that hosts the anchor. Two things it refuses: it does not **pin** a popup to the window, and it does not let one **overspill** the room beside its anchor. *Why each refusal, and the ordering contract a caller must keep:* **Browser behaviour**.
- `menu-placement.js`: where a menu that follows the pointer goes. `anchored-popup.js` has an element to anchor to and can clamp against it; the three selection menus are summoned at a coordinate, so they get the one rule that fits a coordinate: never let the box hang off an edge. A phone-width e2e opens one at the far right of a field to hold them to it.
- `card.js`: looks a section or block card up by id.

**Formatting** — `src/ui/formatting/`

- `text-color-menu.js`, `text-background-menu.js`, `text-code-menu.js`: one menu node each, opened from `contextmenu` on any textarea or text input that has a selection. Only the colour menu dismisses on an outside press, and it listens for `pointerdown` rather than `click`; see **Browser behaviour** for both facts.
- `code-markers.js` / `inline-styles.js`: compute the marked-up text for a selection. Pure, no DOM.
- `textarea-edit.js`: the one way a menu writes into a field the reader is typing in, and the only place in `src/` that calls `execCommand`. It refuses a `readOnly` box, and it refuses a second `input` event when the engine already sent one. *Why it does not use the `value` setter:* **Browser behaviour**.
- `test/content/form-field-help.test.js` checks the markup the `src/content/` articles quote against what `inline-styles.js` and `code-markers.js` actually build, and `test/ui/multiline-fields-have-help.test.js` fails if a menu stops targeting `textarea` or stops reading the selection.

**Output** — `src/ui/output/`: the output pane and its three views, the Mermaid SVG-to-PNG export, and the label wrapping that export needs.

**Shell** — `src/ui/shell/`: the header and its mobile groups, notifications and the patch progress bar, and the workspace resize.

**Motion** — `src/ui/motion/`: the card slide, card stage and `<details>` animations. `timing.js` is the one place a duration is written in JS, and it mirrors the `--mo*` custom properties in `assets/styles/motion.css` rather than reading them; see **Browser behaviour**.

**IO** — `src/ui/io/`: file download (`download.js`) and file/image read (`read.js`).

**Storage** — `src/ui/storage/document-storage.js`: the document picker over `localStorage`.

**Theme** — `src/ui/theme/`

- `theme.js`: the light / dark switch.
- `help-visibility.js`: the Settings row that puts every `?` away. It writes one attribute, `body[data-help="off"]`, and one rule in `forms-components.css` hides both kinds of `?` with it — the field's (`.field-help-btn`) and the body picker's (`.body-help-btn`). *Why an attribute rather than a render decision:* **Browser behaviour**.

#### Browser behaviour

What follows is engine behaviour, not feature design, and it is the part a well-meaning cleanup undoes by accident. Each note names the module that exists because of it.

- **A `<dialog>` is given an entrance by the stylesheet and no exit** (`dialogs/animated-close.js`). `close()` hides the box in the frame the click is answered, so this holds it open for the `dialog[open].closing` keyframes and closes when they are over. One consequence for anyone measuring the animations rather than triggering them: the entrance is a stylesheet animation on `dialog[open]`, so it is only created at the next style update, and a close answered in the frame the dialog opened in replaces `mo-pop` with `mo-pop-out` before `mo-pop` ever existed — a dialog dismissed that fast really does leave without arriving.
- **The `value` setter resets a field's undo list** (`formatting/textarea-edit.js`). A reader who coloured a word and pressed Ctrl+Z got no step back at all, and one Ctrl+Y replayed everything they had typed into that box (measured in `chromium` and `firefox`, and the second one is data loss). `document.execCommand("insertText")` is the only write that reaches the native undo list; it is deprecated and has no replacement, so `writeThroughEngine` verifies the value actually changed and falls back to the setter plus one synthetic event. That fallback is also the whole reason `test/ui/text-*-menu.test.js` still passes untouched: jsdom has no `execCommand`, so the menu tests exercise the fallback while `e2e/editor/undo.spec.js` holds the real engines to the undo behaviour. Going through the editing pipeline costs nothing extra — the engine fires the `input` event `form-renderer.js` listens for, which is why the nine call sites that used to synthesize one are gone, and why a second event is refused: `changed()` hearing twice rebuilds the field under the reader's next keystroke.
- **A closed `<dialog>` hands focus back to whatever it thinks was focused before** (`dialogs/focus-back.js`). For a dialog reached from a header menu that is the row the reader just pressed, which the menu folded away on the way in (`mobile-header.js` closes a group as soon as one of its rows is clicked, and a closed panel is `visibility: hidden`). Handing focus to something that cannot take it leaves the page with no sequential-focus anchor, which is the same as the Tab key going nowhere — Safari/WebKit does this outright, elsewhere the browser happens to fall back to the top of the document. So the opening call site names its own row while the menu is still on the page: `settings-dialog.js` reads it off the click, because by the time its `document`-level listener runs the menu has already closed, and `new-doc-dialog.js` reads `document.activeElement`, because its handler is the row's own and runs before the menu's. The menu toggle is looked up at the same moment, and on close focus goes to the first of the two that actually accepts it. `e2e/editor/help-visibility.spec.js` starts its Tab traversal from a named box for the same reason: a traversal with no anchor of its own cannot tell a hidden `?` from a dead browser.
- **A popup mounted on the page can be scrolled away from its anchor; one inside a modal dialog cannot** (`dom/anchored-popup.js`). On the page the popup is placed against its anchor and rides off the top with it, because clamping it to the window edge would leave it sitting detached from the field it explains; inside a `<dialog>`, which cannot be scrolled back to, the dialog's edges do clamp it — and a modal dialog paints over anything outside it, which is why the popup is mounted inside it in the first place. While the anchor is on screen the chosen side is measured and the box is capped to that room (never under 120px), so it stays against its field instead of hanging off the viewport and the copy scrolls inside it. The room it measures is bounded below by the app's sticky header (the `chrome` option): the header is where the document list hangs off and it paints above these popups, so a popup that treated the top of the screen as its floor would sit on top of chrome that outranks it. A scroll that started inside the popup is not a scroll of the page either — the anchor has not moved, and re-anchoring there would slide the box out from under the reader's own scroll or click. Both refusals make a caller's ordering matter: `show()` places the node from its current height, so anything that fills the node after opening has to call `place()` once the content is in, or the popup is measured against whatever the *previous* field left behind. It owns the way out too: `hide()` holds the node up for one `mo-pop-out` and closes on `animationend`, because a `[hidden]` toggle on a node that animated in reads as a glitch rather than a dismissal. Re-opening during the exit cancels it, and a node that cannot animate — reduced motion, or an engine without `getAnimations` — closes on the spot rather than waiting for a settle timer that would only look like lag.
- **The release of a long press ends with a synthetic click on the field itself** (`formatting/text-color-menu.js`). Holding a finger on a selection fires `contextmenu`, so there is no separate touch-and-hold handler — and a menu that dismissed on `click` would close the menu that gesture had just summoned. That is why the colour menu listens for `pointerdown`. The background and code menus have no outside-press dismiss at all: they leave on a swatch, Escape, scroll or resize, so they cannot hit the problem, and they also do not go away when the reader clicks elsewhere. The divergence is a decision, not an oversight.
- **The Web Animations API cannot resolve a custom property off a stylesheet** (`motion/timing.js`). An `animationend` or `transitionend` wait has to match the CSS by number, so each constant mirrors a `--mo*` property in `assets/styles/motion.css` and a value lives in two files with nothing checking it: change `--mo` here and there, together. The `*_SETTLE_MS` values are not a fourth property — they are how long a JS caller holds a node before assuming its leave animation is over, and they sit above the CSS duration on purpose so a slow frame cannot cut the exit short.
- **A button inside a `<label>` becomes that label's control** (`editor/field-help.js`). Clicking the field's name would open the help and the box would lose its accessible name, so the `?` sits in the label row, never in the `<label>`. Its clicks are caught by one delegated `capture` listener rather than per field: the form is rebuilt constantly, and capture is what keeps a `?` inside a `<summary>` from folding the part it explains. `syncFieldHelp()` runs on the render path — a re-render that kept the `?` keeps the popover glued to it, one that threw it away closes it instead of leaving it floating.
- **A `<datalist>` is positioned and filtered by the browser** (`editor/body-combo.js`). It cannot be given the one-line notes the ambiguous entries need, and it filters by the value already in the field, so the suggestion list is built here instead.
- **Not rendering the `?` would cost more than hiding it** (`theme/help-visibility.js`). Flipping the setting through the render path would need a full re-render, losing the caret and the scroll the reader was using; would leave the three `?` written into `index.html` to be pulled out by a second mechanism; and would make `test/ui/multiline-fields-have-help.test.js`'s promise — every multi-line box has a `?` — true or false depending on a preference. One attribute and one CSS rule avoid all three, and `main.js` closes an open popover on the way out, so no renderer has to know the setting exists.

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
