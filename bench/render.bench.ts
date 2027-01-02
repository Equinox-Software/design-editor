// Render and core benchmark. Measures means across repeated samples rather
// than one noisy wall-clock reading; use `--json` for A/B comparisons between
// revisions. Numbers are ms per iteration - lower is better. happy-dom is used
// for DOM paths so results are deterministic across machines; compare relative
// changes, not absolute values.
//
// Run: bun run bench [-- --json] [-- --samples=7] [-- --filter=canvas]

import { Window } from "happy-dom";
import { doesWork, type Fixture, REBUILT } from "./work.ts";

const window = new Window();
Object.assign(globalThis, { window, document: window.document });

const { renderCanvas } = await import("../src/canvas/canvas.ts");
const { createDoc, createNode } = await import("../src/core/design/model.ts");
const { resolveColor } = await import("../src/core/design/tokens.ts");
const { computeLayout, updateLayout } = await import("../src/core/geometry/layout.ts");
const { Editor } = await import("../src/core/editing/state.ts");
const { designChecks } = await import("../src/core/checks/checks.ts");
const { estimateTextWidth, wrapText } = await import("../src/core/design/text-metrics.ts");
const { parseDesign } = await import("../src/core/format/parse.ts");
const { serializeDesign } = await import("../src/core/format/serialize.ts");
const { renderChecks } = await import("../src/features/checks/checks-panel.ts");
const { syncInspectorGeometry } = await import("../src/features/inspector/geometry.ts");
const { renderInspector } = await import("../src/features/inspector/inspector.ts");
const { renderLayers } = await import("../src/features/layers/layers.ts");
const { renderOverview } = await import("../src/features/overview/overview.ts");
const { renderScreens } = await import("../src/features/screens/screens.ts");

const args = process.argv.slice(2);
const jsonOutput = args.includes("--json");
const sampleCount = Math.max(1, Number(args.find((arg) => arg.startsWith("--samples="))?.split("=")[1] ?? 7));
const filter = args.find((arg) => arg.startsWith("--filter="))?.split("=")[1] ?? "";

interface Stats {
  label: string;
  mean: number;
  sd: number;
  median: number;
  min: number;
  max: number;
}

interface Scenario {
  label: string;
  iterations: number;
  setup: () => Fixture;
  /** Measures how fast it notices that nothing changed. Any other scenario has to do something in every run. */
  isCached: boolean;
}

const make = (): HTMLElement => document.createElement("div");
const view = { zoom: 1, panX: 0, panY: 0 };
/** Two colors of a text that the checks report on white. */
const UNREADABLE = ["#cccccc", "#bbbbbb"];

function makeDoc(frames: number, options: { stack?: boolean; text?: string; library?: boolean } = {}) {
  const doc = createDoc("bench");
  doc.tokens = { ink: "#112233", accent: "#ff0000" };
  if (options.library) {
    doc.library = { tokens: { paper: "#ffffff", muted: "#777777" }, masters: [], images: {}, errors: [], files: [] };
  }
  for (let f = 0; f < frames; f += 1) {
    const frame = createNode("frame", { name: `Frame ${f}`, x: (f % 20) * 260, y: Math.floor(f / 20) * 220, w: 240, h: 200 });
    if (options.stack) {
      frame.stack = { dir: "column", gap: 8, pad: 12 };
      frame.sizing = { x: "hug", y: "hug" };
    }
    for (let c = 0; c < 5; c += 1) {
      const common = { name: `Child ${c}`, x: 10, y: 10 + c * 32, w: 220, h: 24 };
      if (c % 2) {
        frame.children.push(
          createNode("text", {
            ...common,
            text: options.text ?? "Hello world",
            fill: "@accent",
            textColor: "@ink",
            sizing: options.stack ? { x: "fill", y: "hug" } : undefined,
          }),
        );
      } else {
        frame.children.push(createNode("rect", { ...common, fill: "@accent", textColor: "@ink" }));
      }
    }
    doc.root.push(frame);
  }
  return doc;
}

function inlineScenario(label: string, iterations: number, setup: () => Fixture): Scenario {
  return { label, iterations, setup, isCached: false };
}

function cachedScenario(label: string, iterations: number, setup: () => Fixture): Scenario {
  return { label, iterations, setup, isCached: true };
}

const scenarios: Scenario[] = [];

