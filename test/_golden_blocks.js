// Shared data for the golden output pin and the block-parts migration test — a helper module
// (the `_` prefix is the repo's convention, see _fixtures.js) so importing it never runs tests.
//
// GOLDEN_CASES is a stored document's worth of blocks, GOLDEN the Textile that must come out
// of it. The cases keep the type strings that are actually in people's localStorage and JSON
// backups (text, plainText, collapse), and the expected bytes are read from the generator
// running on the section after normalizeState — the real path a saved note takes.
//
// The bytes were captured against the generator BEFORE the composite-parts work and checked
// one by one afterwards: 13 of 17 are identical, 3 differ only because their input grew the
// preceding block a level-2 block requires, and 1 lost a duplicated collapse heading. A test
// that regenerates its own expectations cannot catch a regression, so refresh these by hand
// and say why in the commit message.
import { block, createImplementationBlock, createSection, makeState, normalizeState } from "../src/core/state.js";

export function section(blocks, { unordered = false } = {}) {
	const item = createSection("段落", true, blocks, "desc");
	item.unordered = unordered;
	return item;
}

function impl(title, contents, extra = {}) {
	const unit = createImplementationBlock(title, "(docker)$ pwd", "c", "", "desc here");
	unit.contents = contents.map(([lang, content]) => ({ lang, content }));
	return Object.assign(unit, extra);
}

function withContents(b, contents) {
	b.contents = contents;
	return b;
}

function atLevel(b, level) {
	b.level = level;
	return b;
}

// A level-2 block can only exist below a level-1 one (normalizeState clamps it to the
// previous block's level + 1), so those two cases need the block before them.
function titledAnchor() {
	return block("text", "prev", "p");
}

// The section as the app sees it: normalizeState rewrites the three old part-shaped "types"
// into the parts they were, and that is what gets rendered.
export function migrated(item) {
	const state = makeState();
	state.sections = [JSON.parse(JSON.stringify(item))];
	normalizeState(state);
	return state.sections[0];
}

// name -> the section to render. Keys are shared with GOLDEN below.
export const GOLDEN_CASES = {
	"implementation / titled": section([impl("api.c", [["c", "int x;"], ["cpp", "int y;"]])]),
	"implementation / annotation hidden": section([impl("api.c", [["c", "int x;"]], { showWorkPath: false })]),
	// The shape a patch import produces: the unit's body language is diff and the annotation is the
	// directory the file came from, so its heading is the path word -- here the outputer's neutral one,
	// because the golden renders without an interface to supply a language.
	"implementation / patch import unit": section([impl("sensor.c", [["diff", "+int s;"]], { workPath: "src/core" })]),
	"implementation / falls back to a title": section([impl("", [["c", "int x;"]])]),
	// The shape a block made by today's dialog has: an annotation field nobody filled in. Its bytes
	// are written here by hand, not captured from the generator — the box this used to print around
	// a path nobody typed is the one intended change (see the commit that dropped the switch).
	"implementation / an empty annotation prints no box": section([
		createImplementationBlock("api.c", "", "c", "int x;"),
	]),
	// Same rule one level down, and the one the generator used to break for code only: a block with
	// no code prints no frame. The invented segment also carried DEFAULT_CODE_LANG, so the box it
	// produced was labelled "shell" no matter what language the block was set to.
	"implementation / no code at all prints no frame": section([
		createImplementationBlock("api.c", "", "c", ""),
	]),
	"command / titled": section([block("command", "run", "ls -l")]),
	"command / several contents": section([withContents(block("command", "run", ""), ["ls", "pwd"])]),
	"diff / titled": section([block("diff", "D", "+added line")]),
	"log / titled": section([block("log", "L", "line1")]),
	"mermaid / titled": section([block("mermaid", "flow", "graph TD;\n  A-->B;")]),
	"image / ignores its title": section([block("image", "ignored", "a.png\nb.png")]),
	"text / titled": section([block("text", "T", "c1\nc2")]),
	"text / untitled level 2": section([titledAnchor(), atLevel(block("text", "", "c1"), 2)]),
	"text / unordered": section([block("text", "T", "* a\n* b")], { unordered: true }),
	"plainText / drops its title at level 1": section([block("plainText", "T", "c1")]),
	"plainText / level 2 marks the first line": section([titledAnchor(), atLevel(block("plainText", "", "c1\nc2"), 2)]),
	"plainText / unordered level 2": section([titledAnchor(), atLevel(block("plainText", "", "c1"), 2)], { unordered: true }),
	"collapse / titled": section([block("collapse", "detail", "hidden")]),
	"collapse / untitled": section([block("collapse", "", "hidden")]),
};

export const GOLDEN = {
	"implementation / titled": String.raw`h3. 段落

desc

# api.c
 {{collapse(file path)
<pre><code class="shell">
(docker)$ pwd
</code></pre>
}}
desc here
 <pre><code class="c">
int x;
</code></pre>
 <pre><code class="cpp">
int y;
</code></pre>`,
	"implementation / annotation hidden": String.raw`h3. 段落

desc

# api.c
desc here
 <pre><code class="c">
int x;
</code></pre>`,
	"implementation / patch import unit": String.raw`h3. 段落

desc

# sensor.c
 {{collapse(file path)
<pre><code class="shell">
src/core
</code></pre>
}}
desc here
 <pre><code class="diff">
+int s;
</code></pre>`,

	"implementation / falls back to a title": String.raw`h3. 段落

desc

# api.c
 {{collapse(file path)
<pre><code class="shell">
(docker)$ pwd
</code></pre>
}}
desc here
 <pre><code class="c">
int x;
</code></pre>`,
	"implementation / an empty annotation prints no box": String.raw`h3. 段落

desc

# api.c
 <pre><code class="c">
int x;
</code></pre>`,
	"implementation / no code at all prints no frame": String.raw`h3. 段落

desc

# api.c`,
	"command / titled": String.raw`h3. 段落

desc

# run
 <pre><code class="shell">
ls -l</code></pre>`,
	"command / several contents": String.raw`h3. 段落

desc

# run
 <pre><code class="shell">
ls</code></pre>
 <pre><code class="shell">
pwd</code></pre>`,
	"diff / titled": String.raw`h3. 段落

desc

# D
 <pre><code class="diff">
+added line</code></pre>`,
	"log / titled": String.raw`h3. 段落

desc

# L
 <pre><code class="log">
line1</code></pre>`,
	"mermaid / titled": String.raw`h3. 段落

desc

# flow
 <pre><code class="mermaid">
---
config:
  layout: dagre
  look: classic
  theme: default
---
graph TD;
  A-->B;
</code></pre>`,
	"image / ignores its title": String.raw`h3. 段落

desc

!a.png!
!b.png!`,
	"text / titled": String.raw`h3. 段落

desc

# T
c1
c2`,
	"text / untitled level 2": String.raw`h3. 段落

desc

# prev
p
## c1`,
	"text / unordered": String.raw`h3. 段落

desc

* T
* a
* b`,
	"plainText / drops its title at level 1": String.raw`h3. 段落

desc

c1`,
	"plainText / level 2 marks the first line": String.raw`h3. 段落

desc

# prev
p
## c1
c2`,
	"plainText / unordered level 2": String.raw`h3. 段落

desc

* prev
p
** c1`,
	"collapse / titled": String.raw`h3. 段落

desc

 {{collapse(detail)
hidden
}}`,
	"collapse / untitled": String.raw`h3. 段落

desc

 {{collapse(detail)
hidden
}}`,
};
