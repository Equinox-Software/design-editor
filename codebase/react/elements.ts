// Draws a screen: picks for every element what it is and hands it to the right part.

import type { Messages } from "../../src/core/format/i18n.ts";
import { createNode, type DesignNode } from "../../src/core/design/model.ts";
import { humanize } from "../../src/core/jsonforms/schema.ts";
import type { JsxChild, JsxElement, JsxValue } from "./jsx-tree.ts";
import { renderAvatar, renderChip, renderDivider, renderImage, renderProgress, renderSkeleton, renderSpinner } from "./basics.ts";
import { backgroundTint, elementIconName, renderButton } from "./buttons.ts";
import { attrPrimitive, boolAttr, cleanInline, elementText, normalizeText, type RenderContext, stringAttr, stringAttrText, textParts } from "./context.ts";
import { fieldKindOf, renderField, renderFormControlLabel, renderSlider, renderToggleElement, toggleControl, toggleKindOf } from "./fields.ts";
import type { ReactScreen } from "./find.ts";
import { type ContainerOptions, layoutColumn, renderContainer } from "./layout.ts";
import { labelControlDescendant } from "./measure.ts";
import { boxStyleOf, classListOf, emptyStyle } from "./style.ts";
import { iconNode, isTextTag, makeText, renderTextElement } from "./text.ts";
import { resolveThemeColor, THEMES } from "./theme.ts";

// ------------------------------------------------------------ semantic parts

function makeValueElement(value: JsxValue, variant: string, color?: string, extraSx?: string): JsxChild | null {
  if (value.kind === "jsx") return value.node;
  if (value.kind === "raw" && !value.text.trim()) return null;
  const attrs: Record<string, JsxValue> = { variant: { kind: "string", value: variant } };
  if (color) attrs.color = { kind: "string", value: color };
  if (extraSx) attrs.sx = { kind: "raw", text: extraSx };
  return { kind: "element", tag: "Typography", fragment: false, attrs, children: [{ kind: "expr", value }] };
}

function makeBoxElement(children: JsxChild[], sx: string): JsxElement {
  return { kind: "element", tag: "Box", fragment: false, attrs: { sx: { kind: "raw", text: sx } }, children };
}

function renderLabelWrapper(element: JsxElement, control: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const text = normalizeText(textParts(element.children, ctx));
  const toggle = toggleKindOf(control);
  if (toggle) {
    const checked = boolAttr(control, "checked") || boolAttr(control, "defaultChecked");
    const box = toggleControl(toggle, checked, ctx, false);
    const labelNode = text ? makeText(text, Math.max(10, width - box.w - 8), 15, 400, style.color ?? ctx.color ?? ctx.theme.text, "left") : null;
    const rowHeight = Math.max(box.h, labelNode?.h ?? 0);
    const contentWidth = box.w + (labelNode ? 8 + labelNode.w : 0);
    const row = createNode("frame", {
      name: text || humanize(toggle),
      x: 0,
      y: 0,
      w: Math.min(width, Math.max(1, contentWidth)),
      h: rowHeight,
      fill: "none",
      radius: 0,
      component: toggle,
      children: [],
    });
    box.x = 0;
    box.y = Math.round((rowHeight - box.h) / 2);
    row.children.push(box);
    if (labelNode) {
      labelNode.x = box.w + 8;
      labelNode.y = Math.round((rowHeight - labelNode.h) / 2);
      row.children.push(labelNode);
    }
    if (style.opacity !== undefined) row.opacity = style.opacity;
    return row;
  }
  const field = renderField(control, width, ctx);
  if (!field) {
    if (!text) return null;
    return makeText(text, width, 14, 500, style.color ?? ctx.theme.text, "left");
  }
  if (!text) return field;
  const labelNode = makeText(text, width, 14, 500, style.color ?? ctx.theme.text, "left");
  const gap = 4;
  const node = createNode("frame", {
    name: text.slice(0, 40) || "Field",
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(width)),
    h: labelNode.h + gap + field.h,
    fill: style.fill ?? "none",
    radius: style.radius ?? 0,
    border: style.border ?? null,
    children: [],
  });
  labelNode.x = 0;
  labelNode.y = 0;
  field.x = 0;
  field.y = labelNode.h + gap;
  node.children.push(labelNode, field);
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderCardHeader(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const title = element.attrs.title;
  const subheader = element.attrs.subheader;
  const hasContent = element.children.some((child) => !(child.kind === "text" && cleanInline(child.value) === ""));
  const left: JsxChild[] = [];
  if (hasContent) left.push(...element.children);
  else {
    if (title) {
      const child = makeValueElement(title, "h6", "text.primary", "{ fontSize: 18 }");
      if (child) left.push(child);
    }
    if (subheader) {
      const child = makeValueElement(subheader, "body2", "text.secondary");
      if (child) left.push(child);
    }
  }
  const rowChildren: JsxChild[] = [];
  if (left.length > 0) rowChildren.push(makeBoxElement(left, '{ flex: 1, display: "flex", flexDirection: "column", gap: 0.5 }'));
  const action = element.attrs.action;
  if (action?.kind === "jsx") rowChildren.push(action.node);
  if (rowChildren.length === 0) rowChildren.push(...element.children);
  return renderContainer(element, width, ctx, { name: "Card header", dir: "row", gap: 12, pad: [16, 16, 0, 16], align: "center", children: rowChildren });
}

