// Components as the libraries know them: what they say and which state they show, without places and colors.

import type { IconRef, NodeLink } from "../../core/design/model.ts";
import type { ColorFamily } from "./theme-colors.ts";

export type FieldType = "text" | "email" | "password" | "search" | "number" | "date" | "file" | "textarea" | "select" | "autocomplete";

export interface Item {
  text: string;
  icon?: IconRef;
  link?: NodeLink;
}

export type Widget =
  | { kind: "button"; label: string; icon?: IconRef; endIcon?: IconRef; look: "filled" | "outlined" | "plain"; family: ColorFamily | null; ink: string }
  | { kind: "icon-button"; label: string; icon: IconRef; look: "filled" | "outlined" | "plain"; family: ColorFamily | null; ink: string; isFloating: boolean }
  | { kind: "field"; type: FieldType; label?: string; placeholder?: string; value?: string; help?: string; icon?: IconRef; mark?: string; endIcon?: IconRef }
  | { kind: "choice"; type: "checkbox" | "radio" | "switch"; label?: string; isOn: boolean }
  | { kind: "slider"; value: number }
  | { kind: "rating"; value: number; most: number }
  | { kind: "link"; label: string }
  | { kind: "chip"; label: string; icon?: IconRef; look: "filled" | "outlined"; family: ColorFamily | null; ink: string }
  | { kind: "badge"; label: string; family: ColorFamily | null; ink: string }
  | { kind: "avatar"; label?: string; icon?: IconRef; image?: string }
  | { kind: "key"; label: string }
  | { kind: "tabs"; items: Item[]; active: number }
  | { kind: "bottom-nav"; items: Item[]; active: number }
  | { kind: "options"; items: Item[]; active: number | null }
  | { kind: "breadcrumbs"; items: Item[] }
  | { kind: "pagination"; count: number; page: number }
  | { kind: "stepper"; items: Item[]; active: number }
  | { kind: "menu"; items: Item[] }
  | { kind: "list"; items: Item[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "accordion"; items: Array<{ title: string; content: string; isOpen: boolean }> }
  | { kind: "stat"; title: string; value: string; note?: string }
  | { kind: "timeline"; items: Item[] }
  | { kind: "chat"; text: string }
  | { kind: "alert"; severity: "error" | "warning" | "success" | "info"; title?: string; text: string; icon?: IconRef }
  | { kind: "snackbar"; text: string; action?: string }
  | { kind: "progress"; value: number }
  | { kind: "progress-ring"; value: number; label?: string }
  | { kind: "spinner" }
  | { kind: "skeleton"; isRound: boolean }
  | { kind: "divider"; isVertical: boolean };

export type WidgetKind = Widget["kind"];
export type WidgetOf<Kind extends WidgetKind> = Extract<Widget, { kind: Kind }>;

const CONTROLS: ReadonlySet<WidgetKind> = new Set<WidgetKind>([
  "button",
  "icon-button",
  "field",
  "choice",
  "slider",
  "rating",
  "link",
  "tabs",
  "bottom-nav",
  "options",
  "breadcrumbs",
  "pagination",
  "menu",
  "accordion",
  "snackbar",
]);
/** Whether people use it, so that it cannot be part of a link or a button. */
export const isControl = ({ kind }: Widget): boolean => CONTROLS.has(kind);

const TAKES_WIDTH: ReadonlySet<WidgetKind> = new Set<WidgetKind>([
  "field",
  "slider",
  "tabs",
  "bottom-nav",
  "stepper",
  "menu",
  "list",
  "table",
  "accordion",
  "stat",
  "alert",
  "progress",
  "skeleton",
  "divider",
]);
/** Whether it is as wide as it is drawn; all others are as wide as their content. */
export const takesWidth = ({ kind }: Widget): boolean => TAKES_WIDTH.has(kind);
