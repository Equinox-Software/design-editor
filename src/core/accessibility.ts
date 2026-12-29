// What keeps people who use a screen reader or a keyboard from using a screen.
// Pure data, no DOM.

import { componentOf } from "./components.ts";
import { linkOf, linksOf } from "./flow.ts";
import type { LayoutEntry } from "./layout.ts";
import { textOfNode, walkNodes, type DesignNode } from "./model.ts";

export interface Barrier {
  node: DesignNode;
  message: string;
}

const GENERIC_NAME =
  /^(rect(angle)?|ellipse|circle|frame|icon|image|img|picture|photo|bild|group|layer|button|vector|svg|path|box|input|field|text ?field|select|textarea)?[\s_#-]*\d*( copy)?$/i;
const FILE_NAME = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
const VAGUE_LINK = /^(click|click here|here|more|link|read more|this|hier|hier klicken|mehr|klicken)[.…!]*$/i;
const FIELDS = new Set(["input", "textarea", "select", "number-field", "autocomplete", "date-picker", "file-input"]);
/** How far a label may stand from its field. */
const LABEL_REACH = 28;

const isGeneric = (node: DesignNode): boolean => GENERIC_NAME.test(node.name.trim());

/** The visible text of a layer and everything in it. */
function wordsIn(node: DesignNode): string {
  if (!node.visible) return "";
  return [node.type === "text" ? textOfNode(node) : "", ...node.children.map(wordsIn)].join(" ").replace(/\s+/g, " ").trim();
}

/** Whether a text stands on the field, right above it or to its left. */
function isLabelled(field: LayoutEntry, texts: readonly LayoutEntry[]): boolean {
  return texts.some((text) => {
    const sharesColumn = text.x < field.x + field.w && text.x + text.w > field.x;
    const sharesRow = text.y < field.y + field.h && text.y + text.h > field.y;
    const above = field.y - (text.y + text.h);
    const left = field.x - (text.x + text.w);
    return (sharesColumn && sharesRow) || (sharesColumn && above >= 0 && above <= LABEL_REACH) || (sharesRow && left >= 0 && left <= LABEL_REACH);
  });
}

/** The barriers on one screen. */
export function barriersOn(screen: DesignNode, layout: ReadonlyMap<string, LayoutEntry>): Barrier[] {
  const barriers: Barrier[] = [];
  const add = (node: DesignNode, message: string): void => void barriers.push({ node, message });
  const texts: LayoutEntry[] = [];
  walkNodes([screen], (node) => {
    if (node.type === "text" && node.visible && textOfNode(node).trim()) texts.push(layout.get(node.id)!);
  });
  const targets = new Map<string, string>();

  const visit = (node: DesignNode, isLabelledAbove: boolean): void => {
    if (!node.visible) return;
    const link = linkOf(node);
    const words = link || node.type === "image" || node.image ? wordsIn(node) : "";
    if (link && !words && isGeneric(node)) add(node, "leads somewhere but has no text; name it after what it does, for screen readers");
    else if (link && VAGUE_LINK.test(words)) add(node, `is a link that only says “${words}”; say where it leads`);
    else if (link && words) {
      const target = linksOf(node)
        .map(({ screen: id, state }) => `${id}·${state ?? ""}`)
        .join("|");
      const known = targets.get(words.toLowerCase());
      if (known === undefined) targets.set(words.toLowerCase(), target);
      else if (known !== target) add(node, `says “${words}” like another link on this screen that leads elsewhere`);
    } else if (!link && node.image && !words && !isLabelledAbove && (isGeneric(node) || FILE_NAME.test(node.name.trim()))) {
      add(node, "is a picture without a description; name it after what it shows");
    }
    const component = node === screen ? null : componentOf(node, false);
    if (component && FIELDS.has(component) && isGeneric(node) && !wordsIn(node) && !isLabelled(layout.get(node.id)!, texts))
      add(node, "is a field without a label");
    for (const child of node.children) visit(child, isLabelledAbove || (link !== null && words !== ""));
  };
  visit(screen, false);
  return barriers;
}
