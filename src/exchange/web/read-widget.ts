// Reads what a component says from its layers. A reader answers null when there is more in it than the
// component of the library can show; its layers are then written one by one, so that nothing gets lost.

import type { Component, ComponentId } from "../../core/components/components.ts";
import type { DesignNode, IconRef, NodeLink } from "../../core/design/model.ts";
import { contains } from "../../core/geometry/box.ts";
import { luminance } from "../../core/product/theme.ts";
import type { Colors } from "./design-theme.ts";
import { insideOf, linesOf, middle, type PlacedNode, textOf } from "./placed-node.ts";
import { type ColorFamily, severityOf, solidHex } from "./theme-colors.ts";
import type { FieldType, Item, Widget } from "./widget.ts";

interface Contents {
  layer: PlacedNode;
  colors: Colors;
  /** Everything inside, parents first. */
  all: PlacedNode[];
  texts: PlacedNode[];
  icons: PlacedNode[];
  boxes: PlacedNode[];
  /** Whether other components are inside, apart from lines. */
  isNested: boolean;
}
type Read = (contents: Contents) => Widget | null;

const CHEVRON = /^[▾▼▿⌄˅]$/;
const OPEN_MARK = /^[▴▲⌃˄−–-]$/;
const CLOSED_MARK = /^[▾▼▿⌄˅▸▶›+]$/;
const SEPARATOR = /^[/›>»→·|]$/;
const isSymbol = (text: string): boolean => text.length <= 2 && !/[\p{L}\p{N}]/u.test(text);
const iconOf = (layer: PlacedNode | undefined): { icon?: IconRef } => (layer?.node.icon ? { icon: layer.node.icon } : {});
const endIconOf = (layer: PlacedNode | undefined): { endIcon?: IconRef } => (layer?.node.icon ? { endIcon: layer.node.icon } : {});
const isDarkFill = (colors: Colors, { fill }: DesignNode): boolean => fill !== "none" && luminance(solidHex(colors.value(fill)) ?? "#FFFFFF") < 0.6;

const FAMILIES: ReadonlyArray<string | undefined> = [
  "primary",
  "secondary",
  "accent",
  "neutral",
  "info",
  "success",
  "warning",
  "error",
] satisfies ColorFamily[];

function familyOf(colors: Colors, value: string): ColorFamily | null {
  const role = colors.token(value)?.role;
  return FAMILIES.includes(role) ? (role as ColorFamily) : null;
}

/** A light box with a line around it is outlined, whatever its fill; a dark one is filled. */
function lookIn(colors: Colors, node: DesignNode): "filled" | "outlined" | "plain" {
  if (isDarkFill(colors, node)) return "filled";
  return node.border ? "outlined" : node.fill === "none" ? "plain" : "filled";
}

const button: Read = ({ layer: { node }, colors, texts, icons, boxes }) => {
  if (texts.length > 1 || icons.length > 2 || boxes.length > 0 || node.image) return null;
  const look = lookIn(colors, node);
  const [text] = texts;
  const colored = look === "filled" ? node.fill : (text ?? icons[0])?.node.textColor;
  const family = familyOf(colors, colored ?? "");
  const ink = (text ?? icons[0])?.node.textColor ?? node.textColor;
  if (!text) {
    const { icon } = iconOf(icons[0]);
    if (icon && icons.length === 1) return { kind: "icon-button", label: node.name, icon, look, family, ink, isFloating: false };
    return icons.length === 0 && node.link ? { kind: "button", label: node.name, look, family, ink } : null;
  }
  const isBefore = (icon: PlacedNode): boolean => icon.x < text.x || (icon.x < text.x + text.w / 2 && text.node.align !== "left");
  return { kind: "button", label: textOf(text), ...iconOf(icons.find(isBefore)), ...endIconOf(icons.find((icon) => !isBefore(icon))), look, family, ink };
};

const floating: Read = (contents) => {
  const read = button(contents);
  return read?.kind === "icon-button" ? { ...read, isFloating: true } : read;
};

