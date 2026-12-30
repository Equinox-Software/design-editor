// What the containers of the component libraries and of HTML look like.

import { humanize } from "../../../src/core/jsonforms/schema.ts";
import { attrPrimitive, boolAttr, stringAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import type { JsxElement } from "../jsx/tree.ts";
import { classListOf } from "../style/element-style.ts";
import { elementText } from "../texts.ts";
import { resolveThemeColor } from "../theme.ts";
import type { ContainerOptions } from "./container.ts";
import { backgroundTint } from "./tint.ts";

type ContainerKind = ContainerOptions | ((element: JsxElement, ctx: RenderContext) => ContainerOptions);

const isOutlined = (element: JsxElement): boolean => stringAttr(element, "variant") === "outlined";

/** A name from the text in an element, short enough for the list of layers. */
const nameFrom = (text: string, otherwise: string): string => (text || otherwise).slice(0, 40);

const DIALOG_SHADOW = { x: 0, y: 8, blur: 24, spread: 0, color: "#00000029" };

function card(element: JsxElement, { theme }: RenderContext): ContainerOptions {
  const look = { name: "Card", dir: "column", gap: 0, pad: 0, fill: theme.surface, radius: theme.cardRadius, component: "card" } as const;
  return isOutlined(element) ? { ...look, shadow: null, border: { color: theme.border, width: 1 } } : { ...look, shadow: theme.cardShadow, border: null };
}

function paper(element: JsxElement, { theme }: RenderContext): ContainerOptions {
  const isFlat = isOutlined(element) || attrPrimitive(element.attrs.elevation) === 0;
  return {
    name: "Paper",
    dir: "column",
    gap: 8,
    pad: 16,
    fill: theme.surface,
    radius: theme.cardRadius,
    border: isOutlined(element) ? { color: theme.border, width: 1 } : null,
    shadow: isFlat ? null : theme.cardShadow,
  };
}

function alert(element: JsxElement, ctx: RenderContext): ContainerOptions {
  const classes = classListOf(element, ctx);
  const severity = stringAttr(element, "severity") || ["error", "warning", "success"].find((kind) => classes.includes(`alert-${kind}`)) || "info";
  return {
    name: "Alert",
    dir: "column",
    gap: 4,
    pad: [10, 16, 10, 16],
    fill: backgroundTint(resolveThemeColor(severity, ctx) ?? ctx.theme.info, 0.18),
    border: null,
    radius: 4,
    component: "alert",
    childContext: { color: ctx.theme.text },
  };
}

const dialog =
  (look: Pick<ContainerOptions, "gap" | "pad" | "radius">): ContainerKind =>
  (_element, { theme }) => ({ name: "Dialog", dir: "column", fill: theme.surface, shadow: DIALOG_SHADOW, border: null, component: "dialog", ...look });

/** A list with the class "menu" is one, anything else a floating panel. */
function menu({ tag }: JsxElement, { theme }: RenderContext): ContainerOptions {
  if (tag === "ul" || tag === "ol") return { name: "Menu", dir: "column", gap: 4, pad: 0 };
  return { name: "Menu", dir: "column", gap: 0, pad: 8, fill: theme.surface, radius: theme.cardRadius, shadow: theme.cardShadow, component: "menu" };
}

/** An entry of a list or a menu, with the icon or action one of its attributes holds. */
const entryLook = (element: JsxElement, { theme }: RenderContext): ContainerOptions => ({
  dir: "row",
  align: "center",
  fill: boolAttr(element, "selected") ? theme.subtle : undefined,
});

function listItem(element: JsxElement, ctx: RenderContext): ContainerOptions {
  const { children } = element;
  const action = element.attrs.secondaryAction;
  const own = children.map((child) => (child.kind === "text" ? child.value : "")).join("");
  const all = action?.kind === "jsx" ? [...children, action.node] : children;
  const first = all[0]?.kind === "element" ? elementText(all[0], ctx) : "";
  return { ...entryLook(element, ctx), name: nameFrom(own.trim() || first, "List item"), gap: 12, pad: [8, 16, 8, 16], minHeight: 48, children: all };
}

function menuItem(element: JsxElement, ctx: RenderContext): ContainerOptions {
  const icon = element.attrs.startIcon;
  const children = icon?.kind === "jsx" ? [icon.node, ...element.children] : element.children;
  return { ...entryLook(element, ctx), name: nameFrom(elementText(element, ctx), "Menu item"), gap: 8, pad: [8, 12, 8, 12], minHeight: 40, children };
}

const cell: ContainerKind = ({ tag }, { inTableHead }) => ({
  name: "Cell",
  dir: "column",
  gap: 4,
  pad: [10, 12, 10, 12],
  childContext: inTableHead || tag === "th" ? { fontWeight: 600 } : {},
});

const fieldset: ContainerKind = (_element, { theme }) => ({
  name: "Fieldset",
  dir: "column",
  gap: 8,
  pad: 12,
  border: { color: theme.border, width: 1 },
  radius: 4,
});

const accordionSummary: ContainerKind = ({ children }) => ({
  name: "Accordion summary",
  dir: "row",
  gap: 8,
  pad: [8, 16, 8, 16],
  align: "center",
  minHeight: 48,
  children: [...children, { kind: "element", tag: "ExpandMoreIcon", fragment: false, attrs: {}, children: [] }],
});

const table: ContainerKind = { name: "Table", dir: "column", gap: 0, component: "table" };
const tableBody: ContainerKind = { name: "Table body", dir: "column", gap: 0 };
const tableFooter: ContainerKind = { name: "Table footer", dir: "column", gap: 0 };
const list: ContainerKind = { name: "List", dir: "column", gap: 6, pad: [0, 0, 0, 16] };
const part = ({ tag }: JsxElement): ContainerOptions => ({ name: humanize(tag), dir: "column", gap: 12 });
const edge = ({ tag }: JsxElement): ContainerOptions => ({ name: humanize(tag), dir: "column", gap: 8 });

/** Kinds that a class of daisyUI or a tag of MUI names; the first that fits decides, before all other tags. */
const NAMED_KINDS: Array<{ className: string; tag?: string; kind: ContainerKind }> = [
  { className: "card", tag: "Card", kind: card },
  { className: "card-body", tag: "CardContent", kind: { name: "Card content", dir: "column", gap: 12, pad: 16 } },
  { className: "card-title", kind: { name: "Card title", dir: "column", gap: 0, pad: 0, childContext: { fontSize: 18, fontWeight: 600 } } },
  { className: "card-actions", tag: "CardActions", kind: { name: "Card actions", dir: "row", gap: 8, pad: [8, 16, 16, 16], align: "center" } },
  { className: "modal-box", kind: dialog({ gap: 12, pad: 24, radius: 16 }) },
  { className: "alert", tag: "Alert", kind: alert },
  { className: "navbar", kind: { name: "Navbar", dir: "row", gap: 12, pad: [8, 16, 8, 16], align: "center", minHeight: 64 } },
  { className: "menu", tag: "Menu", kind: menu },
  {
    className: "menu-title",
    kind: (_element, { theme }) => ({
      name: "Menu title",
      dir: "column",
      gap: 0,
      pad: [8, 12, 4, 12],
      childContext: { fontSize: 12, fontWeight: 600, color: theme.muted },
    }),
  },
  { className: "table", kind: table },
];

const TAG_KINDS: Record<string, ContainerKind> = {
  Paper: paper,
  Dialog: dialog({ gap: 0, pad: 0, radius: 8 }),
  dialog: dialog({ gap: 0, pad: 0, radius: 8 }),
  DialogTitle: { name: "Dialog title", dir: "column", gap: 4, pad: [20, 24, 8, 24], childContext: { fontSize: 20, fontWeight: 600 } },
  DialogContent: { name: "Dialog content", dir: "column", gap: 12, pad: [8, 24, 12, 24] },
  DialogActions: { name: "Dialog actions", dir: "row", gap: 8, pad: [8, 24, 20, 24], justify: "end", align: "center" },
  AlertTitle: { name: "Alert title", dir: "column", gap: 0, pad: 0, childContext: { fontWeight: 600 } },
  AppBar: (_element, { theme }) => ({
    name: "App bar",
    dir: "column",
    gap: 0,
    pad: 0,
    fill: theme.primary,
    radius: 0,
    childContext: { color: theme.onPrimary },
  }),
  Toolbar: { name: "Toolbar", dir: "row", gap: 8, pad: [12, 16, 12, 16], align: "center", minHeight: 64 },
  Container(_element, { screenWidth }) {
    const side = screenWidth < 600 ? 16 : 24;
    return { name: "Container", dir: "column", gap: 16, pad: [0, side, 0, side] };
  },
  Stack: { name: "Stack", dir: "column", gap: 8 },
  Box: { name: "Box", dir: "column", gap: 8 },
  Grid: { name: "Grid", dir: "column", gap: 16 },
  FormControl: { name: "Form control", dir: "column", gap: 8 },
  FormGroup: { name: "Form group", dir: "column", gap: 8 },
  RadioGroup: (element) => ({ name: "Radio group", dir: boolAttr(element, "row") ? "row" : "column", gap: 8, align: "start" }),
  List: { name: "List", dir: "column", gap: 0, component: "list" },
  ListItem: listItem,
  ListItemButton: listItem,
  ListItemIcon: { name: "Icon", dir: "row", gap: 0, pad: 0, align: "center", justify: "center" },
  ListItemAvatar: { name: "Avatar", dir: "row", gap: 0, pad: 0, align: "center" },
  MenuList: { name: "Menu list", dir: "column", gap: 0, pad: 0 },
  MenuItem: menuItem,
  TableContainer: { name: "Table container", dir: "column", gap: 0 },
  Table: table,
  table,
  TableBody: tableBody,
  tbody: tableBody,
  TableFooter: tableFooter,
  tfoot: tableFooter,
  TableCell: cell,
  td: cell,
  th: cell,
  Accordion: (_element, { theme }) => ({
    name: "Accordion",
    dir: "column",
    gap: 0,
    pad: 0,
    fill: theme.surface,
    border: { color: theme.border, width: 1 },
    radius: 4,
    shadow: null,
  }),
  AccordionSummary: accordionSummary,
  AccordionDetails: { name: "Accordion details", dir: "column", gap: 8, pad: [8, 16, 16, 16] },
  Breadcrumbs: { name: "Breadcrumbs", dir: "row", gap: 8, align: "center" },
  BottomNavigation: { name: "Bottom navigation", dir: "row", gap: 0, pad: [4, 8, 4, 8], align: "center", justify: "between", minHeight: 56 },
  BottomNavigationAction: (element, ctx) => ({
    name: nameFrom(elementText(element, ctx), "Action"),
    dir: "column",
    gap: 2,
    pad: [4, 8, 4, 8],
    align: "center",
  }),
  Stepper: { name: "Stepper", dir: "row", gap: 16, align: "start" },
  Step: { name: "Step", dir: "column", gap: 4 },
  Fieldset: fieldset,
  fieldset,
  form: { name: "Form", dir: "column", gap: 16 },
  nav: { name: "Navigation", dir: "row", gap: 16, align: "center" },
  ul: list,
  ol: list,
  li: (element, ctx) => ({ name: nameFrom(elementText(element, ctx), "Item"), dir: "column", gap: 4 }),
  section: part,
  main: part,
  article: part,
  aside: part,
  header: edge,
  footer: edge,
};

/** How a container that is known by its class or tag is drawn; null for any other element. */
export function containerKindOf(element: JsxElement, ctx: RenderContext): ContainerOptions | null {
  const classes = classListOf(element, ctx);
  const named = NAMED_KINDS.find(({ className, tag }) => tag === element.tag || classes.includes(className));
  const kind = named?.kind ?? (Object.hasOwn(TAG_KINDS, element.tag) ? TAG_KINDS[element.tag] : null);
  return typeof kind === "function" ? kind(element, ctx) : kind;
}
