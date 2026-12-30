// Containers that add something of their own around or between their children.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { boolAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import type { JsxChild, JsxElement, JsxValue } from "../jsx/tree.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { cleanInline, elementText, stringAttrText } from "../texts.ts";
import { renderContainer } from "./container.ts";
import { makeText } from "./text.ts";

/** An attribute shown as a text of its own. */
function makeValueElement(value: JsxValue | undefined, variant: string, color?: string, extraSx?: string): JsxChild | null {
  if (!value) return null;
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

export function renderCardHeader(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const title = element.attrs.title;
  const subheader = element.attrs.subheader;
  const hasContent = element.children.some((child) => !(child.kind === "text" && cleanInline(child.value) === ""));
  const titles = [makeValueElement(title, "h6", "text.primary", "{ fontSize: 18 }"), makeValueElement(subheader, "body2", "text.secondary")];
  const left = hasContent ? element.children : titles.flatMap((child) => child ?? []);
  const rowChildren: JsxChild[] = [];
  if (left.length > 0) rowChildren.push(makeBoxElement(left, '{ flex: 1, display: "flex", flexDirection: "column", gap: 0.5 }'));
  const action = element.attrs.action;
  if (action?.kind === "jsx") rowChildren.push(action.node);
  if (rowChildren.length === 0) rowChildren.push(...element.children);
  return renderContainer(element, width, ctx, { name: "Card header", dir: "row", gap: 12, pad: [16, 16, 0, 16], align: "center", children: rowChildren });
}

export function renderListItemText(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const { primary, secondary } = element.attrs;
  const texts = [makeValueElement(primary, "body1"), makeValueElement(secondary, "body2", "text.secondary")].flatMap((child) => child ?? []);
  const children = texts.length > 0 ? texts : element.children;
  return renderContainer(element, width, ctx, { name: "List item text", dir: "column", gap: 2, pad: 0, children });
}

/** Adds a line along the bottom of a layer. */
function underline(node: DesignNode, ctx: RenderContext): DesignNode {
  node.children.push(createNode("rect", { name: "Divider", x: 0, y: Math.max(0, node.h - 1), w: node.w, h: 1, fill: ctx.theme.border, radius: 0 }));
  return node;
}

export function renderTableRow(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const fill = ctx.inTableHead ? ctx.theme.subtle : undefined;
  const node = renderContainer(element, width, ctx, { name: "Row", dir: "row", gap: 0, pad: 0, align: "start", fill });
  return node && underline(node, ctx);
}

export function renderTableHead(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const fill = ctx.inTableHead ? undefined : ctx.theme.subtle;
  return renderContainer(element, width, ctx, { name: "Table head", dir: "column", gap: 0, fill, childContext: { inTableHead: true } });
}

/** Whether a tab is the chosen one: it says so, its tabs name it, or it is the first. */
function isSelectedTab(element: JsxElement, ctx: RenderContext): boolean {
  const value = stringAttrText(element, ctx, "value");
  if (boolAttr(element, "selected")) return true;
  if (ctx.tabsValue !== undefined) return value === ctx.tabsValue;
  return ctx.tabCount?.seen === 0;
}

export function renderTab(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const name = (stringAttrText(element, ctx, "label") ?? elementText(element, ctx)) || "Tab";
  const isSelected = isSelectedTab(element, ctx);
  if (ctx.tabCount) ctx.tabCount.seen += 1;
  const w = Math.max(1, Math.round(width));
  const h = Math.round(style.height ?? 48);
  const text = makeText(name, Math.max(10, w - 16), 14, 600, isSelected ? ctx.theme.primary : ctx.theme.muted, "center");
  Object.assign(text, { x: 8, y: Math.round((h - text.h) / 2) });
  const indicator = createNode("rect", { name: "Indicator", x: 0, y: h - 2, w, h: 2, fill: ctx.theme.primary, radius: 1 });
  return createNode("frame", { name, x: 0, y: 0, w, h, fill: "none", radius: 0, component: "tab", children: isSelected ? [text, indicator] : [text] });
}

export function renderTabs(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const firstTab = element.children.find((child): child is JsxElement => child.kind === "element" && child.tag === "Tab");
  const tabsValue = stringAttrText(element, ctx, "value") ?? (firstTab && stringAttrText(firstTab, ctx, "value"));
  const childContext = { tabsValue, tabCount: { seen: 0 } };
  const node = renderContainer(element, width, ctx, { name: "Tabs", dir: "row", gap: 0, pad: 0, align: "stretch", justify: "start", childContext });
  return node && { ...underline(node, ctx), component: "tabs" };
}