function fieldType(name: string, component: ComponentId, marks: string[]): FieldType {
  if (component === "textarea" || component === "autocomplete") return component;
  if (component === "select" || marks.some((mark) => CHEVRON.test(mark))) return "select";
  if (/pass(?:word|wort)/i.test(name)) return "password";
  if (/e-?mail/i.test(name)) return "email";
  return /search|suche/i.test(name) ? "search" : "text";
}

const isHint = (colors: Colors, field: DesignNode, { node }: PlacedNode): boolean => {
  if (/placeholder|hint/i.test(node.name)) return true;
  if (/value/i.test(node.name)) return false;
  const [ink, ground] = [node.textColor, field.fill].map((value) => luminance(solidHex(colors.value(value)) ?? "#FFFFFF"));
  return ground > 0.5 ? ink > 0.08 : ink < 0.6;
};

const fieldOf =
  (component: ComponentId): Read =>
  ({ layer: { node }, colors, texts, icons, boxes }) => {
    if (node.link || boxes.length > 0 || icons.length > 2) return null;
    const marks = texts.filter((text) => isSymbol(textOf(text)));
    const [text, ...more] = texts.filter((candidate) => !marks.includes(candidate));
    if (more.length > 0 || marks.length > 1) return null;
    const type = fieldType(node.name, component, marks.map(textOf));
    const isOnLeft = (icon: PlacedNode): boolean => icon.x < node.w / 2;
    const mark = marks.map(textOf).find((symbol) => !CHEVRON.test(symbol));
    const content = text && textOf(text);
    return {
      kind: "field",
      type,
      ...(content ? (type !== "select" && isHint(colors, node, text) ? { placeholder: content } : { value: content }) : {}),
      ...iconOf(icons.find(isOnLeft)),
      ...(type === "select" ? {} : endIconOf(icons.find((icon) => !isOnLeft(icon)))),
      ...(mark ? { mark } : {}),
    };
  };

const numberField: Read = ({ texts, icons, boxes }) => {
  const [value, ...more] = texts.map(textOf).filter((text) => !/^[+−–-]$/.test(text));
  return more.length > 0 || icons.length > 2 || boxes.length > 0 ? null : { kind: "field", type: "number", ...(value ? { value } : {}) };
};

/** "24.12.2026" as the date fields of browsers want it. */
function isoDate(text: string): string | null {
  const [, day, month, year] = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text) ?? [];
  if (year) return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

const dateField: Read = (contents) => {
  const [text] = contents.texts;
  const date = text && isoDate(textOf(text));
  return date && contents.texts.length === 1 ? { kind: "field", type: "date", value: date } : fieldOf("input")(contents);
};

const fileField: Read = ({ texts }) => (texts.length <= 2 ? { kind: "field", type: "file" } : null);

const markOf =
  (type: "checkbox" | "radio"): Read =>
  ({ layer: { node, w }, colors, texts, icons, boxes }) => {
    const labels = texts.filter((text) => !/^[✓✔×xX•]$/.test(textOf(text)));
    if (labels.length > 1) return null;
    const isSmall = w <= 28;
    const marks = isSmall ? [node, ...boxes.map((box) => box.node)] : boxes.map((box) => box.node);
    return {
      kind: "choice",
      type,
      ...(labels[0] ? { label: textOf(labels[0]) } : {}),
      isOn:
        icons.some(({ node: icon }) => !/blank|unchecked/.test(icon.icon?.name ?? "")) ||
        texts.length > labels.length ||
        marks.some((mark) => isDarkFill(colors, mark)),
    };
  };

const switchOf: Read = ({ layer, texts, boxes }) => {
  const thumb = boxes.at(-1);
  return texts.length > 0 ? null : { kind: "choice", type: "switch", isOn: thumb !== undefined && thumb.x + thumb.w / 2 > layer.w / 2 };
};

const percent = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 100);

const slider: Read = ({ layer, texts, icons, boxes }) => {
  const knob = boxes.findLast(({ node }) => node.type === "ellipse");
  if (texts.length > 0 || icons.length > 0) return null;
  return { kind: "slider", value: knob && layer.w > knob.w ? percent(knob.x / (layer.w - knob.w)) : 50 };
};

