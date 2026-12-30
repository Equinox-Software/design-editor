// What is known at a place of the JSX tree, and reading attributes and texts there.

import type { Messages } from "../../src/core/format/i18n.ts";
import type { BoxShadow, DesignNode } from "../../src/core/design/model.ts";
import { humanize } from "../../src/core/jsonforms/schema.ts";
import type { JsxChild, JsxElement, JsxValue } from "./jsx-tree.ts";
import { readStaticTemplate, readStringLiteral } from "./jsx-text.ts";
import type { SourceFramework } from "./find.ts";

// ------------------------------------------------------------ theme and styles

export interface Theme {
  framework: SourceFramework;
  primary: string;
  secondary: string;
  onPrimary: string;
  background: string;
  surface: string;
  subtle: string;
  text: string;
  muted: string;
  border: string;
  error: string;
  warning: string;
  success: string;
  info: string;
  buttonRadius: number;
  cardRadius: number;
  fieldRadius: number;
  buttonHeight: number;
  fieldHeight: number;
  cardShadow: BoxShadow;
}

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

export function copyContext(ctx: RenderContext, changes: Partial<RenderContext>): RenderContext {
  return { ...ctx, ...changes };
}

/** What it takes to know a text. */
export type TextContext = Pick<RenderContext, "messages" | "values">;

export function valueToString(value: JsxValue | undefined, ctx: TextContext, fallbackIdent = true): string | undefined {
  if (!value) return undefined;
  switch (value.kind) {
    case "string":
      return value.value;
    case "number":
      return String(value.value);
    case "boolean":
      return value.value ? "true" : undefined;
    case "message":
      return messageText(value.key, value.defaultMessage, ctx);
    case "ident": {
      const resolved = ctx.values[value.name];
      if (resolved) {
        const text = valueToString(resolved, ctx, fallbackIdent);
        if (text !== undefined) return text;
      }
      if (!fallbackIdent || RESERVED_TEXT.has(value.name)) return undefined;
      return humanize(value.name);
    }
    case "jsx":
      return elementText(value.node, ctx);
    case "raw":
      return undefined;
  }
}

const RESERVED_TEXT = new Set([
  "children",
  "props",
  "state",
  "rest",
  "items",
  "data",
  "index",
  "key",
  "id",
  "ref",
  "event",
  "e",
  "loading",
  "error",
  "isLoading",
  "isOpen",
  "open",
  "closed",
  "disabled",
  "hidden",
  "visible",
  "value",
  "onClick",
  "onChange",
  "className",
  "style",
]);

function messageText(key: string, fallback: string | undefined, ctx: TextContext): string {
  if (ctx.messages[key] !== undefined) return ctx.messages[key];
  if (fallback !== undefined) return fallback;
  const tail = key.split(/[./:]/).pop() ?? key;
  return humanize(tail);
}

export function attrOf(element: JsxElement, ...names: string[]): JsxValue | undefined {
  for (const name of names) if (element.attrs[name] !== undefined) return element.attrs[name];
  return undefined;
}

export function stringAttr(element: JsxElement, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = element.attrs[name];
    if (!value) continue;
    if (value.kind === "string") return value.value;
    if (value.kind === "number") return String(value.value);
    if (value.kind === "message") return undefined;
    if (value.kind === "ident") return undefined;
    if (value.kind === "raw") return undefined;
  }
  return undefined;
}

export function stringAttrText(element: JsxElement, ctx: TextContext, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = element.attrs[name];
    if (!value) continue;
    const text = valueToString(value, ctx, false);
    if (text !== undefined) return text;
  }
  return undefined;
}

export function boolAttr(element: JsxElement, name: string): boolean {
  const value = element.attrs[name];
  if (!value) return false;
  if (value.kind === "boolean") return value.value;
  if (value.kind === "string") return value.value !== "false" && value.value !== "";
  if (value.kind === "number") return value.value !== 0;
  if (value.kind === "raw") return value.text.trim() !== "false" && value.text.trim() !== "0";
  return false;
}

export function primitiveRaw(raw: string): string | number | boolean | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  const string = readStringLiteral(text);
  if (string !== null) return string;
  const template = readStaticTemplate(text);
  if (template !== null) return template;
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return Number(text);
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^[A-Za-z_$][\w$]*$/.test(text)) return text;
  return undefined;
}

export function attrPrimitive(value: JsxValue | undefined): string | number | boolean | undefined {
  if (!value) return undefined;
  if (value.kind === "string" || value.kind === "number" || value.kind === "boolean") return value.value;
  if (value.kind === "raw") return primitiveRaw(value.text);
  return undefined;
}

// ------------------------------------------------------------ text and icons

const BR = "\u0001";

export function normalizeText(raw: string): string {
  const chunks = raw.split(BR).map((chunk) => chunk.replace(/\s+/g, " ").trim());
  return chunks.filter(Boolean).join("\n");
}

