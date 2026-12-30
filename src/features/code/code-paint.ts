// Draws the colored text, the marks and the line numbers behind a textarea.
// Only the lines on screen are drawn, so a design of any size stays quick.

import { START, tokenizeLine, tokensToHtml, type Language, type LineState } from "../../exchange/code/highlight.ts";
import { escapeHtml } from "../../shared/text.ts";
import { el } from "../../ui/dom.ts";
import type { Problem } from "../../exchange/code/problems.ts";
import type { Selection } from "../../exchange/code/text-edit.ts";

interface Mark extends Selection {
  kind: "error" | "warning" | "match" | "current" | "bracket";
}

/** What is marked in the text right now. */
const MARKS: Record<Mark["kind"], string> = {
  match: "mark-match bg-pin/38",
  current: "mark-current bg-pin/85",
  bracket: "mark-bracket bg-primary-soft outline outline-primary",
  warning: "mark-warning bg-transparent underline decoration-wavy decoration-warning underline-offset-3 [text-decoration-skip-ink:none]",
  error: "mark-error bg-error/16 underline decoration-wavy decoration-error underline-offset-3 [text-decoration-skip-ink:none]",
};

export interface Marks {
  problems: Problem[];
  matches: Selection[];
  currentMatch: number;
  brackets: [number, number] | null;
}

export interface CodePaint {
  /** The layers with the element on top, to put into the page. */
  readonly area: HTMLElement;
  /** Holds what floats over the text. */
  readonly text: HTMLElement;
  setText(text: string): void;
  draw(): void;
  /** Draws with the next frame. */
  schedule(): void;
  lineOf(at: number): number;
  /** Where a place in the text is, relative to the visible text. */
  pointOf(at: number): { x: number; y: number; height: number };
}

/** Lines drawn above and below the visible ones, for scrolling. */
const SPARE_LINES = 12;

/** First index whose value is above the wanted one. */
function firstAbove(length: number, valueAt: (index: number) => number, wanted: number): number {
  let low = 0;
  let high = length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (valueAt(middle) > wanted) high = middle;
    else low = middle + 1;
  }
  return low;
}