const rating: Read = ({ texts, icons }) => {
  if (texts.length > 0 || icons.length === 0) return null;
  const isFull = ({ node: { icon } }: PlacedNode): boolean => !/border|outline|empty/.test(icon?.name ?? "");
  return { kind: "rating", value: icons.filter(isFull).length, most: icons.length };
};

/** Components that are one text, with an icon or a box behind it at most. */
const single = (read: (text: string, contents: Contents) => Widget, icons = 0): Read => {
  return (contents) => (contents.texts.length === 1 && contents.icons.length <= icons ? read(textOf(contents.texts[0]), contents) : null);
};

const chip = single((label, { layer: { node }, colors, texts, icons }) => {
  const look = lookIn(colors, node) === "outlined" ? "outlined" : "filled";
  return {
    kind: "chip",
    label,
    ...iconOf(icons[0]),
    look,
    family: familyOf(colors, look === "filled" ? node.fill : (node.border?.color ?? "")),
    ink: texts[0].node.textColor,
  };
}, 1);

const avatar: Read = ({ layer: { node }, texts, icons, all }) => {
  const image = node.image ?? all.find((inside) => inside.node.image)?.node.image;
  if (texts.length + icons.length > 1) return null;
  return { kind: "avatar", ...(texts[0] ? { label: textOf(texts[0]) } : {}), ...iconOf(icons[0]), ...(image ? { image } : {}) };
};

/** The box a text of a row lies in, which shows the active one by its fill. */
const fillBehind = (text: PlacedNode, boxes: PlacedNode[]): string => {
  const x = text.x + text.w / 2;
  const box = boxes.findLast(
    (candidate) => candidate.x <= x && candidate.x + candidate.w >= x && candidate.y <= middle(text) && candidate.y + candidate.h >= middle(text),
  );
  return box?.node.fill ?? "none";
};

/** The one entry of a row that looks different from the others: by its fill, its color or its weight. */
function activeOf(texts: PlacedNode[], boxes: PlacedNode[]): number | null {
  for (const looks of [
    texts.map((text) => fillBehind(text, boxes)),
    texts.map(({ node }) => node.textColor),
    texts.map(({ node }) => String(node.fontWeight)),
  ]) {
    const at = looks.findIndex((look) => looks.filter((other) => other === look).length === 1);
    if (at >= 0 && new Set(looks).size === 2) return looks.length === 2 ? Number(looks[0] === "none") : at;
  }
  return null;
}

/** Where an entry leads: its text, or the box behind it. */
function linkBehind(text: PlacedNode, boxes: PlacedNode[]): { link?: NodeLink } {
  const link = text.node.link ?? boxes.findLast((box) => box.node.link && contains(box, text))?.node.link;
  return link ? { link } : {};
}

/** A row of entries with a text each, and an icon each or none at all. */
function rowItems({ texts, icons, boxes }: Contents): { sorted: PlacedNode[]; items: Item[] } | null {
  const sorted = [...texts].sort((a, b) => a.x + a.w / 2 - b.x - b.w / 2);
  const glyphs = [...icons].sort((a, b) => a.x - b.x);
  if (sorted.length < 2 || linesOf(sorted).length > 1 || (glyphs.length > 0 && glyphs.length !== sorted.length)) return null;
  return { sorted, items: sorted.map((text, at) => ({ text: textOf(text), ...iconOf(glyphs[at]), ...linkBehind(text, boxes) })) };
}

const row =
  (read: (items: Item[], active: number | null) => Widget | null): Read =>
  (contents) => {
    const found = rowItems(contents);
    return found && read(found.items, activeOf(found.sorted, contents.boxes));
  };

const breadcrumbs: Read = ({ texts, icons, boxes }) => {
  const names = linesOf(texts)
    .flat()
    .filter((text) => !SEPARATOR.test(textOf(text)));
  if (icons.length > 0 || names.length < 2) return null;
  return { kind: "breadcrumbs", items: names.map((text) => ({ text: textOf(text), ...linkBehind(text, boxes) })) };
};

