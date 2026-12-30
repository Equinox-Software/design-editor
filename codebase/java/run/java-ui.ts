// Runs the code that builds an SWT, RAP or Tabris page and records the widgets
// it creates. Only the user interface matters here: business objects, services
// and everything outside the sources stay unknown values, and a page is drawn
// as far as its code can be read.

import type { Expr, Stmt } from "../parse/syntax.ts";
import { createWidget, type PageResult, PHONE, type ScreenSize, type Widget } from "../widgets.ts";
import { JavaClasses } from "./classes.ts";
import { evaluate } from "./expressions.ts";
import { type Machine, PageRun, type WidgetHost } from "./machine.ts";
import { callLambda, callMethod } from "./method-calls.ts";
import { construct } from "./objects.ts";
import { linkedPages } from "./page-links.ts";
import type { JavaSources } from "./sources.ts";
import { runStatements } from "./statements.ts";
import { type ClassInfo, Obj, type Scope, type Signal, Unknown, type Value } from "./values.ts";

export class JavaUi implements Machine {
  readonly classes: JavaClasses;
  readonly host: WidgetHost;
  readonly singletons: Machine["singletons"] = new Map();
  readonly bundles: Machine["bundles"] = new Map();
  page = new PageRun();

  /** `sizeOf` is the size a widget asks for when nothing limits it. */
  constructor(
    readonly sources: JavaSources,
    readonly screen: ScreenSize = PHONE,
    sizeOf: (widget: Widget) => ScreenSize = () => screen,
  ) {
    this.classes = new JavaClasses(sources);
    this.host = {
      screen,
      sizeOf,
      withSize: (picture) => (picture.file ? { ...picture, size: sources.pictureSize(picture.file.path, picture.file.loader) } : picture),
      addResizer: (listener) => this.page.resizers.push(listener),
      linkedPages: (listener) => linkedPages(this.classes, sources, listener),
    };
  }

  eval(expr: Expr, scope: Scope): Value {
    return evaluate(this, expr, scope);
  }

  run(body: Stmt[], scope: Scope): Signal {
    return runStatements(this, body, scope);
  }

  isPage(name: string): boolean {
    return this.classes.isPage(name);
  }

  /** Builds the page a class describes. */
  build(name: string): PageResult {
    const cls = this.classes.byName(name);
    if (!cls) throw new Error(`${name} was not found`);
    this.page = new PageRun();
    return this.classes.widgetKind(cls) ? this.buildPopup(cls) : this.buildPage(cls);
  }

  private buildPage(cls: ClassInfo): PageResult {
    const { page } = this;
    const root = createWidget("composite", "Page", null, 0);
    const parent: Value = { t: "widget", widget: root };
    const object = new Obj(cls);
    const isNested = this.classes.findMethod(cls, "createPageContent", 2) !== null;
    page.build(() => {
      construct(this, object, cls, []);
      if (isNested) object.fields.set("pageParent", parent);
      callMethod(this, object, isNested ? "createPageContent" : "createContent", [parent, new Unknown("data")]);
      this.resize();
      callMethod(this, object, "activatePage", []);
    });
    return { title: page.title, root, isPopup: false, canGoBack: page.canGoBack, actions: page.titleBar.actions, skipped: page.skipped };
  }

  /** A shell builds itself in its constructor. */
  private buildPopup(cls: ClassInfo): PageResult {
    const { page } = this;
    const popup = new Obj(cls);
    const params = cls.decl.constructors[0]?.params ?? [];
    page.build(() => {
      const args = params.map((param) => new Unknown(param.name));
      construct(this, popup, cls, args);
      this.resize();
    });
    if (!popup.widget) throw new Error(`${cls.decl.name} shows nothing`);
    return { title: "", root: popup.widget, isPopup: true, canGoBack: false, actions: [], skipped: page.skipped };
  }

  /** Tells the page its size, which it may adapt to. */
  private resize(): void {
    for (const resizer of this.page.resizers) this.page.attempt(() => callLambda(this, resizer, [new Unknown("event")]));
  }
}