for (const frames of [20, 100, 300]) {
  const nodes = frames * 6;
  scenarios.push(
    inlineScenario(`${nodes} nodes: layout`, frames === 300 ? 60 : 180, () => {
      const doc = makeDoc(frames);
      return {
        run: () => {
          doc.root[0].x += 1;
          return computeLayout(doc);
        },
      };
    }),
  );
  scenarios.push(
    inlineScenario(`${nodes} nodes: layout (one root)`, frames === 300 ? 80 : 200, () => {
      const doc = makeDoc(frames);
      let layout = computeLayout(doc);
      const moving = doc.root[0];
      return {
        run: () => {
          moving.x += 1;
          layout = updateLayout(doc, layout, new Set([moving.id]));
          return layout;
        },
      };
    }),
  );
  scenarios.push(
    inlineScenario(`${nodes} nodes: canvas full`, frames === 300 ? 5 : frames === 100 ? 12 : 40, () => {
      const doc = makeDoc(frames);
      const refs = { viewport: make(), world: make(), overlay: make() };
      const options = { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: true };
      let revision = 0;
      return {
        shown: Object.values(refs),
        run: () => {
          doc.root[0].x += 1;
          renderCanvas(refs, doc, computeLayout(doc), view, { ...options, revision: ++revision, changedRoots: null });
        },
      };
    }),
  );
}

// Stacks and long wrapped text exercise hug sizing and text metrics.
for (const frames of [100, 300]) {
  const nodes = frames * 6;
  scenarios.push(
    inlineScenario(`${nodes} nodes: stack + text layout`, frames === 300 ? 30 : 60, () => {
      const doc = makeDoc(frames, { stack: true, text: "The quick brown fox jumps over the lazy dog near the riverbank." });
      return {
        run: () => {
          doc.root[0].x += 1;
          return computeLayout(doc);
        },
      };
    }),
  );
  scenarios.push(
    inlineScenario(`${nodes} nodes: drag update frame`, 60, () => {
      const doc = makeDoc(frames, { stack: true });
      const editor = new Editor(doc);
      editor.select([doc.root[0].children[0].id]);
      const refs = { viewport: make(), world: make(), overlay: make() };
      const inspector = make();
      let initialized = false;
      const run = (): void => {
        doc.root[0].x += 1;
        editor.docRevision += 1;
        editor.changedRoots = new Set([doc.root[0].id]);
        const layout = editor.layout();
        const options = {
          selection: editor.selectedIds(),
          hoverId: null,
          marquee: null,
          editingId: null,
          comments: [],
          showComments: true,
          revision: editor.docRevision,
          changedRoots: editor.changedRoots,
        };
        renderCanvas(refs, doc, layout, view, options);
        if (initialized) syncInspectorGeometry(editor, inspector);
        else {
          renderInspector(editor, inspector);
          initialized = true;
        }
        editor.changedRoots = null;
      };
      return { run, shown: Object.values(refs) };
    }),
  );
}

// Canvas pan/selection frames: overlay chrome with and without a selection.
{
  const doc = makeDoc(300);
  const editor = new Editor(doc);
  const refs = { viewport: make(), world: make(), overlay: make() };
  const layout = computeLayout(doc);
  const base = { hoverId: null, marquee: null, editingId: null, comments: [], showComments: true };
  renderCanvas(refs, doc, layout, { ...view }, { ...base, selection: [] });
  scenarios.push(
    inlineScenario("1800 nodes: pan frame (no chrome)", 600, () => {
      const v = { zoom: 1, panX: 0, panY: 0 };
      return {
        shown: Object.values(refs),
        run: () => {
          v.panX += 1;
          renderCanvas(refs, doc, layout, v, { ...base, selection: [], revision: editor.docRevision, changedRoots: null });
        },
      };
    }),
  );
  const selected = [doc.root[0].children[0].id];
  scenarios.push(
    inlineScenario("1800 nodes: pan frame (selection)", 300, () => {
      const v = { zoom: 1, panX: 0, panY: 0 };
      const options = { ...base, selection: selected, revision: editor.docRevision, changedRoots: null };
      renderCanvas(refs, doc, layout, v, options);
      return {
        shown: Object.values(refs),
        run: () => {
          v.panX += 1;
          renderCanvas(refs, doc, layout, v, options);
        },
      };
    }),
  );
  const other = doc.root[1].children[1].id;
  scenarios.push(
    inlineScenario("1800 nodes: selection change frame", 250, () => {
      let active = selected;
      return {
        shown: Object.values(refs),
        run: () => {
          active = active === selected ? [other] : selected;
          renderCanvas(refs, doc, layout, view, { ...base, selection: active, revision: editor.docRevision, changedRoots: null });
        },
      };
    }),
  );
}

