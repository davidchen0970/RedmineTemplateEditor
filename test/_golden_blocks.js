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

function titledAnchor() {
	return block("text", "prev", "p");
}

export function migrated(item) {
	const state = makeState();
	state.sections = [JSON.parse(JSON.stringify(item))];
	normalizeState(state);
	return state.sections[0];
}

export const GOLDEN_CASES = {
	"implementation / titled": section([impl("api.c", [["c", "int x;"], ["cpp", "int y;"]])]),
	"implementation / annotation hidden": section([impl("api.c", [["c", "int x;"]], { showWorkPath: false })]),
	"implementation / patch import unit": section([impl("sensor.c", [["diff", "+int s;"]], { workPath: "src/core" })]),
	"implementation / falls back to a title": section([impl("", [["c", "int x;"]])]),
	"implementation / an empty annotation prints no box": section([
		createImplementationBlock("api.c", "", "c", "int x;"),
	]),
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
