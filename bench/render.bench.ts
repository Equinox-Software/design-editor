// Render benchmark: bun run bench:render (from the repo root).
//
// Measures the canvas reconciler and the panels on growing documents, plus the
// frame cost of a drag (canvas + inspector, panels deferred) and a full panel
// rebuild. Numbers are ms per run - lower is better; compare before/after a
// change instead of trusting absolute values (happy-dom is slower than Chrome).

import { Window } from "happy-dom";

const window = new Window();
(globalThis as unknown as { document: Document }).document = window.document as unknown as Document;

const { renderCanvas } = await import("../src/canvas/canvas.ts");
const { createDoc, createNode } = await import("../src/core/model.ts");
type DesignDoc = ReturnType<typeof createDoc>;
const { computeLayout, updateLayout } = await import("../src/core/layout.ts");
const { Editor } = await import("../src/core/state.ts");
const { renderInspector, syncInspectorGeometry } = await import("../src/features/inspector/inspector.ts");
const { renderLayers } = await import("../src/features/layers/layers.ts");

function makeDoc(frames: number): DesignDoc {
  const doc = createDoc("bench");
  doc.tokens = { ink: "#112233", accent: "#ff0000" };
  for (let f = 0; f < frames; f += 1) {
    const frame = createNode("frame", { name: `Frame ${f}`, x: (f % 20) * 260, y: Math.floor(f / 20) * 220, w: 240, h: 200 });
    for (let c = 0; c < 5; c += 1) {
      frame.children.push(
        createNode(c % 2 ? "text" : "rect", {
          name: `Child ${c}`,
          x: 10,
          y: 10 + c * 32,
          w: 220,
          h: 24,
          text: "Hello world",
          fill: "@accent",
          textColor: "@ink",
        }),
      );
    }
    doc.root.push(frame);
  }
  return doc;
}

const make = (): HTMLElement => document.createElement("div");
const refs = { viewport: make(), world: make(), overlay: make() };
const view = { zoom: 1, panX: 0, panY: 0 };
const options = { selection: [] as string[], hoverId: null, marquee: null, editingId: null, comments: [], showComments: true };

function measure(label: string, runs: number, run: () => void): void {
  for (let i = 0; i < 5; i += 1) run();
  const start = performance.now();
  for (let i = 0; i < runs; i += 1) run();
  const total = performance.now() - start;
  console.log(`${label.padEnd(38)} ${(total / runs).toFixed(3)} ms/run`);
}

for (const frames of [20, 100, 300]) {
  const doc = makeDoc(frames);
  const nodes = frames * 6;
  measure(`${nodes} nodes: layout`, 50, () => computeLayout(doc));
  let incremental = computeLayout(doc);
  const moving = doc.root[0];
  measure(`${nodes} nodes: layout (one root)`, 50, () => {
    moving.x += 1;
    incremental = updateLayout(doc, incremental, new Set([moving.id]));
  });
  measure(`${nodes} nodes: canvas`, 50, () => {
    doc.root[0].x += 1;
    renderCanvas(refs, doc, computeLayout(doc), view, options);
  });
  const canvasEditor = new Editor(doc);
  measure(`${nodes} nodes: pan frame`, 50, () => {
    view.panX += 1;
    renderCanvas(refs, doc, canvasEditor.layout(), view, { ...options, revision: canvasEditor.docRevision });
  });
}

// A whole editor tick: canvas + layers + inspector on a selected node.
const editor = new Editor(makeDoc(100));
editor.select([editor.doc.root[0].children[0].id]);
const layers = make();
const inspector = make();
measure("600 nodes: layers (first)", 5, () => renderLayers(editor, make()));
measure("600 nodes: layers (cached)", 50, () => renderLayers(editor, layers));
measure("600 nodes: layers (changed)", 20, () => {
  editor.docRevision += 1;
  editor.doc.root[0].name += "x";
  renderLayers(editor, layers);
});
measure("600 nodes: inspector (cached)", 50, () => renderInspector(editor, inspector));
measure("600 nodes: drag frame (canvas+inspector)", 50, () => {
  editor.doc.root[0].x += 1;
  editor.docRevision += 1;
  renderCanvas(refs, editor.doc, editor.layout(), editor.view, {
    ...options,
    selection: editor.selectedIds(),
    revision: editor.docRevision,
    changedRoots: new Set([editor.doc.root[0].id]),
  });
  syncInspectorGeometry(editor, inspector);
});