function renderListItemText(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const children: JsxChild[] = [];
  const primary = element.attrs.primary;
  if (primary) {
    const child = makeValueElement(primary, "body1");
    if (child) children.push(child);
  }
  const secondary = element.attrs.secondary;
  if (secondary) {
    const child = makeValueElement(secondary, "body2", "text.secondary");
    if (child) children.push(child);
  }
  if (children.length === 0) children.push(...element.children);
  return renderContainer(element, width, ctx, { name: "List item text", dir: "column", gap: 2, pad: 0, children });
}

function renderTableRow(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const node = renderContainer(element, width, ctx, {
    name: "Row",
    dir: "row",
    gap: 0,
    pad: 0,
    align: "start",
    fill: ctx.inTableHead ? ctx.theme.subtle : undefined,
  });
  if (!node) return null;
  node.children.push(createNode("rect", { name: "Divider", x: 0, y: Math.max(0, node.h - 1), w: node.w, h: 1, fill: ctx.theme.border, radius: 0 }));
  return node;
}

function renderTab(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
  const value = stringAttrText(element, ctx, "value");
  let selected = boolAttr(element, "selected");
  if (!selected && ctx.tabsValue !== undefined && value !== undefined) selected = value === ctx.tabsValue;
  if (!selected && ctx.tabsValue === undefined && ctx.tabCount) selected = ctx.tabCount.seen === 0;
  if (ctx.tabCount) ctx.tabCount.seen += 1;
  const w = Math.max(1, Math.round(width));
  const height = Math.round(style.height ?? 48);
  const textNode = makeText(label || "Tab", Math.max(10, w - 16), 14, 600, selected ? ctx.theme.primary : ctx.theme.muted, "center");
  textNode.x = 8;
  textNode.y = Math.round((height - textNode.h) / 2);
  const children: DesignNode[] = [textNode];
  if (selected) children.push(createNode("rect", { name: "Indicator", x: 0, y: height - 2, w, h: 2, fill: ctx.theme.primary, radius: 1 }));
  return createNode("frame", { name: label || "Tab", x: 0, y: 0, w, h: height, fill: "none", radius: 0, component: "tab", children });
}

function renderTabs(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const firstTab = element.children.find((child): child is JsxElement => child.kind === "element" && child.tag === "Tab");
  const tabsValue = stringAttrText(element, ctx, "value") ?? (firstTab ? stringAttrText(firstTab, ctx, "value") : undefined);
  const node = renderContainer(element, width, ctx, {
    name: "Tabs",
    dir: "row",
    gap: 0,
    pad: 0,
    align: "stretch",
    justify: "start",
    childContext: { tabsValue, tabCount: { seen: 0 } },
  });
  if (!node) return null;
  node.component = "tabs";
  node.children.push(createNode("rect", { name: "Divider", x: 0, y: Math.max(0, node.h - 1), w: node.w, h: 1, fill: ctx.theme.border, radius: 0 }));
  return node;
}