export function cleanInline(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function textParts(children: JsxChild[], ctx: TextContext): string {
  let out = "";
  for (const child of children) {
    if (child.kind === "text") out += child.value;
    else if (child.kind === "expr") {
      if (child.value.kind === "jsx") out += textParts(child.value.node.children, ctx);
      else {
        const text = valueToString(child.value, ctx, true);
        if (text !== undefined) out += text;
      }
    } else if (child.tag === "br") out += BR;
    else if (child.tag === "FormattedMessage") out += formattedMessageText(child, ctx);
    else if (iconNameFor(child)) continue;
    else out += textParts(child.children, ctx);
  }
  return out;
}

export function formattedMessageText(element: JsxElement, ctx: TextContext): string {
  const id = stringAttr(element, "id");
  const fallback = stringAttr(element, "defaultMessage");
  if (id) return messageText(id, fallback, ctx);
  if (fallback) return fallback;
  return normalizeText(textParts(element.children, ctx));
}

export function elementText(element: JsxElement, ctx: TextContext): string {
  if (element.tag === "FormattedMessage") return formattedMessageText(element, ctx);
  if (element.tag === "br") return "\n";
  if (iconNameFor(element)) return "";
  return normalizeText(textParts(element.children, ctx));
}

const RESERVED_COMPONENT_TAGS = new Set([
  "List",
  "Menu",
  "Link",
  "Image",
  "Avatar",
  "Alert",
  "Chip",
  "Tab",
  "Tabs",
  "Card",
  "Paper",
  "Button",
  "IconButton",
  "Fab",
  "Switch",
  "Checkbox",
  "Radio",
  "Slider",
  "Dialog",
  "Drawer",
  "AppBar",
  "Toolbar",
  "Badge",
  "Divider",
  "Skeleton",
  "TextField",
  "Select",
  "MenuItem",
  "ListItem",
  "ListItemText",
  "ListItemIcon",
  "ListItemAvatar",
  "FormControl",
  "FormControlLabel",
  "FormLabel",
  "InputLabel",
  "Grid",
  "Stack",
  "Box",
  "Container",
  "Table",
  "TableRow",
  "TableCell",
  "TableHead",
  "TableBody",
  "TableContainer",
  "Accordion",
  "AccordionSummary",
  "AccordionDetails",
  "CardHeader",
  "CardContent",
  "CardActions",
  "CardMedia",
  "LinearProgress",
  "CircularProgress",
  "Snackbar",
  "Tooltip",
  "Breadcrumbs",
  "BottomNavigation",
  "Stepper",
  "DialogTitle",
  "DialogContent",
  "DialogActions",
  "DialogContentText",
  "Typography",
  "AlertTitle",
  "Autocomplete",
  "NativeSelect",
  "OutlinedInput",
  "FilledInput",
  "Input",
  "InputBase",
  "TextareaAutosize",
  "FormattedMessage",
  "FormHelperText",
  "ListSubheader",
]);

const KNOWN_ICONS = new Set([
  "Search",
  "Menu",
  "Close",
  "Add",
  "Remove",
  "Edit",
  "Delete",
  "Save",
  "Settings",
  "Home",
  "Person",
  "AccountCircle",
  "ShoppingCart",
  "Favorite",
  "Star",
  "Check",
  "CheckCircle",
  "Error",
  "Warning",
  "Info",
  "ArrowBack",
  "ArrowForward",
  "ArrowDropDown",
  "ArrowDropUp",
  "ExpandMore",
  "ExpandLess",
  "MoreVert",
  "MoreHoriz",
  "Email",
  "Phone",
  "Lock",
  "Visibility",
  "VisibilityOff",
  "CalendarToday",
  "Image",
  "Notifications",
  "Dashboard",
  "List",
  "GridView",
  "FilterList",
  "Download",
  "Upload",
  "Share",
  "Refresh",
  "PlayArrow",
  "Pause",
  "Done",
  "Clear",
  "LocationOn",
  "Map",
  "Folder",
  "Description",
  "Build",
  "Logout",
  "Login",
  "Help",
  "Language",
  "DarkMode",
  "LightMode",
  "KeyboardArrowRight",
  "KeyboardArrowLeft",
  "KeyboardArrowDown",
  "KeyboardArrowUp",
  "ChevronRight",
  "ChevronLeft",
  "Send",
  "Print",
  "StarBorder",
  "FavoriteBorder",
  "DeleteOutline",
  "EditOutlined",
  "SearchOutlined",
  "AddCircle",
  "RemoveCircle",
  "Cancel",
  "Face",
  "Business",
  "School",
  "Work",
  "Event",
  "Schedule",
  "AccessTime",
  "AttachMoney",
  "CreditCard",
  "Receipt",
  "LocalShipping",
  "Inventory",
  "Category",
  "Label",
  "Tag",
  "Flag",
  "Bookmark",
  "Comment",
  "Chat",
  "Call",
  "VideoCall",
  "Mic",
  "AttachFile",
]);

export function iconNameFor(element: JsxElement): string | null {
  const tag = element.tag;
  if (!/^[A-Z]/.test(tag)) return null;
  const stripped = tag.replace(/(Outlined|Rounded|Sharp|TwoTone)$/, "");
  if (KNOWN_ICONS.has(stripped) && !RESERVED_COMPONENT_TAGS.has(stripped)) return stripped;
  if (stripped.endsWith("Icon") && stripped.length > 4) {
    const base = stripped.slice(0, -4);
    if (/^[A-Z]/.test(base)) return base;
  }
  if (tag === "$" || tag === "SvgIcon") return null;
  return null;
}