const pagination: Read = ({ texts, boxes }) => {
  const pages = texts.filter((text) => /^\d+$/.test(textOf(text)));
  if (pages.length < 2 || texts.some((text) => !/^(?:\d+|[^\p{L}\p{N}]{1,3})$/u.test(textOf(text)))) return null;
  const active = activeOf(pages, boxes) ?? 0;
  return { kind: "pagination", count: Math.max(...pages.map((page) => Number(textOf(page)))), page: Number(textOf(pages[active])) };
};

const stepper: Read = ({ texts, icons, boxes }) => {
  const labels = texts.filter((text) => !/^\d+$/.test(textOf(text))).sort((a, b) => a.x - b.x);
  const steps = boxes.filter(({ node }) => node.type === "ellipse").sort((a, b) => a.x - b.x);
  if (icons.length > 0 || labels.length < 2 || linesOf(labels).length > 1) return null;
  const waiting = steps.findIndex(({ node }) => node.fill !== steps[0].node.fill);
  return { kind: "stepper", items: labels.map((label) => ({ text: textOf(label) })), active: Math.max(0, (waiting < 0 ? steps.length : waiting) - 1) };
};

/** Lines with one text each, and an icon each at most. */
function lineItems({ texts, icons, boxes, isNested }: Contents): Item[] | null {
  const lines = linesOf([...texts, ...icons]);
  const isSimple = lines.every((line) => line.filter(({ node }) => node.type === "text").length === 1 && line.length <= 2);
  if (isNested || lines.length === 0 || !isSimple) return null;
  return lines.map((line) => {
    const text = line.find(({ node }) => node.type === "text")!;
    return { text: textOf(text), ...iconOf(line.find(({ node }) => node.icon)), ...linkBehind(text, boxes) };
  });
}

const lines =
  (kind: "menu" | "list" | "timeline"): Read =>
  (contents) => {
    const items = lineItems(contents);
    return items && { kind, items };
  };

const table: Read = ({ texts, icons, isNested }) => {
  const [head, ...rows] = linesOf(texts).map((line) => line.map(textOf));
  if (isNested || icons.length > 0 || !head || head.length < 2 || rows.length === 0 || rows.some((cells) => cells.length !== head.length)) return null;
  return { kind: "table", head, rows };
};

const accordion: Read = ({ texts, icons, isNested }) => {
  if (isNested) return null;
  const items: Array<{ title: string; content: string; isOpen: boolean }> = [];
  for (const line of linesOf([...texts, ...icons])) {
    const mark = line.at(-1)!;
    const isOpen = mark.node.icon ? /less|up/.test(mark.node.icon.name) : OPEN_MARK.test(textOf(mark));
    const words = line.filter((part) => part !== mark && part.node.type === "text").map(textOf);
    if (line.length === 2 && words.length === 1 && (mark.node.icon || isOpen || CLOSED_MARK.test(textOf(mark))))
      items.push({ title: words[0], content: "", isOpen });
    else if (line.length === 1 && mark.node.type === "text" && items.length > 0) {
      const last = items.at(-1)!;
      last.content = [last.content, textOf(mark)].filter(Boolean).join("\n");
    } else return null;
  }
  return items.length > 0 ? { kind: "accordion", items } : null;
};

const stat: Read = ({ texts, icons, isNested }) => {
  const [title, value, note, ...more] = linesOf(texts).flat().map(textOf);
  return isNested || icons.length > 0 || value === undefined || more.length > 0 ? null : { kind: "stat", title, value, ...(note ? { note } : {}) };
};

const alert: Read = ({ layer: { node }, colors, texts, icons, isNested }) => {
  const [first, second, ...more] = linesOf(texts).flat().map(textOf);
  if (isNested || first === undefined || more.length > 0 || icons.length > 1) return null;
  const severity =
    [node.fill, node.border?.color ?? "none"].map((color) => (color === "none" ? null : severityOf(colors.value(color)))).find(Boolean) ?? "info";
  return { kind: "alert", severity, ...(second === undefined ? { text: first } : { title: first, text: second }), ...iconOf(icons[0]) };
};

const snackbar: Read = ({ texts, icons }) => {
  const [text, action, ...more] = linesOf(texts).flat().map(textOf);
  return text === undefined || more.length > 0 || icons.length > 0 ? null : { kind: "snackbar", text, ...(action ? { action } : {}) };
};

