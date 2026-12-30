// Draws a screen: picks for every element what it is and hands it to the right part.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import type { Messages } from "../../../src/core/format/i18n.ts";
import { humanize } from "../../../src/core/jsonforms/schema.ts";
import { attrPrimitive, stringAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import type { ReactScreen } from "../find.ts";
import { elementIconName } from "../icon-names.ts";
import type { JsxElement } from "../jsx/tree.ts";
import { emptyStyle } from "../style/box-style.ts";
import { boxStyleOf, classListOf } from "../style/element-style.ts";
import { stringAttrText } from "../texts.ts";
import { THEMES } from "../theme.ts";
import { renderAvatar, renderChip, renderDivider, renderImage, renderProgress, renderSkeleton, renderSpinner } from "./basics.ts";
import { hasButtonClass, isButtonLike, renderButton } from "./buttons.ts";
import { renderCardHeader, renderListItemText, renderTab, renderTableHead, renderTableRow, renderTabs } from "./composites.ts";
import { containerKindOf } from "./container-kinds.ts";
import { renderContainer } from "./container.ts";
import { fieldKindOf, renderField, renderLabelWrapper } from "./fields.ts";
import { layoutColumn } from "./lines.ts";
import { labelControlDescendant } from "./measure.ts";
import { iconNode, isTextTag, makeText, renderTextElement } from "./text.ts";
import { renderFormControlLabel, renderSlider, renderToggleElement, toggleKindOf } from "./toggles.ts";

interface ElementKind {
  is(element: JsxElement, classes: string[]): boolean;
  draw: RenderContext["draw"];
}

const tagged =
  (...tags: string[]): ElementKind["is"] =>
  ({ tag }) =>
    tags.includes(tag);
const taggedOrClassed =
  (tags: string[], className: string): ElementKind["is"] =>
  ({ tag }, classes) =>
    tags.includes(tag) || classes.includes(className);
const isInput = ({ tag }: JsxElement): boolean => tag === "input";

const isButton: ElementKind["is"] = (element, classes) => {
  if (isInput(element) && ["submit", "button", "reset"].includes(stringAttr(element, "type") ?? "")) return true;
  return isButtonLike(element, { classes }) || (isInput(element) && hasButtonClass({ classes }));
};

const isSlider: ElementKind["is"] = (element, classes) =>
  element.tag === "Slider" || (isInput(element) && (stringAttr(element, "type") === "range" || classes.includes("range")));

/** A daisyUI divider may have a text, but no elements. */
const isDivider: ElementKind["is"] = ({ tag, children }, classes) =>
  tag === "Divider" || tag === "hr" || (classes.includes("divider") && children.every((child) => child.kind !== "element"));

const drawMedia: ElementKind["draw"] = (element, width, ctx) => {
  const height = attrPrimitive(element.attrs.height);
  return renderImage(element, width, ctx, typeof height === "number" ? height : 140);
};

/** Everything that is not a plain container; the first kind that fits draws the element. */
const KINDS: ElementKind[] = [
  {
    is: ({ fragment, tag }) => fragment || tag === "",
    draw: (element, width, ctx) => renderContainer(element, width, ctx, { name: "Group", dir: "column", gap: 8 }),
  },
  {
    is: (element) => element.tag === "label" && labelControlDescendant(element) !== null,
    draw: (element, width, ctx) => renderLabelWrapper(element, labelControlDescendant(element)!, width, ctx),
  },
  { is: ({ tag }) => isTextTag(tag), draw: renderTextElement },
  { is: isButton, draw: renderButton },
  { is: (element) => fieldKindOf(element) !== null, draw: renderField },
  { is: (element) => toggleKindOf(element) !== null, draw: renderToggleElement },
  { is: isSlider, draw: renderSlider },
  { is: tagged("FormControlLabel"), draw: renderFormControlLabel },
  { is: taggedOrClassed(["Chip"], "badge"), draw: renderChip },
  { is: tagged("Avatar"), draw: renderAvatar },
  { is: tagged("CardMedia"), draw: drawMedia },
  { is: tagged("img"), draw: (element, width, ctx) => renderImage(element, width, ctx) },
  { is: taggedOrClassed(["LinearProgress", "progress"], "progress"), draw: renderProgress },
  { is: taggedOrClassed(["CircularProgress"], "loading"), draw: renderSpinner },
  { is: taggedOrClassed(["Skeleton"], "skeleton"), draw: renderSkeleton },
  { is: isDivider, draw: renderDivider },
  { is: taggedOrClassed(["Tabs"], "tabs"), draw: renderTabs },
  { is: taggedOrClassed(["Tab"], "tab"), draw: renderTab },
  { is: tagged("CardHeader"), draw: renderCardHeader },
  { is: tagged("ListItemText"), draw: renderListItemText },
  { is: tagged("TableRow", "tr"), draw: renderTableRow },
  { is: tagged("TableHead", "thead"), draw: renderTableHead },
];

/** Tags that only have a meaning inside a drawing, or none that shows. */
const INVISIBLE_TAGS = new Set(["svg", "path", "circle", "rect", "line", "polyline", "polygon", "g", "defs", "linearGradient", "style", "script", "template"]);

const MAX_DEPTH = 80;

function renderElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  if (ctx.depth > MAX_DEPTH) return null;
  const classes = classListOf(element, ctx);
  const kind = KINDS.find(({ is }) => is(element, classes));
  if (kind) return kind.draw(element, width, ctx);
  const container = containerKindOf(element, ctx);
  if (container) return renderContainer(element, width, ctx, container);
  const icon = elementIconName(element);
  if (icon) return renderIcon(element, icon, ctx);
  if (INVISIBLE_TAGS.has(element.tag)) return null;
  if (element.children.length === 0) return renderUnknown(element, width, ctx);
  return renderContainer(element, width, ctx, { name: humanize(element.tag), dir: "column", gap: 8 });
}

function renderIcon(element: JsxElement, icon: string, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const size = Math.max(12, Math.round(style.height ?? style.width ?? 24));
  return iconNode(humanize(icon), icon, size, style.color ?? ctx.color ?? ctx.theme.text);
}

/** A component of the app itself shows at least the text it is given. */
function renderUnknown(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  const label = stringAttrText(element, ctx, "label", "title", "text");
  if (style.hidden || !label) return null;
  return makeText(label, width, style.fontSize ?? 15, style.fontWeight ?? 400, style.color ?? ctx.color ?? ctx.theme.text, "left");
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
  const layout = layoutColumn(screen.tree, width, ctx, emptyStyle(), 12);
  for (const child of layout.children) {
    child.x += padding;
    child.y += padding;
  }
  return createNode("frame", {
    name: screen.name,
    x: 0,
    y: 0,
    w: size.w,
    h: Math.max(size.h, layout.height + padding * 2),
    fill: theme.background,
    radius: 0,
    children: layout.children,
  });
}