// Pure core: color resolution, text metrics, checks, parse/serialize.
{
  const doc = makeDoc(200, { library: true });
  const values = ["#112233", "#ff0000", "@ink", "@accent", "@paper", "@alias", "@missing"];
  doc.tokens.alias = "@accent";
  scenarios.push(
    inlineScenario("resolveColor (library tokens)", 150, () => {
      let isRed = false;
      return {
        run: () => {
          isRed = !isRed;
          doc.tokens.accent = isRed ? "#ff0000" : "#00ff00";
          let color = "";
          for (let i = 0; i < 2000; i += 1) {
            const value = values[i % values.length];
            const resolved = resolveColor(doc, value);
            if (value === "@alias") color = resolved;
          }
          return color;
        },
      };
    }),
  );
}
{
  const text = "The quick brown fox jumps over the lazy dog near the riverbank while the sun sets slowly behind the hills. ".repeat(10).trim();
  scenarios.push(
    inlineScenario("wrapText long paragraph", 120, () => {
      let width = 280;
      return {
        run: () => {
          width = width === 280 ? 300 : 280;
          return [wrapText(text, width, 14, 400), estimateTextWidth(text, 14, 400, 0.2)];
        },
      };
    }),
  );
}
{
  const doc = makeDoc(200, { stack: true, text: "Hello world" });
  scenarios.push(
    inlineScenario("1200 nodes: designChecks", 30, () => {
      let run = 0;
      return {
        run: () => {
          doc.root[0].children[1].textColor = UNREADABLE[++run % 2];
          return designChecks(doc);
        },
      };
    }),
  );
  const text = serializeDesign(doc);
  scenarios.push(
    inlineScenario("1200 nodes: parse .slate", 40, () => {
      let run = 0;
      return { run: () => parseDesign(text.replace('"bench"', `"bench ${++run}"`)) };
    }),
  );
  scenarios.push(
    inlineScenario("1200 nodes: serialize .slate", 40, () => {
      let run = 0;
      return {
        run: () => {
          doc.name = `bench ${++run}`;
          return serializeDesign(doc);
        },
      };
    }),
  );
}