export function createCodePaint(element: HTMLTextAreaElement, language: Language, marksNow: () => Marks): CodePaint {
  const area = el(
    "div",
    "flex flex-1 min-h-0 overflow-hidden [&_textarea]:m-0 [&_textarea]:border-0 [&_textarea]:bg-transparent [&_textarea]:py-2 [&_textarea]:pr-3 [&_textarea]:pl-2 [&_textarea]:[font:inherit] [&_textarea]:tracking-[normal] [&_textarea]:[tab-size:2] [&_textarea]:whitespace-pre [&_pre]:m-0 [&_pre]:border-0 [&_pre]:bg-transparent [&_pre]:py-2 [&_pre]:pr-3 [&_pre]:pl-2 [&_pre]:[font:inherit] [&_pre]:tracking-[normal] [&_pre]:[tab-size:2] [&_pre]:whitespace-pre",
  );
  const gutter = el(
    "pre",
    "flex-none self-start py-2 pr-2! pl-0! text-muted text-right pointer-events-none [&_.active]:text-base-content [&_.error]:text-error [&_.error]:font-bold [&_.warning]:text-warning [&_.warning]:font-bold",
  );
  const text = el(
    "div",
    "relative flex-1 min-w-0 overflow-hidden [&>pre]:absolute [&>pre]:top-0 [&>pre]:left-0 [&>pre]:pointer-events-none [&>textarea]:relative [&>textarea]:block [&>textarea]:size-full [&>textarea]:outline-none [&>textarea]:resize-none [&>textarea]:text-transparent [&>textarea]:caret-base-content [&>textarea]:placeholder:text-muted [&>textarea::selection]:bg-primary/28 [&>textarea::selection]:text-transparent forced-colors:[&>pre]:hidden forced-colors:[&>textarea]:[color:CanvasText]",
  );
  const underlay = el("pre", "text-transparent [&_mark]:rounded-xs [&_mark]:[color:inherit]");
  const paint = el("pre", "");
  for (const layer of [gutter, underlay, paint]) layer.setAttribute("aria-hidden", "true");
  text.append(underlay, paint, element);
  area.append(gutter, text);

  let lines: string[] = [""];
  /** Where each line starts in the text. */
  const starts: number[] = [0];
  /** What each line starts inside of, as far as it is known. */
  let states: LineState[] = [START];
  let request = 0;

  const lineOf = (at: number): number => firstAbove(starts.length, (index) => starts[index], at) - 1;

  const marksIn = ({ matches, currentMatch, problems, brackets }: Marks, from: number, to: number): Mark[] => {
    const marks: Mark[] = [];
    for (let index = firstAbove(matches.length, (match) => matches[match].end, from); index < matches.length && matches[index].start < to; index += 1)
      marks.push({ ...matches[index], kind: index === currentMatch ? "current" : "match" });
    for (const { start, end, severity } of problems) if (end > from && start < to) marks.push({ start, end, kind: severity });
    for (const at of brackets ?? []) if (at >= from && at < to) marks.push({ start: at, end: at + 1, kind: "bracket" });
    return marks;
  };

  /** A line cut at the edges of its marks, each piece with the classes of all marks on it. */
  const markedLine = (line: string, from: number, marks: Mark[]): string => {
    const own = marks.filter(({ start, end }) => end > from && start <= from + line.length);
    if (own.length === 0) return escapeHtml(line);
    const cuts = [...new Set([0, line.length, ...own.flatMap(({ start, end }) => [start - from, end - from])])]
      .filter((cut) => cut >= 0 && cut <= line.length)
      .sort((a, b) => a - b);
    return cuts
      .slice(0, -1)
      .map((cut, index) => {
        const next = cuts[index + 1];
        const kinds = own.filter(({ start, end }) => start - from <= cut && end - from >= next).map(({ kind }) => MARKS[kind]);
        const piece = escapeHtml(line.slice(cut, next));
        return kinds.length > 0 ? `<mark class="${kinds.join(" ")}">${piece}</mark>` : piece;
      })
      .join("");
  };

  const drawn = new Map<HTMLElement, string>();
  const show = (layer: HTMLElement, html: string, x: number, y: number): void => {
    if (drawn.get(layer) !== html) {
      layer.innerHTML = html;
      drawn.set(layer, html);
    }
    layer.style.transform = `translate(${x}px, ${y}px)`;
  };

  const draw = (): void => {
    request = 0;
    const height = Number.parseFloat(getComputedStyle(element).lineHeight) || 18;
    const first = Math.max(0, Math.floor(element.scrollTop / height) - SPARE_LINES);
    const last = Math.min(lines.length, Math.ceil((element.scrollTop + element.clientHeight) / height) + SPARE_LINES);
    while (states.length <= first) states.push(tokenizeLine(language, lines[states.length - 1], states.at(-1)).state);
    const wanted = marksNow();
    const byLine = new Map<number, Problem>();
    for (const problem of wanted.problems) if (byLine.get(problem.line - 1)?.severity !== "error") byLine.set(problem.line - 1, problem);
    const marks = first < last ? marksIn(wanted, starts[first], starts[last - 1] + lines[last - 1].length + 1) : [];
    const active = lineOf(element.selectionStart);
    const colored: string[] = [];
    const marked: string[] = [];
    const numbers: string[] = [];
    for (let index = first; index < last; index += 1) {
      const { tokens, state } = tokenizeLine(language, lines[index], states[index]);
      states[index + 1] = state;
      const problem = byLine.get(index);
      const note =
        problem && lines[index].length < 400
          ? `<span class="code-note ml-6 font-sans text-xs ${problem.severity === "error" ? "text-error" : "text-warning"}">${escapeHtml(problem.message)}</span>`
          : "";
      colored.push(tokensToHtml(tokens) + note);
      marked.push(markedLine(lines[index], starts[index], marks));
      const kind = problem?.severity ?? (index === active ? "active" : "");
      numbers.push(kind ? `<span class="${kind}">${index + 1}</span>` : String(index + 1));
    }
    const y = first * height - element.scrollTop;
    // The last line break keeps a block as high as its lines when the last one is empty.
    show(paint, `${colored.join("\n")}\n`, -element.scrollLeft, y);
    show(underlay, marks.length > 0 ? `${marked.join("\n")}\n` : "", -element.scrollLeft, y);
    show(gutter, `${numbers.join("\n")}\n`, 0, y);
    gutter.style.minWidth = `${String(lines.length).length + 2}ch`;
  };

  const schedule = (): void => {
    request ||= requestAnimationFrame(draw);
  };

  const setText = (text: string): void => {
    const next = text.split("\n");
    let same = 0;
    while (same < next.length && same < lines.length && next[same] === lines[same]) same += 1;
    lines = next;
    states = states.slice(0, same + 1);
    starts.length = Math.max(1, Math.min(same, starts.length));
    for (let index = starts.length; index < lines.length; index += 1) starts.push(starts[index - 1] + lines[index - 1].length + 1);
    schedule();
  };

  const measure = document.createElement("canvas").getContext?.("2d") ?? null;

  const pointOf = (at: number): { x: number; y: number; height: number } => {
    const style = getComputedStyle(element);
    const height = Number.parseFloat(style.lineHeight) || 18;
    const line = lineOf(at);
    if (measure) measure.font = style.font || `${style.fontSize} ${style.fontFamily}`;
    const width = measure?.measureText(lines[line].slice(0, at - starts[line]).replaceAll("\t", "  ")).width ?? 0;
    return {
      x: Number.parseFloat(style.paddingLeft) + width - element.scrollLeft,
      y: Number.parseFloat(style.paddingTop) + line * height - element.scrollTop,
      height,
    };
  };

  return { area, text, setText, draw, schedule, lineOf, pointOf };
}
