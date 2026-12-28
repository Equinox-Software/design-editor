// Rough text metrics shared by the layout, checks, preview and image export.

/** Rough advance width of one character in em - good enough for a mock. */
function charEm(ch: string): number {
  if (ch === " ") return 0.3;
  if ("iljtf.,:;!'|`".includes(ch)) return 0.3;
  if ("mwMW@".includes(ch)) return 0.9;
  if (ch >= "A" && ch <= "Z") return 0.66;
  if (ch >= "0" && ch <= "9") return 0.56;
  return 0.55;
}

/** Estimated rendered width of a line, in px. */
export function estimateTextWidth(text: string, fontSize: number, fontWeight = 400, letterSpacing = 0): number {
  let em = 0;
  for (const ch of text) em += charEm(ch);
  return em * fontSize * (fontWeight >= 600 ? 1.06 : 1) + Math.max(0, [...text].length - 1) * letterSpacing;
}

export type TextWidth = (text: string, fontSize: number, fontWeight: number) => number;

/**
 * Wraps like the canvas text layers do: explicit newlines kept, words broken
 * at spaces, over-long words broken anywhere.
 */
export function wrapText(text: string, maxWidth: number, fontSize: number, fontWeight = 400, widthOf: TextWidth = estimateTextWidth): string[] {
  const lines: string[] = [];
  const fits = (line: string): boolean => maxWidth <= 0 || widthOf(line, fontSize, fontWeight) <= maxWidth;
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const ch of paragraph) {
      if (line !== "" && !fits(line + ch)) {
        const space = line.lastIndexOf(" ");
        if (space > 0 && ch !== " ") {
          lines.push(line.slice(0, space));
          line = line.slice(space + 1) + ch;
        } else {
          lines.push(line);
          line = ch === " " ? "" : ch;
        }
      } else {
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}
