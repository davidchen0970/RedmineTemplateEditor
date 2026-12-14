# Redmine Textile Outputer (Redmine Template Editor)

[繁體中文](README.md) | [English](README.en.md) | [Architecture](docs/ARCHITECTURE.md) | [E2E Conventions](e2e/README.md)

[![CI](https://img.shields.io/github/actions/workflow/status/davidchen0970/RedmineTemplateEditor/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/davidchen0970/RedmineTemplateEditor/actions)
[![Architecture](https://img.shields.io/badge/Architecture-Zero--Build-brightgreen?style=flat-square)](docs/ARCHITECTURE.md)
[![Node Version](https://img.shields.io/badge/Node-%3E%3D22%20LTS-blue?style=flat-square)](package.json)
[![E2E](https://img.shields.io/badge/E2E-Playwright-orange?style=flat-square)](e2e/README.md)

**Live Demo:** <https://davidchen0970.github.io/RedmineTemplateEditor/>

Redmine Textile Outputer is a zero-build client-side tool tailored for generating structured Redmine notes. Featuring form-based editing, presets, section and block management, instant preview, import/export, and local storage, it streamlines drafting porting notes, debug logs, hardware check records, and verification reports without hand-coding Textile syntax.

## Table of Contents

- [Quick Start](#quick-start)
- [Key Features](#key-features)
- [Template System](#template-system)
- [Section and Block Composition](#section-and-block-composition)
- [Quick Snippets](#quick-snippets)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Data Storage and Persistence](#data-storage-and-persistence)
- [Development and Testing](#development-and-testing)
- [Source Architecture](#source-architecture)
- [Important Notes](#important-notes)

## Quick Start

### 1. Live Deployment

Access the hosted web app: <https://davidchen0970.github.io/RedmineTemplateEditor/>  
Automatically deployed via GitHub Actions upon every merge to `main`. No installation required.

### 2. Local Setup (Zero-Build)

The project requires no bundler (e.g., Webpack, Vite) or build step. ES modules located in `src/` are loaded natively by the browser. Serve the repository root over any static HTTP server:

```bash
# Option A: Built-in zero-dependency static server
node e2e/serve.mjs          # Served at: http://127.0.0.1:4173/

# Option B: Python 3 standard library server
python3 -m http.server 8000 # Served at: http://localhost:8000/
```

> **Environment Requirements**
>
> - **Do not open `index.html` via `file://`**: Browser CORS policies block ES modules loaded over the file URI scheme, resulting in a blank page. An HTTP server is required.
> - **Node.js Engine**: Plain usage has no Node requirement. For running the test suite, Node 22 LTS or newer is required to satisfy `jsdom@30` runtime requirements.
> - **Mermaid Dependency**: Mermaid diagrams are resolved dynamically via the jsDelivr CDN. In offline environments, flowchart rendering is disabled while all other formatting remains fully functional.

## Key Features

- **Automated Textile Generation**: Generates standard Redmine headings (`h2.`, `h3.`), execution statuses, test environments, code frames, collapsible blocks (`{{collapse}}`), and tables.
- **Multiple View Modes**: Toggle seamlessly between raw Textile, real-time preview (with images, code blocks, and Mermaid diagrams), and current state JSON.
- **Automated Patch/Diff Parsing**: Upload or paste `.patch` / `.diff` files; `diff --git` chunks are automatically parsed into individual Implementation Units.
- **Rich-Text Context Menu**: Right-click (press and hold on a touch screen) within text areas to apply text color highlights, background colors, or wrap selections in `@inline_code@` Textile markup.
- **Bilingual Interface**: Ships with full English and Traditional Chinese UI support. Language preferences persist in local storage and synchronize default document titles and headings.
- **Per-field Help**: Every multi-line box in the interactive form carries a `?` that explains what belongs there and what to watch out for, and shows "this is what it outputs" computed by the outputer itself. The popover expands into a dialog for a longer read - with the note rendered as well as its Textile, labelled as the editor's own rendering since the Redmine server has the last word - and the content box's `?` also opens the article for that block's body. The expanded article also tells you that opening the menu over selected text (right-click, or press and hold) inserts colour, background and inline-code Textile markup - and leaves that out for any box whose output becomes a code or log frame, where the markup stays exactly as typed.
- **Tutorials Can Be Switched Off**: If the `?` are in the way, the "Tutorials" row in Settings hides them - press "Hide tutorials" and both kinds go, the fields' `?` and the body picker's, while the fields themselves stay put. The choice is remembered, so the next visit is still quiet; "Show tutorials" brings them back.

## Template System

Create new documents using built-in presets designed for common engineering workflows:

| Template | Default Status | Pre-populated Sections | Primary Use Case |
|---|---|---|---|
| **Porting** | `PASS` | Modified content / Implementation flow / Verification results | Driver integration, kernel/U-Boot bring-up |
| **Debug** | `FAILED` | Observed issue / Root cause analysis / Fixed content | Bug tracking, RCA, issue resolution |
| **Hardware Check** | `PASS` | Check items / Check results / Schematic / diagram | Circuit validation, rework records, signal measurements |
| **Blank** | `N/A` | None (fully custom) | Ad-hoc technical notes, custom documentation |

> **Notes**:
> 1. To prevent redundant output, sections populated by templates start disabled by default. Enable them to include their contents in the output.
> 2. Switching the UI language updates section titles and placeholders for newly created documents according to the selected locale.

## Section and Block Composition

Sections contain one or more blocks organized under a standardized structure:

```mermaid
flowchart LR
    classDef opt fill:#f1f5f9,stroke:#94a3b8,stroke-width:1px,stroke-dasharray: 4 4,color:#475569;
    classDef core fill:#e0f2fe,stroke:#0284c7,stroke-width:2px,color:#0369a1,font-weight:bold;

    A["Description Before (Optional)<br/>Textile markup / Inline styles"]:::opt
    B["Core Body (Required)<br/>Code / Shell / Log / Diff / Text / Flowchart / Image<br/><i>Supports multiple segments with distinct languages</i>"]:::core
    C["Annotation (Optional)<br/>Emitted as a {{collapse}} container"]:::opt
    D["Description After (Optional)<br/>Textile markup / Inline styles"]:::opt

    A --> B
    B --> C
    C --> D
```

### Supported Body Types

- **Code Block**: Pre-configured for `c`, `cpp`, `python`, `json`, `yaml`, etc. Any custom identifier (e.g., `dts`, `cfg`) can be typed directly into the field.
- **Shell / Log**: Formats command-line sequences and execution logs.
- **Diff**: Visualizes code adjustments manually or parsed directly from patch files.
- **Text Only**: Freeform Textile text without code frame wrapping.
- **Mermaid Flowchart**: Renders directly in preview. Output is enclosed in `<pre><code class="mermaid">` with automated frontmatter to maintain compatibility with vanilla Redmine instances.
- **Image**: Emits `!filename.png!` markup. Supports dragging and dropping image files directly onto the block to auto-populate the filename.

## Quick Snippets

One-click snippets insert commonly used Linux/BMC verification commands into the "Verification results" section (automatically creating and enabling the section if not present):

- `journalctl`: System service log inspection commands
- `systemctl`: Unit status and service query commands
- `i2cget` / `i2cset`: I2C register access and manipulation commands

## Keyboard Shortcuts

Global shortcuts use `Ctrl` (or `Cmd` on macOS) + `Shift`:

| Shortcut | Description |
|---|---|
| `Ctrl/Cmd + Shift + C` | Copy complete Redmine Textile output to clipboard |
| `Ctrl/Cmd + Shift + J` | Copy entire document state as JSON |
| `Ctrl/Cmd + Shift + S` | Export Mermaid diagram as PNG and copy Textile |

## Data Storage and Persistence

- **Automatic Local Persistence**: Input state writes to browser `localStorage` in real-time, preventing data loss on accidental reloads.
- **Named Document Management**: Maintain and switch between separate drafts across different Redmine issues within the same workspace.
- **JSON Import / Export**: Export and restore comprehensive state files for backups, cross-machine transfers, or sharing presets.

## Development and Testing

### 1. Unit Tests

Powered by Node.js built-in test runner (`node --test`), using `jsdom` for DOM-dependent suites:

```bash
npm ci
npm test
```

Suite coverage:

| Directory | Scope |
|---|---|
| `test/core/` | State normalization, presets, storage indices, string utilities |
| `test/textile/` | Generator output parity, golden blocks, preview parser |
| `test/ui/` | Block cards, body combobox, dialogs, Mermaid export, context menus |
| `test/app/` | State coordination, patch parsing, keyboard shortcuts |
| `test/content/` | Body help documents and verified output samples |
| `test/i18n/` | Locale switching, dictionary key parity validation (en / zh-TW) |

### 2. End-to-End (E2E) Tests

Multi-browser testing powered by Playwright across Chromium, Firefox, and WebKit:

```bash
npx playwright install --with-deps   # Required on initial setup
npm run test:ui                      # Run E2E test suite
```

Refer to [`e2e/README.md`](e2e/README.md) for testing conventions and coverage details.

### 3. CI Pipeline

The GitHub Actions workflow (`.github/workflows/ci.yml`) executes four stages:

1. **`test`**: Runs `node --test` against Node 22 and 24.
2. **`syntax`**: Executes `node --check` across all modules in `src/` and `test/`.
3. **`e2e`**: Runs Playwright end-to-end tests across Chromium, Firefox, and WebKit.
4. **`pages`**: Automatically deploys the web app to GitHub Pages upon passing all checks on the `main` branch.

## Source Architecture

The codebase keeps dependencies pointing one way, and `test/layering.test.js` enforces it in CI: one extra upward import fails the suite. Module responsibilities, the two known deviations and their clean fixes are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md):

```text
src/
├── core/       # Pure state and model (no DOM, no locale, imports nothing outside core)
├── locales/    # zh / en dictionaries — flat keys, no behaviour
├── i18n.js     # Active locale and t(); depends on locales/ only
├── textile/    # Textile generator and preview parser (may depend on core, i18n.js)
├── content/    # Help articles and sample blocks, as data (may depend on core, i18n.js)
├── ui/         # DOM rendering, components, event listeners (may depend on core, textile, content, i18n.js)
├── app/        # Workflows that span areas: import, export, shortcuts (may depend on all of the above)
└── main.js     # Composition root: builds state, wires the modules; nothing imports it
```

## Important Notes

1. **Rendering Variations**: The built-in preview provides layout validation. Actual typography and block rendering remain subject to your Redmine installation's custom CSS and active plugins.
2. **Image Attachments**: The tool outputs Textile image references (`!image.png!`). Actual image files must be uploaded manually to the respective Redmine issue.
3. **Storage Limitations**: Browser `localStorage` may be cleared when clearing browsing data or using private/incognito browsing mode. Export JSON files regularly for critical records.