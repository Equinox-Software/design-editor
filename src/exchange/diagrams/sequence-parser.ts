// Reads Mermaid sequence diagrams.

type SequenceArrow = "filled" | "open" | "cross" | "async";
type NoteSide = "over" | "left" | "right";

export interface SequenceMessage {
  kind: "message";
  from: string;
  to: string;
  text: string;
  dashed: boolean;
  arrow: SequenceArrow;
}

export interface SequenceNote {
  kind: "note";
  over: string[];
  side: NoteSide;
  text: string;
}

export type SequenceItem = SequenceMessage | SequenceNote | { kind: "open"; label: string } | { kind: "else"; label: string } | { kind: "close" };

export interface Sequence {
  /** The names of the participants by id. */
  participants: Map<string, string>;
  items: SequenceItem[];
  title: string;
}

const NOTE_SIDES: Record<string, NoteSide> = { over: "over", "left of": "left", "right of": "right" };

function arrowOf(operator: string): SequenceArrow {
  if (operator.endsWith(">>")) return "filled";
  if (operator.endsWith("x")) return "cross";
  return operator.endsWith(")") ? "async" : "open";
}

type ReadLine = (match: RegExpMatchArray, sequence: Sequence) => void;

function join({ participants }: Sequence, id: string, label?: string): void {
  if (label || !participants.has(id)) participants.set(id, label ?? id);
}

/** What a line can be; the first match counts, and lines that match nothing are left out. */
const LINES: ReadonlyArray<[pattern: RegExp, read: ReadLine]> = [
  [/^title (.*)$/, ([, title], sequence) => void (sequence.title = title.trim())],
  [/^(autonumber|activate|deactivate|destroy)\b/, () => {}],
  [/^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/, ([, id, label], sequence) => join(sequence, id, label?.trim())],
  [
    /^[Nn]ote\s+(over|left of|right of)\s+([^:]+):\s*(.*)$/,
    ([, side, names, text], sequence) => {
      const over = names
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      for (const id of over) join(sequence, id);
      sequence.items.push({ kind: "note", over, side: NOTE_SIDES[side], text });
    },
  ],
  [
    /^(\S+?)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))\s*[+-]?\s*(\S+?)\s*:\s*(.*)$/,
    ([, from, operator, to, text], sequence) => {
      join(sequence, from);
      join(sequence, to);
      sequence.items.push({ kind: "message", from, to, text, dashed: operator.startsWith("--"), arrow: arrowOf(operator) });
    },
  ],
  [
    /^(loop|alt|opt|par|critical|break|rect)\b\s*(.*)$/,
    ([, kind, label], { items }) => void items.push({ kind: "open", label: label ? `${kind} ${label}` : kind }),
  ],
  [/^else(.*)$/, ([, label], { items }) => void items.push({ kind: "else", label: label.trim() })],
  [/^end$/, (_match, { items }) => void items.push({ kind: "close" })],
];

export function parseSequence(source: string): Sequence | null {
  const sequence: Sequence = { participants: new Map(), items: [], title: "" };
  for (const raw of source.split("\n").slice(1)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%%")) continue;
    for (const [pattern, read] of LINES) {
      const match = line.match(pattern);
      if (!match) continue;
      read(match, sequence);
      break;
    }
  }
  return sequence.participants.size > 0 ? sequence : null;
}
