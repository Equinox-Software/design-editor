// What is known at a place of the JSX tree.

import type { DesignNode } from "../../src/core/design/model.ts";
import type { Messages } from "../../src/core/format/i18n.ts";
import type { SourceFramework } from "./find.ts";
import type { JsxElement, JsxValue } from "./jsx/tree.ts";
import type { Theme } from "./theme.ts";

export interface RenderContext {
  messages: Messages;
  values: Record<string, JsxValue>;
  theme: Theme;
  framework: SourceFramework;
  color?: string;
  fontSize?: number;
  fontWeight?: number;
  align?: "left" | "center" | "right";
  inTableHead: boolean;
  tabsValue?: string;
  tabCount?: { seen: number };
  imageResolver?: (source: string) => string | null;
  screenWidth: number;
  depth: number;
  /** Draws one element of any kind; the parts that place children are given it here. */
  draw: (element: JsxElement, width: number, ctx: RenderContext) => DesignNode | null;
}

/** What it takes to know a text. */
export type TextContext = Pick<RenderContext, "messages" | "values">;
