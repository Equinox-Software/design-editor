// Tidies up a .slate text.

import { formatJson } from "./json-text.ts";
import { INDENT } from "./text-edit.ts";
import { slateLines } from "./slate-text.ts";

const tidyLine = (bare: string): string =>
  bare.startsWith("#") || /^(?:jf-|image-data )/.test(bare)
    ? bare
    : bare.replace(/("(?:[^"\\]|\\.)*")|\s+/g, (_, quoted: string | undefined) => quoted ?? " ").replace(/\s*\{$/, " {");

/** The lines within "jf-data { }", set out as JSON while they are valid. */
function tidyJson(lines: string[]): string[] {
  const tidy = formatJson(lines.join("\n"));
  if (tidy === null) return lines;
  return tidy
    .trimEnd()
    .split("\n")
    .map((line) => INDENT + line);
}

/** Tidies up indentation, spaces and empty lines; comments and values stay as they are. */
export function formatSlate(text: string): string {
  const out: string[] = [];
  let depth = 0;
  let json: string[] | null = null;
  const push = (line: string): void => {
    if (line !== "" || (out.length > 0 && out.at(-1) !== "")) out.push(line);
  };
  const flushJson = (): void => {
    if (!json) return;
    const end = json.pop() ?? "";
    push("jf-data {");
    out.push(...tidyJson(json), end.trim());
    json = null;
  };
  for (const { line, part } of slateLines(text)) {
    if (part === "json") {
      json?.push(line);
      continue;
    }
    flushJson();
    if (part === "note") {
      out.push(line);
      continue;
    }
    const bare = line.trim();
    if (/^jf-data\s*\{$/.test(bare)) {
      json = [];
      continue;
    }
    if (bare === "}") {
      depth = Math.max(0, depth - 1);
      if (out.at(-1) === "") out.pop();
    }
    if (bare === "" && out.at(-1)?.endsWith("{")) continue;
    const tidy = tidyLine(bare);
    const isOpening = tidy.endsWith("{");
    // Screens stand apart from each other.
    if (depth === 0 && isOpening && out.at(-1) === "}") out.push("");
    push(tidy && INDENT.repeat(depth) + tidy);
    const isNote = depth === 0 && /^comment\b/.test(tidy);
    if (isOpening && !tidy.startsWith("#") && !isNote) depth += 1;
  }
  flushJson();
  while (out.at(-1) === "") out.pop();
  return `${out.join("\n")}\n`;
}
