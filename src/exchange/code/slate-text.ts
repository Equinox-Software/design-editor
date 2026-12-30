// Tells what the lines of a .slate text belong to, also while it cannot be read as a design.

export const LAYERS = ["frame", "rect", "ellipse", "text", "icon", "image"];

/** Walks the lines of a design, telling what each belongs to. */
export function* slateLines(text: string): Generator<{ line: string; start: number; index: number; part: "layer" | "json" | "note" | "story"; depth: number }> {
  let start = 0;
  let depth = 0;
  let json = 0;
  let isNote = false;
  let isStory = false;
  for (const [index, line] of text.split("\n").entries()) {
    const trimmed = line.trim();
    if (isNote) {
      yield { line, start, index, part: "note", depth };
      if (line === "}") isNote = false;
    } else if (isStory) {
      yield { line, start, index, part: "story", depth };
      if (trimmed === "}") isStory = false;
    } else if (json > 0) {
      yield { line, start, index, part: "json", depth };
      json += bracesIn(line);
    } else {
      yield { line, start, index, part: "layer", depth };
      if (depth === 0 && /^jf-data\b/.test(trimmed)) json = Math.max(0, bracesIn(trimmed));
      else if (depth === 0 && /^comment\b.*\{$/.test(trimmed)) isNote = true;
      else if (depth === 0 && /^story\b.*\{$/.test(trimmed)) isStory = true;
      else if (trimmed === "}") depth = Math.max(0, depth - 1);
      else if (trimmed.endsWith("{") && !trimmed.startsWith("#")) depth += 1;
    }
    start += line.length + 1;
  }
}

const bracesIn = (line: string): number =>
  [...line.replace(/"(?:[^"\\]|\\.)*"/g, "").matchAll(/[{}]/g)].reduce((sum, [brace]) => sum + (brace === "{" ? 1 : -1), 0);
