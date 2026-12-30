// The values Java page code computes with. What only the run time knows is an
// Unknown, which carries the name it came from.

import { humanize } from "../../../src/core/jsonforms/schema.ts";
import type { ClassDecl, Expr, JavaFile, Stmt } from "../parse/syntax.ts";
import type { GridData, GridLayout, PageAction, Picture, Widget } from "../widgets.ts";

export class Unknown {
  constructor(readonly label: string) {}
}

export interface ClassInfo {
  decl: ClassDecl;
  file: JavaFile;
  outer: ClassInfo | null;
  statics: Map<string, Value> | null;
}

export class Obj {
  readonly fields = new Map<string, Value>();
  widget: Widget | null = null;
  constructor(
    readonly cls: ClassInfo,
    /** Set for enum constants. */
    readonly constant: string | null = null,
    readonly scope: Scope | null = null,
  ) {}
}

export class ClassRef {
  constructor(
    readonly name: string,
    readonly info: ClassInfo | null,
  ) {}
}

export class Lambda {
  constructor(
    readonly params: string[],
    readonly body: Expr | Stmt[],
    readonly scope: Scope,
    readonly method: string | null = null,
  ) {}
}

export class Bundle {
  constructor(readonly texts: Record<string, string>) {}
}

interface NativeWidget {
  t: "widget";
  widget: Widget;
}

export interface Color {
  t: "color";
  hex: string;
}

interface Font {
  t: "font";
  size: number;
  style: number;
}

/** A StringBuilder. */
export interface Builder {
  t: "builder";
  text: string;
}

/** What getSize, getBounds and the like return. */
interface Area {
  t: "area";
  w: number;
  h: number;
}

/** A field looked up by name through reflection. */
interface Member {
  t: "member";
  name: string;
}

export interface Factory {
  t: "factory";
  of: GridData | GridLayout;
}

export type Value =
  | string
  | number
  | boolean
  | null
  | undefined
  | Unknown
  | Obj
  | ClassRef
  | Lambda
  | Bundle
  | NativeWidget
  | Color
  | Font
  | Factory
  | Builder
  | Member
  | Area
  | Picture
  | PageAction
  | GridData
  | GridLayout
  | Value[];

export class Scope {
  readonly names = new Map<string, Value>();
  constructor(
    readonly self: Obj | null,
    readonly cls: ClassInfo,
    readonly parent: Scope | null = null,
  ) {}

  owner(name: string): Scope | null {
    return this.names.has(name) ? this : (this.parent?.owner(name) ?? null);
  }
}

export type Signal = { k: "break" | "continue" | "throw" } | { k: "return"; value: Value } | null;

export class LimitReached extends Error {}

export const isTagged = <T extends string>(value: Value, tag: T): value is Extract<Value, { t: T }> =>
  typeof value === "object" && value !== null && "t" in value && value.t === tag;

export function widgetOf(value: Value): Widget | null {
  if (value instanceof Obj) return value.widget;
  return isTagged(value, "widget") ? value.widget : null;
}

export function nameWidget(value: Value, name: string): void {
  const widget = widgetOf(value);
  if (widget && !widget.name && widget.parent) widget.name = name;
}

/** "getArticleId" → "Article id". */
export const readable = (label: string): string => humanize(label.replace(/^(get|is|has|create|to)(?=[A-Z])/, ""));

/** The text a value shows on the page. */
export function shown(value: Value): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Unknown) return readable(value.label);
  if (value instanceof Obj) return value.constant ?? readable(value.cls.decl.name);
  if (isTagged(value, "builder")) return value.text;
  return typeof value === "object" ? "" : String(value);
}

/** What stands for a value inside a longer text. */
export const shownInText = (value: Value): string => (value instanceof Unknown ? "…" : shown(value));