// Panels: layers, inspector, checks view, screens, overview.
{
  const editor = new Editor(makeDoc(100));
  editor.select([editor.doc.root[0].children[0].id]);
  scenarios.push(
    inlineScenario("600 nodes: layers (first)", 30, () => ({
      run: () => {
        const target = make();
        renderLayers(editor, target);
        return target;
      },
    })),
  );
  const layers = make();
  renderLayers(editor, layers);
  scenarios.push(cachedScenario("600 nodes: layers (cached)", 800, () => ({ shown: [layers], run: () => renderLayers(editor, layers) })));
  scenarios.push(
    inlineScenario("600 nodes: layers (changed)", 100, () => {
      const target = make();
      renderLayers(editor, target);
      return {
        shown: [target],
        run: () => {
          editor.docRevision += 1;
          editor.doc.root[0].name += "x";
          renderLayers(editor, target);
        },
      };
    }),
  );
  const inspector = make();
  renderInspector(editor, inspector);
  scenarios.push(cachedScenario("600 nodes: inspector (cached)", 500, () => ({ shown: [inspector], run: () => renderInspector(editor, inspector) })));
  scenarios.push(
    inlineScenario("600 nodes: inspector (new selection)", 60, () => {
      const target = make();
      let index = 0;
      const ids = editor.doc.root.flatMap((frame) => [frame.id, ...frame.children.map((child) => child.id)]);
      return {
        shown: [target],
        run: () => {
          editor.select([ids[++index % ids.length]]);
          renderInspector(editor, target);
        },
      };
    }),
  );
  const unreadable = new Editor(makeDoc(100));
  const findings = UNREADABLE.map((color) => {
    for (const { children } of unreadable.doc.root) for (const layer of children) if (layer.type === "text") layer.textColor = color;
    return designChecks(unreadable.doc);
  });
  const checksPanel = (findingsOf: (run: number) => (typeof findings)[number]): Fixture => {
    const target = make();
    let run = 0;
    return {
      shown: [target],
      run: () => {
        run += 1;
        unreadable.docRevision += 1;
        renderChecks(unreadable, target, () => findingsOf(run));
      },
    };
  };
  scenarios.push(inlineScenario("600 nodes: checks panel", 30, () => checksPanel((run) => findings[run % 2])));
  scenarios.push(cachedScenario("600 nodes: checks panel (cached)", 100, () => checksPanel(() => findings[0])));
  const screensDoc = createDoc("flow");
  for (let i = 0; i < 24; i += 1) {
    const frame = createNode("frame", { name: `Screen ${i}`, screen: { start: i === 0 }, w: 390, h: 844 });
    frame.children.push(createNode("rect", { name: "Next", w: 120, h: 44, link: { screen: `Screen ${(i + 1) % 24}` } }));
    frame.children.push(createNode("text", { name: "Label", text: `Screen ${i}`, fill: "none", textColor: "#111111" }));
    screensDoc.root.push(frame);
  }
  const screensPanel = (change: (run: number) => void): Fixture => {
    const flow = new Editor(screensDoc);
    const target = make();
    const ignore = (): void => {};
    let run = 0;
    return {
      shown: [target],
      run: () => {
        change(++run);
        flow.docRevision += 1;
        renderScreens(flow, target, { jump: ignore, copy: ignore, exportImages: ignore, download: ignore });
      },
    };
  };
  scenarios.push(
    inlineScenario("24 screens: screens panel", 12, () =>
      screensPanel((run) => {
        screensDoc.root[0].children[0].link = { screen: `Screen ${1 + (run % 2)}` };
      }),
    ),
  );
  scenarios.push(cachedScenario("24 screens: screens panel (cached)", 12, () => screensPanel(() => {})));
  const overviewPanel = (change: (run: number) => void): Fixture => {
    const target = make();
    let run = 0;
    return {
      shown: [target],
      run: () => {
        change(++run);
        editor.docRevision += 1;
        renderOverview(editor, target, () => {});
      },
    };
  };
  scenarios.push(
    inlineScenario("600 nodes: overview panel", 12, () =>
      overviewPanel((run) => {
        editor.doc.root[0].name = `Frame ${run}`;
      }),
    ),
  );
  scenarios.push(cachedScenario("600 nodes: overview panel (cached)", 12, () => overviewPanel(() => {})));
}

function stats(values: number[]): Omit<Stats, "label"> {
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1);
  return { mean, sd: Math.sqrt(variance), median: sorted[Math.floor(sorted.length / 2)], min: sorted[0], max: sorted.at(-1)! };
}

const wrong: string[] = [];

function measure(scenario: Scenario): Stats {
  const fixture = scenario.setup();
  const { run } = fixture;
  const warmup = Math.min(5, Math.max(1, Math.floor(scenario.iterations / 4)));
  for (let i = 0; i < warmup; i += 1) run();
  if (!scenario.isCached && !doesWork(fixture, window)) wrong.push(`${scenario.label}: does nothing`);
  if (scenario.isCached && doesWork(fixture, window, REBUILT)) wrong.push(`${scenario.label}: builds its elements again`);
  const samples: number[] = [];
  for (let sample = 0; sample < sampleCount; sample += 1) {
    const start = performance.now();
    for (let i = 0; i < scenario.iterations; i += 1) run();
    samples.push((performance.now() - start) / scenario.iterations);
  }
  return { label: scenario.label, ...stats(samples) };
}

const results: Stats[] = [];
for (const scenario of scenarios) {
  if (filter && !scenario.label.toLowerCase().includes(filter.toLowerCase())) continue;
  results.push(measure(scenario));
}

if (jsonOutput) {
  console.log(JSON.stringify({ samples: sampleCount, results }, null, 2));
} else {
  console.log(`samples: ${sampleCount} · mean ms/run ± sd (median)`);
  for (const result of results) {
    console.log(`${result.label.padEnd(42)} ${result.mean.toFixed(3)} ± ${result.sd.toFixed(3)} ms  (median ${result.median.toFixed(3)})`);
  }
}

if (wrong.length > 0) {
  console.error(`\nScenarios that do not measure what they should:\n${wrong.map((line) => `  ${line}`).join("\n")}`);
  process.exitCode = 1;
}