function alertOptions(element: JsxElement, ctx: RenderContext): ContainerOptions {
  const classes = classListOf(element, ctx);
  let severity = stringAttr(element, "severity");
  if (!severity) {
    if (classes.includes("alert-error")) severity = "error";
    else if (classes.includes("alert-warning")) severity = "warning";
    else if (classes.includes("alert-success")) severity = "success";
    else if (classes.includes("alert-info")) severity = "info";
    else severity = "info";
  }
  const color = resolveThemeColor(severity, ctx) ?? ctx.theme.info;
  return {
    name: "Alert",
    dir: "column",
    gap: 4,
    pad: [10, 16, 10, 16],
    fill: backgroundTint(color, 0.18),
    border: null,
    radius: 4,
    component: "alert",
    childContext: { color: ctx.theme.text },
  };
}

function semanticContainer(element: JsxElement, ctx: RenderContext): ContainerOptions | null {
  const tag = element.tag;
  const theme = ctx.theme;
  const classes = classListOf(element, ctx);
  const variant = stringAttr(element, "variant");
  if (classes.includes("card") || tag === "Card") {
    return {
      name: "Card",
      dir: "column",
      gap: 0,
      pad: 0,
      fill: theme.surface,
      radius: theme.cardRadius,
      shadow: variant === "outlined" ? null : theme.cardShadow,
      border: variant === "outlined" ? { color: theme.border, width: 1 } : null,
      component: "card",
    };
  }
  if (classes.includes("card-body") || tag === "CardContent") return { name: "Card content", dir: "column", gap: 12, pad: 16 };
  if (classes.includes("card-title")) return { name: "Card title", dir: "column", gap: 0, pad: 0, childContext: { fontSize: 18, fontWeight: 600 } };
  if (classes.includes("card-actions") || tag === "CardActions") return { name: "Card actions", dir: "row", gap: 8, pad: [8, 16, 16, 16], align: "center" };
  if (classes.includes("modal-box")) {
    return {
      name: "Dialog",
      dir: "column",
      gap: 12,
      pad: 24,
      fill: theme.surface,
      radius: 16,
      shadow: { x: 0, y: 8, blur: 24, spread: 0, color: "#00000029" },
      border: null,
      component: "dialog",
    };
  }
  if (classes.includes("alert") || tag === "Alert") return alertOptions(element, ctx);
  if (classes.includes("navbar")) return { name: "Navbar", dir: "row", gap: 12, pad: [8, 16, 8, 16], align: "center", minHeight: 64 };
  if (classes.includes("menu") || tag === "Menu") {
    const isMenu = tag === "Menu" || !["ul", "ol"].includes(tag);
    return isMenu
      ? { name: "Menu", dir: "column", gap: 0, pad: 8, fill: theme.surface, radius: theme.cardRadius, shadow: theme.cardShadow, component: "menu" }
      : { name: "Menu", dir: "column", gap: 4, pad: 0 };
  }
  if (classes.includes("menu-title"))
    return { name: "Menu title", dir: "column", gap: 0, pad: [8, 12, 4, 12], childContext: { fontSize: 12, fontWeight: 600, color: theme.muted } };
  if (classes.includes("table")) return { name: "Table", dir: "column", gap: 0, component: "table" };
  if (classes.includes("tabs")) {
    return null;
  }
  switch (tag) {
    case "Paper": {
      const elevation = attrPrimitive(element.attrs.elevation);
      const outlined = variant === "outlined";
      return {
        name: "Paper",
        dir: "column",
        gap: 8,
        pad: 16,
        fill: theme.surface,
        radius: theme.cardRadius,
        border: outlined ? { color: theme.border, width: 1 } : null,
        shadow: outlined || elevation === 0 ? null : theme.cardShadow,
      };
    }
    case "Dialog":
    case "dialog":
      return {
        name: "Dialog",
        dir: "column",
        gap: 0,
        pad: 0,
        fill: theme.surface,
        radius: 8,
        shadow: { x: 0, y: 8, blur: 24, spread: 0, color: "#00000029" },
        border: null,
        component: "dialog",
      };
    case "DialogTitle":
      return { name: "Dialog title", dir: "column", gap: 4, pad: [20, 24, 8, 24], childContext: { fontSize: 20, fontWeight: 600 } };
    case "DialogContent":
      return { name: "Dialog content", dir: "column", gap: 12, pad: [8, 24, 12, 24] };
    case "DialogActions":
      return { name: "Dialog actions", dir: "row", gap: 8, pad: [8, 24, 20, 24], justify: "end", align: "center" };
    case "AlertTitle":
      return { name: "Alert title", dir: "column", gap: 0, pad: 0, childContext: { fontWeight: 600 } };
    case "AppBar":
      return { name: "App bar", dir: "column", gap: 0, pad: 0, fill: theme.primary, radius: 0, childContext: { color: theme.onPrimary } };
    case "Toolbar":
      return { name: "Toolbar", dir: "row", gap: 8, pad: [12, 16, 12, 16], align: "center", minHeight: 64 };
    case "Container": {
      const side = ctx.screenWidth < 600 ? 16 : 24;
      return { name: "Container", dir: "column", gap: 16, pad: [0, side, 0, side] };
    }
    case "Stack":
      return { name: "Stack", dir: "column", gap: 8 };
    case "Box":
      return { name: "Box", dir: "column", gap: 8 };
    case "Grid":
      return { name: "Grid", dir: "column", gap: 16 };
    case "FormControl":
      return { name: "Form control", dir: "column", gap: 8 };
    case "FormGroup":
      return { name: "Form group", dir: "column", gap: 8 };
    case "RadioGroup":
      return { name: "Radio group", dir: boolAttr(element, "row") ? "row" : "column", gap: 8, align: "start" };
    case "List":
      return { name: "List", dir: "column", gap: 0, component: "list" };
    case "ListItem":
    case "ListItemButton": {
      const children = [...element.children];
      const action = element.attrs.secondaryAction;
      if (action?.kind === "jsx") children.push(action.node);
      let name = "";
      for (const child of element.children) if (child.kind === "text") name += child.value;
      name = name.trim() || (children[0] && children[0].kind === "element" ? elementText(children[0], ctx) : "") || "List item";
      return {
        name: name.slice(0, 40),
        dir: "row",
        gap: 12,
        pad: [8, 16, 8, 16],
        align: "center",
        minHeight: 48,
        fill: boolAttr(element, "selected") ? theme.subtle : undefined,
        children,
      };
    }
    case "ListItemIcon":
      return { name: "Icon", dir: "row", gap: 0, pad: 0, align: "center", justify: "center" };
    case "ListItemAvatar":
      return { name: "Avatar", dir: "row", gap: 0, pad: 0, align: "center" };
    case "MenuList":
      return { name: "Menu list", dir: "column", gap: 0, pad: 0 };
    case "MenuItem": {
      const children = [...element.children];
      const icon = element.attrs.startIcon;
      if (icon?.kind === "jsx") children.unshift(icon.node);
      return {
        name: (elementText(element, ctx) || "Menu item").slice(0, 40),
        dir: "row",
        gap: 8,
        pad: [8, 12, 8, 12],
        align: "center",
        minHeight: 40,
        fill: boolAttr(element, "selected") ? theme.subtle : undefined,
        children,
      };
    }
    case "TableContainer":
      return { name: "Table container", dir: "column", gap: 0 };
    case "Table":
    case "table":
      return { name: "Table", dir: "column", gap: 0, component: "table" };
    case "TableBody":
    case "tbody":
      return { name: "Table body", dir: "column", gap: 0 };
    case "TableFooter":
    case "tfoot":
      return { name: "Table footer", dir: "column", gap: 0 };
    case "TableCell":
    case "td":
    case "th":
      return {
        name: "Cell",
        dir: "column",
        gap: 4,
        pad: [10, 12, 10, 12],
        childContext: ctx.inTableHead || tag === "th" ? { fontWeight: 600 } : {},
      };
    case "Accordion":
      return { name: "Accordion", dir: "column", gap: 0, pad: 0, fill: theme.surface, border: { color: theme.border, width: 1 }, radius: 4, shadow: null };
    case "AccordionSummary": {
      const children: JsxChild[] = [...element.children, { kind: "element", tag: "ExpandMoreIcon", fragment: false, attrs: {}, children: [] }];
      return { name: "Accordion summary", dir: "row", gap: 8, pad: [8, 16, 8, 16], align: "center", minHeight: 48, children };
    }
    case "AccordionDetails":
      return { name: "Accordion details", dir: "column", gap: 8, pad: [8, 16, 16, 16] };
    case "Breadcrumbs":
      return { name: "Breadcrumbs", dir: "row", gap: 8, align: "center" };
    case "BottomNavigation":
      return { name: "Bottom navigation", dir: "row", gap: 0, pad: [4, 8, 4, 8], align: "center", justify: "between", minHeight: 56 };
    case "BottomNavigationAction":
      return { name: (elementText(element, ctx) || "Action").slice(0, 40), dir: "column", gap: 2, pad: [4, 8, 4, 8], align: "center" };
    case "Stepper":
      return { name: "Stepper", dir: "row", gap: 16, align: "start" };
    case "Step":
      return { name: "Step", dir: "column", gap: 4 };
    case "Fieldset":
    case "fieldset":
      return { name: "Fieldset", dir: "column", gap: 8, pad: 12, border: { color: theme.border, width: 1 }, radius: 4 };
    case "form":
      return { name: "Form", dir: "column", gap: 16 };
    case "nav":
      return { name: "Navigation", dir: "row", gap: 16, align: "center" };
    case "ul":
    case "ol":
      return { name: "List", dir: "column", gap: 6, pad: [0, 0, 0, 16] };
    case "li":
      return { name: (elementText(element, ctx) || "Item").slice(0, 40), dir: "column", gap: 4 };
    case "section":
    case "main":
    case "article":
    case "aside":
      return { name: humanize(tag), dir: "column", gap: 12 };
    case "header":
    case "footer":
      return { name: humanize(tag), dir: "column", gap: 8 };
    default:
      return null;
  }
}

