// The lines about how a layer looks: colors, border, shadow, picture and icon.

import type { IconRef } from "../design/model.ts";
import { isMuiVariant, MUI_VARIANTS, muiIcon } from "../icons/mui-icons.ts";
import { numberOf, type PropertyLine, quotedOf, type ReadLine, valueOf, wordsOf } from "./property-line.ts";
import { parseNumber } from "./text.ts";
import { fail, IMAGE_FITS, isOneOf } from "./words.ts";

const readBorder: ReadLine = (node, line) => {
  if (line.rest === "none") {
    node.border = null;
    return;
  }
  const parts = wordsOf(line);
  if (parts.length !== 2) fail(line.lineNo, 'border expects a color and a width, e.g. "border #00000022 1"');
  node.border = { color: parts[0], width: parseNumber(parts[1], line.lineNo) };
};

const readShadow: ReadLine = (node, line) => {
  if (line.rest === "none") {
    delete node.shadow;
    return;
  }
  const [color, x, y, blur, spread, ...extra] = wordsOf(line);
  if (!color || !x || !y || !blur || extra.length > 0) fail(line.lineNo, 'shadow expects "<color> <x> <y> <blur> [spread]"');
  const number = (word: string): number => parseNumber(word, line.lineNo);
  node.shadow = { color, x: number(x), y: number(y), blur: number(blur), spread: spread === undefined ? 0 : number(spread) };
};

const readImage: ReadLine = (node, line) => {
  if (line.rest === "none") delete node.image;
  else node.image = quotedOf(line);
};

const readImageFit: ReadLine = (node, { rest, lineNo }) => {
  if (!isOneOf(IMAGE_FITS, rest)) fail(lineNo, `invalid image fit "${rest}" - expected ${IMAGE_FITS.join(", ")}`);
  if (rest === "contain") delete node.imageFit;
  else node.imageFit = rest;
};

const readImageFocus: ReadLine = (node, line) => {
  const parts = wordsOf(line);
  if (parts.length !== 2) fail(line.lineNo, "image-focus expects x y in 0..1");
  const [x, y] = parts.map((part) => parseNumber(part, line.lineNo));
  if (x < 0 || x > 1 || y < 0 || y > 1) fail(line.lineNo, "image-focus values must be between 0 and 1");
  if (x === 0.5 && y === 0.5) delete node.imageFocus;
  else node.imageFocus = { x, y };
};

const readImageCrop: ReadLine = (node, line) => {
  if (line.rest === "none") {
    delete node.imageCrop;
    return;
  }
  const parts = wordsOf(line);
  if (parts.length !== 4) fail(line.lineNo, "image-crop expects x y w h in 0..1, or none");
  const [x, y, w, h] = parts.map((part) => parseNumber(part, line.lineNo));
  if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1.0001 || y + h > 1.0001) fail(line.lineNo, "image-crop must stay inside the image (0..1)");
  node.imageCrop = { x, y, w, h };
};

/** Reads `iconify mdi home` or, by the name MUI gives it, `mui Home filled`. */
function iconOf(line: PropertyLine): IconRef {
  const [library, first, second, ...extra] = wordsOf(line);
  if (library === "mui" && first && extra.length === 0) {
    if (second !== undefined && !isMuiVariant(second)) fail(line.lineNo, `unknown MUI icon variant "${second}" - expected ${MUI_VARIANTS.join(", ")}`);
    return muiIcon(first, second);
  }
  if (library === "iconify" && first && second && extra.length === 0) return { set: first, name: second };
  return fail(line.lineNo, 'icon expects "icon iconify <set> <name>" or "icon mui Home [variant]"');
}

export const LOOK_LINES: Record<string, ReadLine> = {
  fill: (node, line) => void (node.fill = valueOf(line)),
  radius: (node, line) => void (node.radius = numberOf(line)),
  opacity: (node, line) => void (node.opacity = numberOf(line)),
  border: readBorder,
  shadow: readShadow,
  image: readImage,
  "image-fit": readImageFit,
  "image-focus": readImageFocus,
  "image-crop": readImageCrop,
  icon: (node, line) => void (node.icon = iconOf(line)),
  hidden: (node) => void (node.visible = false),
  visible: (node) => void (node.visible = true),
};
