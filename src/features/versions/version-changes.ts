// What a version changed, in words and in pictures of its screens.

import { createScreenPicture } from "../../canvas/screen-picture.ts";
import type { Look } from "../../core/components/looks.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { compareDesigns, type Comparison, type ScreenChange } from "../../core/editing/compare.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { changeLines } from "./comparison-words.ts";

const FEW_LINES = 4;
const MAX_LINES = 200;
const MAX_PICTURES = 4;
const PICTURE_HEIGHT = 92;
const PICTURE_WIDTH = 150;

const PICTURE =
  "history-picture m-0 [&_figcaption]:max-w-37.5 [&_figcaption]:mt-0.75 [&_figcaption]:overflow-hidden [&_figcaption]:text-muted [&_figcaption]:text-xs [&_figcaption]:text-ellipsis [&_figcaption]:whitespace-nowrap";
const LINES = "history-changes mt-1 mb-0 mx-0 p-0 text-muted text-sm leading-[1.55] list-none wrap-anywhere [&_.btn-link]:pl-0";

function screenFigure(doc: DesignDoc, { name, after }: ScreenChange, look: Look): HTMLElement {
  const figure = el("figure", PICTURE);
  const picture = createScreenPicture();
  picture.draw(doc, after!, Math.min(1, PICTURE_HEIGHT / after!.h, PICTURE_WIDTH / after!.w), look);
  picture.element.inert = true;
  figure.title = name;
  figure.append(picture.element, el("figcaption", "", name));
  return figure;
}

function pictures(doc: DesignDoc, { screens }: Comparison, look: Look): HTMLElement[] {
  const wanted = screens.filter(({ kind, after }) => after && (kind === "added" || kind === "changed"));
  const drawn = wanted.slice(0, MAX_PICTURES).map((screen) => screenFigure(doc, screen, look));
  const left = wanted.length - MAX_PICTURES;
  return left > 0 ? [...drawn, el("span", "self-center text-muted text-sm", `+${left}`)] : drawn;
}

/** The first lines, and a button for the others. */
function lineList(lines: string[]): HTMLElement {
  const list = el("ul", LINES);
  const itemsOf = (texts: string[]): HTMLElement[] => texts.map((text) => el("li", "", text));
  list.append(...itemsOf(lines.length > 0 ? lines.slice(0, FEW_LINES) : [m.versions_no_change()]));
  if (lines.length > FEW_LINES) {
    const more = el("li");
    more.append(
      button("btn btn-link btn-xs", m.versions_more({ count: lines.length - FEW_LINES }), () =>
        more.replaceWith(...itemsOf(lines.slice(FEW_LINES, MAX_LINES))),
      ),
    );
    list.append(more);
  }
  return list;
}

/** `before` is null when the version before cannot be read or, for the first one, does not exist. */
export function describeVersion(doc: DesignDoc, before: DesignDoc | null, isFirst: boolean, look: Look): HTMLElement[] {
  const comparison = compareDesigns(before ?? { ...doc, root: [], tokens: doc.tokens }, doc);
  const lines = isFirst && !before ? [m.versions_first({ count: doc.root.length })] : changeLines(comparison);
  const drawn = pictures(doc, comparison, look);
  if (drawn.length === 0) return [lineList(lines)];
  const strip = el("div", "flex flex-wrap items-start gap-2.5 mt-2");
  strip.append(...drawn);
  return [lineList(lines), strip];
}
