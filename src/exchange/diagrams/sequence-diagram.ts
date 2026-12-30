// Draws Mermaid sequence diagrams.

import { escapeHtml } from "../../shared/text.ts";
import { round } from "./graph-paths.ts";
import { arrowMarker, drawText, labelLines, nextMarkerId, svgDocument, widthOfLines } from "./mermaid-svg.ts";
import { parseSequence, type SequenceItem, type SequenceMessage, type SequenceNote } from "./sequence-parser.ts";

const PADDING = 16;
const ROW = 34;
const HEAD_HEIGHT = 26;
const NOTE_WIDTH = 150;

interface Column {
  lines: string[];
  width: number;
  /** Where its lifeline runs. */
  x: number;
}

interface Frame {
  label: string;
  top: number;
  bottom: number;
  sections: Array<{ label: string; y: number }>;
}

interface Row {
  item: SequenceMessage | SequenceNote;
  y: number;
}

const classOf = ({ dashed }: SequenceMessage): string => (dashed ? "mm-message mm-dashed" : "mm-message");
const noteHeight = ({ text }: SequenceNote): number => labelLines(text).length * 15 + 16;

function placeColumns(participants: Map<string, string>): { columns: Map<string, Column>; width: number } {
  const columns = new Map<string, Column>();
  let left = 0;
  for (const [id, label] of participants) {
    const lines = labelLines(label);
    const width = Math.max(84, widthOfLines(lines) + 28);
    columns.set(id, { lines, width, x: left + width / 2 + PADDING });
    left += width;
  }
  return { columns, width: left };
}

/** Gives each message and note its place below `top`, and each frame the room of what is in it. */
function placeRows(items: SequenceItem[], top: number): { rows: Row[]; frames: Frame[]; bottom: number } {
  const rows: Row[] = [];
  const frames: Frame[] = [];
  const open: Frame[] = [];
  let y = top;
  const close = (frame: Frame): void => {
    frame.bottom = y + 2;
    frames.push(frame);
  };
  for (const item of items) {
    const frame = open.at(-1);
    if (item.kind === "message") {
      rows.push({ item, y });
      y += ROW;
    } else if (item.kind === "note") {
      rows.push({ item, y });
      y += noteHeight(item) + 8;
    } else if (item.kind === "open") {
      open.push({ label: item.label, top: y, bottom: y, sections: [] });
      y += 20;
    } else if (frame && item.kind === "else") {
      frame.sections.push({ label: item.label || "else", y });
      y += 18;
    } else if (frame) {
      close(open.pop()!);
      y += 10;
    }
  }
  open.forEach(close);
  return { rows, frames, bottom: y };
}

function drawFrame({ label, top, bottom, sections }: Frame, left: number, width: number): string {
  const write = (text: string, y: number): string => `<text class="mm-frame-label" x="${round(left + 6)}" y="${round(y + 12)}">${escapeHtml(text)}</text>`;
  const dividers = sections.map(
    (section) =>
      `<line class="mm-frame-divider" x1="${round(left)}" y1="${round(section.y)}" x2="${round(left + width)}" y2="${round(section.y)}" />` +
      write(section.label, section.y),
  );
  return (
    `<g class="mm-frame"><rect x="${round(left)}" y="${round(top)}" width="${round(width)}" height="${round(bottom - top)}" rx="4" />` +
    `${write(label, top)}${dividers.join("")}</g>`
  );
}

function drawFrames(frames: Frame[], columns: Map<string, Column>): string {
  const middles = [...columns.values()].map(({ x }) => x);
  const left = Math.min(...middles) - 34;
  const width = Math.max(...middles) + 34 - left;
  return frames.map((frame) => drawFrame(frame, left, width)).join("");
}

const drawLifeline = ({ x }: Column, top: number, bottom: number): string =>
  `<line class="mm-lifeline" x1="${round(x)}" y1="${round(top)}" x2="${round(x)}" y2="${round(bottom)}" />`;

const drawHead = ({ lines, width, x }: Column, top: number): string =>
  `<g class="mm-participant"><rect x="${round(x - width / 2)}" y="${round(top)}" width="${round(width)}" height="${HEAD_HEIGHT}" rx="5" />` +
  `${drawText(lines, x, top + HEAD_HEIGHT / 2, "mm-participant-label")}</g>`;

function drawMessage(message: SequenceMessage, top: number, columns: Map<string, Column>, arrowId: string): string {
  const from = columns.get(message.from)!.x;
  const to = columns.get(message.to)!.x;
  const y = top + 16;
  const lines = labelLines(message.text);
  const end = `marker-end="url(#${arrowId}${message.arrow === "open" ? "-open" : ""})"`;
  if (message.from === message.to)
    return (
      `<path class="${classOf(message)}" d="M ${round(from)} ${round(y - 8)} h 26 v 14 h -26" ${end} />` +
      drawText(lines, from + 32, y - 6, "mm-message-label", 14, "start")
    );
  return (
    `<line class="${classOf(message)}" x1="${round(from)}" y1="${round(y)}" x2="${round(to)}" y2="${round(y)}" ${end} />` +
    drawText(lines, (from + to) / 2, y - 8, "mm-message-label", 14)
  );
}

function noteEdges({ over, side }: SequenceNote, columns: Map<string, Column>): [left: number, right: number] {
  const middles = over.map((id) => columns.get(id)!.x);
  const first = Math.min(...middles);
  const last = Math.max(...middles);
  if (side === "over") return [first - 26, last + 26];
  return side === "left" ? [first - 12 - NOTE_WIDTH, first - 12] : [last + 12, last + 12 + NOTE_WIDTH];
}

function drawNote(note: SequenceNote, top: number, columns: Map<string, Column>): string {
  const [left, right] = noteEdges(note, columns);
  const height = noteHeight(note);
  return (
    `<g class="mm-note"><rect x="${round(left)}" y="${round(top)}" width="${round(right - left)}" height="${round(height)}" rx="3" />` +
    `${drawText(labelLines(note.text), (left + right) / 2, top + height / 2, "mm-note-label", 15)}</g>`
  );
}

export function renderSequence(source: string): string | null {
  const sequence = parseSequence(source);
  if (!sequence) return null;
  const { participants, items, title } = sequence;
  const { columns, width } = placeColumns(participants);
  const top = title ? 74 : 18;
  const { rows, frames, bottom } = placeRows(items, top + ROW);
  const arrowId = nextMarkerId("mm-seq-arrow");
  const openArrow = `<marker id="${arrowId}-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="mm-arrow-open" d="M 0 0 L 10 5 L 0 10" /></marker>`;
  const all = [...columns.values()];
  const parts = [
    drawFrames(frames, columns),
    ...all.map((column) => drawLifeline(column, top + HEAD_HEIGHT, bottom - (title ? 30 : 0))),
    ...rows.map(({ item, y }) => (item.kind === "message" ? drawMessage(item, y, columns, arrowId) : drawNote(item, y, columns))),
    ...all.map((column) => drawHead(column, top)),
  ];
  const heading = title ? drawText([title], width / 2 + PADDING, 16, "mm-title", 18) : "";
  const body = `<defs>${arrowMarker(arrowId)}${openArrow}</defs><g>${parts.join("")}</g>${heading}`;
  return svgDocument(width + PADDING * 2, bottom + 18, `Mermaid sequence diagram${title ? `: ${title}` : ""}`, body);
}
