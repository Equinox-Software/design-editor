// Reads Mermaid flowcharts.

export type FlowShape = "rect" | "round" | "stadium" | "diamond" | "circle" | "hex";

export interface FlowBox {
  id: string;
  label: string;
  shape: FlowShape;
}

interface FlowLine {
  label: string;
  dashed: boolean;
  thick: boolean;
  arrow: boolean;
  both: boolean;
}

export interface FlowEdge extends FlowLine {
  from: string;
  to: string;
}

export interface Flowchart {
  boxes: FlowBox[];
  edges: FlowEdge[];
  direction: string;
}

/** The brackets around a label by the shape they stand for; longer ones come before those they start with. */
const BRACKETS: ReadonlyArray<[open: string, close: string, shape: FlowShape]> = [
  ["((", "))", "circle"],
  ["{{", "}}", "hex"],
  ["([", "])", "stadium"],
  ["[[", "]]", "rect"],
  ["[(", ")]", "rect"],
  ["[/", "/]", "rect"],
  ["[\\", "\\]", "rect"],
  ["[", "]", "rect"],
  ["(", ")", "round"],
  ["{", "}", "diamond"],
  [">", "]", "rect"],
];

function parseBox(text: string): FlowBox | null {
  const match = text.trim().match(/^([A-Za-z0-9_.-]+)\s*([\s\S]*)$/);
  if (!match) return null;
  const id = match[1];
  const rest = match[2].trim().replace(/:::[\w-]+$/, "");
  for (const [open, close, shape] of BRACKETS) {
    if (!rest.startsWith(open) || !rest.endsWith(close) || rest.length < open.length + close.length) continue;
    let label = rest.slice(open.length, rest.length - close.length).trim();
    if (label.startsWith('"') && label.endsWith('"')) label = label.slice(1, -1);
    return { id, label: label || id, shape };
  }
  return { id, label: id, shape: "rect" };
}

/** Reads "A & B", where only an "&" outside of a label divides. */
function parseBoxes(text: string): FlowBox[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if ("[({".includes(char)) depth += 1;
    else if ("])}".includes(char)) depth = Math.max(0, depth - 1);
    else if (char === "&" && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.flatMap((part) => parseBox(part) ?? []);
}

/** Rewrites `A -- text --> B` into `A -->|text| B`. */
function normalizeEdgeLabels(line: string): string {
  return line
    .replace(/\s+--\s+([^|>]+?)\s+--(>|[ox]?)/g, (_match, label: string, end: string) => ` ${end === "" ? "---" : `--${end}`}|${label.trim()}|`)
    .replace(/\s+==\s+([^|>]+?)\s+==(>?)/g, (_match, label: string, end: string) => ` ${end ? "==>" : "==="}|${label.trim()}|`)
    .replace(/\s+-\.\s+([^|>]+?)\s+\.-(>?)/g, (_match, label: string, end: string) => ` ${end ? "-.->" : "-.-"}|${label.trim()}|`);
}

const FLOW_EDGE = /(<?(?:-{2,}>|-{2,}[ox]|-{2,}|={2,}>|={2,}|-\.->|-\.-))\s*(?:\|([^|]*)\|)?/g;

const parseLine = (operator: string, label = ""): FlowLine => ({
  label: label.trim().replace(/^"(.*)"$/, "$1"),
  dashed: operator.includes("."),
  thick: operator.includes("="),
  arrow: /[>ox]$/.test(operator),
  both: operator.startsWith("<"),
});

/** Reads a line such as `A & B --> C -.-> D`: the boxes in it, and the lines between two of them. */
function parseChain(line: string): { boxes: FlowBox[]; edges: FlowEdge[] } {
  const text = normalizeEdgeLabels(line);
  const boxes: FlowBox[] = [];
  const edges: FlowEdge[] = [];
  let before: FlowBox[] = [];
  let between: FlowLine | null = null;
  let cursor = 0;
  const read = (end: number): void => {
    const found = parseBoxes(text.slice(cursor, end));
    boxes.push(...found);
    if (between) for (const from of before) for (const to of found) edges.push({ from: from.id, to: to.id, ...between });
    before = found;
  };
  for (const match of text.matchAll(FLOW_EDGE)) {
    read(match.index);
    between = parseLine(match[1], match[2]);
    cursor = match.index + match[0].length;
  }
  read(text.length);
  return { boxes, edges };
}

const IGNORED = /^(subgraph|end$|(classDef|class|style|linkStyle|click|accTitle|accDescr)\b)/;

export function parseFlowchart(source: string): Flowchart | null {
  const boxes = new Map<string, FlowBox>();
  const edges: FlowEdge[] = [];
  let direction = "TD";
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%%") || IGNORED.test(line)) continue;
    const [head, given] = line.split(/\s+/);
    if (head === "flowchart" || head === "graph" || head === "direction") {
      if (given) direction = given.toUpperCase();
      continue;
    }
    const chain = parseChain(line);
    for (const box of chain.boxes) {
      const known = boxes.get(box.id);
      if (!known) boxes.set(box.id, box);
      else if (known.label === known.id && box.label !== box.id) Object.assign(known, box);
    }
    edges.push(...chain.edges);
  }
  return boxes.size > 0 ? { boxes: [...boxes.values()], edges, direction } : null;
}
