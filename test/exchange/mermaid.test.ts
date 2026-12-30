import { describe, expect, test } from "bun:test";
import { renderMermaid } from "../../src/exchange/diagrams/mermaid.ts";

describe("renderMermaid", () => {
  test("renders a flowchart with labelled edges and shapes", () => {
    const svg = renderMermaid("flowchart TD\n  A[Start] --> B{Ready?}\n  B -->|yes| C[Go]\n  B -- no --> D[Stop]");
    expect(svg).toStartWith("<svg");
    expect(svg).toContain('class="mermaid-svg"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain("<title>Mermaid flowchart</title>");
    expect(svg).toContain(">Start</tspan>");
    expect(svg).toContain(">Ready?</tspan>");
    expect(svg).toContain(">yes</tspan>");
    expect(svg).toContain(">no</tspan>");
    expect(svg).toContain("<polygon");
    expect(svg).toContain("mm-arrow-head");
  });

  test("lays out left-to-right graphs horizontally", () => {
    const svg = renderMermaid("graph LR\n  A --> B --> C")!;
    const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/)!.map(Number);
    expect(width).toBeGreaterThan(height);
  });

  test("escapes labels instead of injecting markup", () => {
    const svg = renderMermaid('flowchart TD\n  A["<script>alert(1)</script>"] --> B')!;
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
  });

  test("renders a sequence diagram with notes and blocks", () => {
    const svg = renderMermaid(
      "sequenceDiagram\n  participant A as Alice\n  actor B as Bob\n  A->>B: Hello\n  B-->>A: Hi\n  Note over A,B: A note\n  loop Daily\n    A->>B: ping\n  end",
    )!;
    expect(svg).toContain(">Alice</tspan>");
    expect(svg).toContain(">Bob</tspan>");
    expect(svg).toContain(">Hello</tspan>");
    expect(svg).toContain(">A note</tspan>");
    expect(svg).toContain(">loop Daily</text>");
    expect(svg).toContain("mm-lifeline");
    expect(svg).toContain('class="mm-message mm-dashed"');
  });

  test("draws self messages as a loop", () => {
    const svg = renderMermaid("sequenceDiagram\n  A->>A: retry")!;
    expect(svg).toContain("h 26 v 14 h -26");
  });

  test("renders a pie chart with a legend", () => {
    const svg = renderMermaid('pie title Pets\n  "Dogs": 30\n  "Cats": 20\n  "Fish": 10')!;
    expect(svg).toContain(">Pets</tspan>");
    expect(svg).toContain(">Dogs</text>");
    expect(svg).toContain("50%");
    expect(svg).toContain("mm-pie-slice");
  });

  test("returns null for unsupported or empty diagrams", () => {
    expect(renderMermaid("classDiagram\n  A --> B")).toBeNull();
    expect(renderMermaid("gantt\n  section A")).toBeNull();
    expect(renderMermaid("")).toBeNull();
    expect(renderMermaid("flowchart TD")).toBeNull();
    expect(renderMermaid("pie\n")).toBeNull();
  });

  test("survives awkward input", () => {
    expect(() => renderMermaid("flowchart TD\n  A --> B\n  A[Label] --> A\n  subgraph X\n  end")).not.toThrow();
    expect(() => renderMermaid("sequenceDiagram\n  A->>B: no space\n  -->> : broken")).not.toThrow();
  });
});