const progress: Read = ({ layer, texts, boxes }) => (texts.length > 0 ? null : { kind: "progress", value: boxes[0] ? percent(boxes[0].w / layer.w) : 100 });

const progressRing: Read = ({ texts, icons }) => {
  const label = texts[0] && textOf(texts[0]);
  if (texts.length > 1 || icons.length > 0) return null;
  return { kind: "progress-ring", value: Math.min(100, Number(/\d+/.exec(label ?? "")?.[0] ?? 75)), ...(label ? { label } : {}) };
};

const empty = (read: (layer: PlacedNode) => Widget): Read => {
  return ({ layer, texts, icons }) => (texts.length + icons.length > 0 ? null : read(layer));
};

const READERS: Partial<Record<Component, Read>> = {
  button,
  fab: floating,
  input: fieldOf("input"),
  textarea: fieldOf("textarea"),
  select: fieldOf("select"),
  autocomplete: fieldOf("autocomplete"),
  "number-field": numberField,
  "date-picker": dateField,
  "file-input": fileField,
  checkbox: markOf("checkbox"),
  radio: markOf("radio"),
  switch: switchOf,
  slider,
  rating,
  link: single((label) => ({ kind: "link", label })),
  chip,
  badge: single((label, { layer, colors, texts }) => ({ kind: "badge", label, family: familyOf(colors, layer.node.fill), ink: texts[0].node.textColor })),
  avatar,
  kbd: single((label) => ({ kind: "key", label })),
  tabs: row((items, active) => ({ kind: "tabs", items, active: active ?? 0 })),
  "bottom-nav": (contents) => {
    const { texts, icons, isNested } = contents;
    const labels = [...texts].sort((a, b) => a.x + a.w / 2 - b.x - b.w / 2);
    return isNested || icons.length !== labels.length ? null : row((items, active) => ({ kind: "bottom-nav", items, active: active ?? 0 }))(contents);
  },
  "button-group": row((items) => (items.some(({ icon }) => icon) ? null : { kind: "options", items, active: null })),
  "toggle-group": row((items, active) => (items.some(({ icon }) => icon) ? null : { kind: "options", items, active: active ?? 0 })),
  breadcrumbs,
  pagination,
  stepper,
  menu: lines("menu"),
  list: lines("list"),
  timeline: lines("timeline"),
  table,
  accordion,
  stat,
  chat: single((text) => ({ kind: "chat", text })),
  alert,
  snackbar,
  progress,
  "radial-progress": progressRing,
  spinner: empty(() => ({ kind: "spinner" })),
  skeleton: empty(({ node }) => ({ kind: "skeleton", isRound: node.type === "ellipse" })),
  divider: empty(({ w, h }) => ({ kind: "divider", isVertical: h > w })),
};

/** Components whose entries can lead somewhere, one by one. */
const WITH_LINKS: ReadonlySet<Component> = new Set<Component>(["tabs", "bottom-nav", "breadcrumbs", "menu", "list"]);

/** Parts of a component that are components of their own only by their names. */
const PARTS: ReadonlySet<Component | null> = new Set<Component | null>([null, "divider", "tab", "knob", "rail", "card"]);

export function readWidget(component: Component, layer: PlacedNode, children: ReadonlyArray<{ component: Component | null }>, colors: Colors): Widget | null {
  const read = READERS[component];
  if (!read) return null;
  const all = insideOf(layer);
  const contents: Contents = {
    layer,
    colors,
    all,
    texts: all.filter((inside) => inside.node.type === "text" && textOf(inside) !== ""),
    icons: all.filter(({ node }) => node.type === "icon" && node.icon),
    boxes: all.filter(({ node }) => ["frame", "rect", "ellipse", "image"].includes(node.type)),
    isNested: children.some((child) => !PARTS.has(child.component)),
  };
  const widget = read(contents);
  if (!widget) return null;
  const linkCount = all.filter(({ node }) => node.link || node.runs?.some(({ link }) => link)).length;
  const shownLinks = WITH_LINKS.has(component) && "items" in widget ? widget.items.filter((item) => "link" in item).length : 0;
  return linkCount === shownLinks ? widget : null;
}
