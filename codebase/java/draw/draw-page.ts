// Draws a page as one phone screen.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { humanize } from "../../../src/core/jsonforms/schema.ts";
import type { PageResult } from "../widgets.ts";
import { drawWidget } from "./draw-widgets.ts";
import { WidgetLayout } from "./measure.ts";
import { type AppLook, COLORS, icon, picture, text } from "./shapes.ts";

const TITLE_BAR = 64;

function drawTitleBar(result: PageResult, title: string, look: AppLook): DesignNode {
  const { w } = look.screen;
  const children: DesignNode[] = [];
  if (result.canGoBack) children.push(icon("ArrowBack", { x: 24, y: (TITLE_BAR - 24) / 2, w: 24, h: 24 }, COLORS.barInk));
  const shown = result.actions.filter((action) => action.visible);
  const hasMenu = shown.some((action) => action.isInMenu) || (look.hasMenu && result.canGoBack);
  let right = w - 8;
  if (hasMenu) {
    right -= 40;
    children.push(icon("MoreVert", { x: right + 10, y: (TITLE_BAR - 24) / 2, w: 24, h: 24 }, COLORS.barInk));
  }
  for (const action of shown.filter((entry) => !entry.isInMenu).slice(0, 3)) {
    right -= 48;
    const box = { x: right + 6, y: (TITLE_BAR - 36) / 2, w: 36, h: 36 };
    children.push({ ...picture(humanize(action.title || action.id.split(".").pop()!), box, action.picture, look), opacity: action.enabled ? 1 : 0.6 });
  }
  const x = result.canGoBack ? 80 : 16;
  children.push(text(title, { x, y: 19, w: Math.max(40, right - x - 8), h: 26 }, { textColor: COLORS.barInk, fontSize: 20, fontWeight: 500 }));
  return createNode("frame", { name: "Title bar", x: 0, y: 0, w, h: TITLE_BAR, fill: look.bar, radius: 0, resize: { x: "stretch", y: "top" }, children });
}

/** One phone screen: the title bar and the page below it, as tall as its content needs. */
export function drawPage(result: PageResult, name: string, look: AppLook): DesignNode {
  const layout = new WidgetLayout();
  const { screen } = look;
  const top = result.isPopup ? 0 : TITLE_BAR;
  const natural = layout.arrange(result.root, screen.w, null).size.h;
  const body = Math.max(screen.h - top, Math.ceil(natural));
  const { boxes } = layout.arrange(result.root, screen.w, body);
  const content = [...boxes].flatMap(([child, box]) => drawWidget(child, { ...box, y: box.y + top }, { look, layout }) ?? []);
  const title = result.title || humanize(name.replace(/Page(Impl)?$/, ""));
  const background = result.isPopup ? COLORS.shade : (result.root.background ?? COLORS.page);
  return createNode("frame", {
    name,
    w: screen.w,
    h: top + body,
    fill: background,
    radius: 0,
    children: result.isPopup ? content : [drawTitleBar(result, title, look), ...content],
  });
}