// ------------------------------------------------------------ drawing

function renderElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  if (ctx.depth > 80) return null;
  const tag = element.tag;
  if (element.fragment || tag === "") return renderContainer(element, width, ctx, { name: "Group", dir: "column", gap: 8 });

  if (tag === "label") {
    const control = labelControlDescendant(element);
    if (control) return renderLabelWrapper(element, control, width, ctx);
  }
  if (isTextTag(tag)) return renderTextElement(element, width, ctx);

  const classes = classListOf(element, ctx);
  const buttonClass = classes.includes("btn") || classes.some((token) => token.startsWith("btn-"));
  const inputButton = tag === "input" && ["submit", "button", "reset"].includes(stringAttr(element, "type") ?? "");
  const isButton =
    ["Button", "LoadingButton", "IconButton", "Fab", "ToggleButton"].includes(tag) ||
    tag === "button" ||
    inputButton ||
    (buttonClass && ["a", "div", "span", "label", "input"].includes(tag));
  if (isButton) return renderButton(element, width, ctx);

  if (fieldKindOf(element) !== null) return renderField(element, width, ctx);
  if (toggleKindOf(element) !== null) return renderToggleElement(element, width, ctx);
  if (tag === "Slider" || (tag === "input" && (stringAttr(element, "type") === "range" || classes.includes("range")))) return renderSlider(element, width, ctx);
  if (tag === "FormControlLabel") return renderFormControlLabel(element, width, ctx);
  if (tag === "Chip" || classes.includes("badge")) return renderChip(element, width, ctx);
  if (tag === "Avatar") return renderAvatar(element, width, ctx);
  if (tag === "CardMedia")
    return renderImage(element, width, ctx, typeof attrPrimitive(element.attrs.height) === "number" ? (attrPrimitive(element.attrs.height) as number) : 140);
  if (tag === "img") return renderImage(element, width, ctx);
  if (tag === "LinearProgress" || tag === "progress" || classes.includes("progress")) return renderProgress(element, width, ctx);
  if (tag === "CircularProgress" || classes.includes("loading")) return renderSpinner(element, width, ctx);
  if (tag === "Skeleton" || classes.includes("skeleton")) return renderSkeleton(element, width, ctx);
  if (tag === "Divider" || tag === "hr" || (classes.includes("divider") && element.children.every((child) => child.kind !== "element")))
    return renderDivider(element, width, ctx);
  if (tag === "Tabs" || classes.includes("tabs")) return renderTabs(element, width, ctx);
  if (tag === "Tab" || classes.includes("tab")) return renderTab(element, width, ctx);
  if (tag === "CardHeader") return renderCardHeader(element, width, ctx);
  if (tag === "ListItemText") return renderListItemText(element, width, ctx);
  if (tag === "TableRow" || tag === "tr") return renderTableRow(element, width, ctx);
  if (tag === "TableHead" || tag === "thead")
    return renderContainer(element, width, ctx, {
      name: "Table head",
      dir: "column",
      gap: 0,
      fill: ctx.inTableHead ? undefined : ctx.theme.subtle,
      childContext: { inTableHead: true },
    });

  const semantic = semanticContainer(element, ctx);
  if (semantic) return renderContainer(element, width, ctx, semantic);

  const icon = elementIconName(element);
  if (icon) {
    const style = boxStyleOf(element, ctx);
    if (style.hidden) return null;
    const size = Math.max(12, Math.round(style.height ?? style.width ?? 24));
    const color = style.color ?? ctx.color ?? ctx.theme.text;
    return iconNode(humanize(icon), icon, size, color);
  }

  if (["svg", "path", "circle", "rect", "line", "polyline", "polygon", "g", "defs", "linearGradient", "style", "script", "template"].includes(tag)) return null;

  if (element.children.length === 0) {
    const style = boxStyleOf(element, ctx);
    if (style.hidden) return null;
    const label = stringAttrText(element, ctx, "label", "title", "text");
    if (label) return makeText(label, width, style.fontSize ?? 15, style.fontWeight ?? 400, style.color ?? ctx.color ?? ctx.theme.text, "left");
    return null;
  }
  return renderContainer(element, width, ctx, { name: element.tag ? humanize(element.tag) : "Group", dir: "column", gap: 8 });
}

export function drawReactScreen(
  screen: ReactScreen,
  messages: Messages,
  size: { w: number; h: number },
  imageResolver?: (source: string) => string | null,
): DesignNode {
  const theme = THEMES[screen.framework];
  const ctx: RenderContext = {
    messages,
    values: screen.values,
    theme,
    framework: screen.framework,
    inTableHead: false,
    imageResolver,
    screenWidth: size.w,
    depth: 0,
    draw: renderElement,
  };
  const padding = size.w <= 480 ? 16 : 32;
  const width = Math.max(120, size.w - padding * 2);
  const layout = layoutColumn(screen.tree, width, ctx, { ...emptyStyle(), gap: 12 }, 12);
  const root = createNode("frame", {
    name: screen.name,
    x: 0,
    y: 0,
    w: size.w,
    h: Math.max(size.h, layout.height + padding * 2),
    fill: theme.background,
    radius: 0,
    children: [],
  });
  for (const child of layout.children) {
    child.x += padding;
    child.y += padding;
    root.children.push(child);
  }
  return root;
}
