// Places pictures on the page.

import type { PrintPicture } from "./print-report.ts";
import { mm } from "./tex-text.ts";
import type { Places } from "./tex-parts.ts";

export const TEXT_WIDTH = 170;
const MAX_HEIGHT = 205;

const MM_PER_PX = 25.4 / 96;

export function drawnSize({ w, h }: PrintPicture, maxWidth: number, maxHeight = MAX_HEIGHT): { w: number; h: number } {
  const scale = Math.min(MM_PER_PX, maxWidth / w, maxHeight / h);
  return { w: w * scale, h: h * scale };
}

export const image = ({ file }: PrintPicture, { w, h }: { w: number; h: number }): string => `\\includegraphics[width=${mm(w)},height=${mm(h)}]{${file}}`;

/** A map whose screens lead to their page and name its number. */
export function mapImage(picture: PrintPicture, size: { w: number; h: number }, places: Places, current = ""): string {
  const scale = size.w / picture.w;
  const at = (x: number, y: number): string => `(${mm(Number(x) * scale)},${mm(-Number(y) * scale)})`;
  const font = Math.max(4, 10 * scale * (72 / 25.4));
  const nodes = (picture.areas ?? []).flatMap(({ screen, x, y, w, h, page }) => {
    const index = places.get(screen);
    if (index === undefined || screen === current) return [];
    return [
      `\\node[anchor=north west] at ${at(x, y)} {\\hyperref[screen:${index}]{\\rule{0pt}{${mm(Number(h) * scale)}}\\hspace*{${mm(Number(w) * scale)}}}};`,
      `\\node[anchor=base east,text=soft] at ${at(page.x, page.y)} {\\fontsize{${font.toFixed(1)}}{${(font * 1.2).toFixed(1)}}\\selectfont p.\\,\\pageref{screen:${index}}};`,
    ];
  });
  return `\\begin{tikzpicture}[inner sep=0pt,outer sep=0pt]\n\\node[anchor=north west] at (0,0) {${image(picture, size)}};\n${nodes.join("\n")}\n\\end{tikzpicture}`;
}
