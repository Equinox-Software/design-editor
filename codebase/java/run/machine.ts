// What the parts of the interpreter share: the sources they read, the state of
// the page that is built, and the way to run another piece of its code.

import type { Expr, Stmt } from "../parse/syntax.ts";
import { type Picture, type ScreenSize, UNKNOWN_PICTURE, type Widget } from "../widgets.ts";
import type { JavaClasses } from "./classes.ts";
import type { JavaSources } from "./sources.ts";
import { TitleBar } from "./title-bar.ts";
import type { Bundle, ClassInfo, Scope, Signal, Value } from "./values.ts";

const MAX_STEPS = 250_000;
const MAX_DEPTH = 70;

/** What a widget needs to know about the page it is on. */
export interface WidgetHost {
  screen: ScreenSize;
  /** The size a widget asks for when nothing limits it. */
  sizeOf(widget: Widget): ScreenSize;
  withSize(picture: Picture): Picture;
  /** Remembers code to run once the page has its size. */
  addResizer(listener: Value): void;
  linkedPages(listener: Value): string[];
}

export interface Machine {
  readonly sources: JavaSources;
  readonly classes: JavaClasses;
  readonly screen: ScreenSize;
  readonly host: WidgetHost;
  /** Objects there is one of in a session, by their class. */
  readonly singletons: Map<ClassInfo, Value>;
  /** The texts of the classes that name a resource bundle. */
  readonly bundles: Map<ClassInfo, Bundle | null>;
  readonly page: PageRun;
  eval(expr: Expr, scope: Scope): Value;
  run(body: Stmt[], scope: Scope): Signal;
}

class LimitReached extends Error {}

/** One page being built: what it says about itself, and how much work it took so far. */
export class PageRun {
  title = "";
  canGoBack = true;
  readonly titleBar = new TitleBar();
  /** Resize listeners, which adapt the page to the size of the device. */
  readonly resizers: Value[] = [];
  /** The picture file read last, and how many were. */
  loaded: { picture: Picture; count: number } = { picture: UNKNOWN_PICTURE, count: 0 };
  /** Statements that could not be run. */
  skipped = 0;
  private steps = 0;
  private depth = 0;

  /** Counts a step; code that never ends stops here. */
  step(): void {
    if ((this.steps += 1) > MAX_STEPS) throw new LimitReached();
  }

  /** Runs a piece of code that may fail, which only leaves out what it does. */
  attempt<T>(work: () => T): T | undefined {
    try {
      return work();
    } catch (error) {
      if (error instanceof LimitReached) throw error;
      this.skipped += 1;
      return undefined;
    }
  }

  /** Runs the code of a page as far as the limits allow. */
  build(work: () => void): void {
    try {
      work();
    } catch (error) {
      if (!(error instanceof LimitReached)) throw error;
      this.skipped += 1;
    }
  }

  /** Runs a method, unless too many are open already. */
  nested<T>(work: () => T, otherwise: () => T): T {
    if (this.depth >= MAX_DEPTH) return otherwise();
    this.depth += 1;
    try {
      return work();
    } finally {
      this.depth -= 1;
    }
  }
}
