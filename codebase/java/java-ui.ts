// Runs the code that builds an SWT, RAP or Tabris page and records the widgets
// it creates. Only the user interface matters here: business objects, services
// and everything outside the sources stay unknown values. Unknown conditions take the
// branch that shows something, loops over unknown lists run once, and a
// statement that fails is skipped, so a page is drawn as far as it can be read.

import { JavaClasses } from "./classes.ts";
import { libraryObject, listCall, staticCall } from "./library.ts";
import { linkedPages } from "./page-links.ts";
import { widgetCall, type WidgetHost } from "./widget-calls.ts";
import type { Expr, MethodDecl, Stmt } from "./parser.ts";
import {
  builderCall,
  configureAction,
  factoryCall,
  GRID_DATA_FIELDS,
  initial,
  leaves,
  nameWidget,
  numberCall,
  operate,
  setGridData,
  setLayout,
  shown,
  stringCall,
} from "./calls.ts";
import {
  ACTION_CALL,
  Bundle,
  type ClassInfo,
  ClassRef,
  type Color,
  createWidget,
  IMAGE_FILE,
  IMAGE_MAKER,
  IS_ANDROID,
  IS_APPLE,
  isTagged,
  type JavaSources,
  Lambda,
  LimitReached,
  Obj,
  OPAQUE,
  type PageAction,
  type PageResult,
  PHONE,
  PHONE_NAME,
  type Picture,
  readable,
  Scope,
  type ScreenSize,
  type Signal,
  SIZE_GETTER,
  SWT,
  SYSTEM_COLORS,
  Unknown,
  UNKNOWN_PICTURE,
  UNWRAPS,
  type Value,
  type Widget,
  widgetOf,
  WIDGETS,
} from "./widgets.ts";

// ------------------------------------------------------------ the interpreter

const MAX_STEPS = 250_000;
const MAX_DEPTH = 70;

export class JavaUi {
  private readonly classes: JavaClasses;
  private readonly host: WidgetHost;
  private steps = 0;
  private depth = 0;
  private skipped = 0;
  private title = "";
  /** Resize listeners, which adapt a page to the size of the device. */
  private resizers: Value[] = [];
  private readonly singletons = new Map<ClassInfo, Value>();

  private actions: PageAction[] = [];
  private canGoBack = true;
  /** The picture file read last, and how many were. */
  private loaded: { picture: Picture; count: number } = { picture: UNKNOWN_PICTURE, count: 0 };

  /** `sizeOf` is the size a widget asks for when nothing limits it. */
  constructor(
    private readonly sources: JavaSources,
    private readonly screen: ScreenSize = PHONE,
    sizeOf: (widget: Widget) => ScreenSize = () => screen,
  ) {
    this.classes = new JavaClasses(sources);
    this.host = {
      screen,
      sizeOf,
      withSize: (picture) => (picture.file ? { ...picture, size: sources.pictureSize(picture.file.path, picture.file.loader) } : picture),
      addResizer: (listener) => this.resizers.push(listener),
      linkedPages: (listener) => linkedPages(this.classes, sources, listener),
    };
  }

  isPage(name: string): boolean {
    return this.classes.isPage(name);
  }

  private statics(cls: ClassInfo): Map<string, Value> {
    if (cls.statics) return cls.statics;
    const values = (cls.statics = new Map<string, Value>());
    const scope = new Scope(null, cls);
    for (const constant of cls.decl.constants) values.set(constant.name, new Obj(cls, constant.name));
    for (const constant of cls.decl.constants) {
      const value = values.get(constant.name) as Obj;
      this.guard(() => {
        this.construct(
          value,
          cls,
          constant.args.map((arg) => this.eval(arg, scope)),
        );
        return undefined;
      });
    }
    for (const field of cls.decl.fields) {
      if (!field.isStatic) continue;
      const value = field.init ? this.guard(() => this.eval(field.init!, scope)) : undefined;
      values.set(field.name, value ?? new Unknown(field.name));
    }
    return values;
  }

  private readonly bundles = new Map<ClassInfo, Bundle | null>();
  /** The texts of a class that names a resource bundle. */
  private bundleOf(cls: ClassInfo): Bundle | null {
    let bundle = this.bundles.get(cls);
    if (bundle === undefined) {
      const name = this.staticValue(cls, "BUNDLE_NAME");
      this.bundles.set(cls, (bundle = typeof name === "string" ? new Bundle(this.sources.messages(name) ?? {}) : null));
    }
    return bundle;
  }

  private staticValue(cls: ClassInfo, name: string): Value {
    for (const owner of this.classes.lineage(cls).chain) {
      const values = this.statics(owner);
      if (values.has(name)) return values.get(name);
      for (const type of owner.decl.interfaces) {
        const face = this.classes.resolve(type, owner);
        if (face && this.statics(face).has(name)) return this.statics(face).get(name);
      }
    }
    return undefined;
  }

  // ---------------------------------------------------------- objects

  private instantiate(cls: ClassInfo, args: Value[], scope: Scope | null = null): Value {
    if (cls.decl.kind === "interface" || this.classes.lineage(cls).base === "Shell" || (!this.classes.widgetKind(cls) && OPAQUE.test(cls.decl.name)))
      return new Unknown(cls.decl.name);
    const object = new Obj(cls, null, scope);
    this.construct(object, cls, args);
    return object;
  }

  private construct(object: Obj, cls: ClassInfo, args: Value[]): void {
    const body = this.classes.pickOverload(cls.decl.constructors, args);
    const scope = new Scope(object, cls, object.scope);
    if (body) this.bind(scope, body, args);
    const [first, ...rest] = body?.body ?? [];
    const explicit =
      first?.k === "expr" && first.expr.k === "call" && first.expr.target === null && ["this", "super"].includes(first.expr.name) ? first.expr : null;
    if (explicit?.name === "this") {
      const others = cls.decl.constructors.filter((entry) => entry !== body);
      const values = explicit.args.map((arg) => this.eval(arg, scope));
      const target = this.classes.pickOverload(others, values);
      if (target) this.construct(object, { ...cls, decl: { ...cls.decl, constructors: [target, ...others.filter((entry) => entry !== target)] } }, values);
      this.run(rest, scope);
      return;
    }
    const own = cls.decl.fields.filter((field) => !field.isStatic);
    // A parent's constructor may call methods that already set them.
    for (const field of own) object.fields.set(field.name, initial(field));
    const parent = this.classes.parentOf(cls);
    const forParent = explicit ? explicit.args.map((arg) => this.eval(arg, scope)) : object.cls === cls && !body ? args : [];
    if (parent) this.construct(object, parent, forParent);
    else if (cls.decl.parent) this.constructNative(object, cls.decl.parent, forParent);
    for (const field of own)
      if (field.init)
        object.fields.set(
          field.name,
          this.guard(() => this.eval(field.init!, scope)),
        );
    this.run(explicit ? rest : (body?.body ?? []), scope);
  }

  private constructNative(object: Obj, base: string, args: Value[]): void {
    const kind = WIDGETS[base.slice(base.lastIndexOf(".") + 1)];
    if (!kind) return;
    const style = typeof args[1] === "number" ? args[1] : 0;
    object.widget = createWidget(kind, object.cls.decl.name, widgetOf(args[0]), style);
    object.widget.hasScrollbar = base.endsWith("ScrollingComposite") && (style & SWT.V_SCROLL) !== 0;
  }

  private bind(scope: Scope, method: MethodDecl, args: Value[]): void {
    method.params.forEach((param, index) => {
      const rest = param.varargs && !(args.length === method.params.length && Array.isArray(args[index]));
      scope.names.set(param.name, rest ? args.slice(index) : args[index]);
    });
  }

  private invoke(cls: ClassInfo, method: MethodDecl, self: Obj | null, args: Value[]): Value {
    if (this.depth >= MAX_DEPTH) return new Unknown(method.name);
    this.depth += 1;
    try {
      const scope = new Scope(self, cls, self?.scope ?? null);
      this.bind(scope, method, args);
      const before = this.loaded.count;
      const signal = this.run(method.body ?? [], scope);
      const value = signal?.k === "return" ? signal.value : undefined;
      // A picture painted over a file still looks most like that file.
      return value instanceof Unknown && this.loaded.count > before && IMAGE_MAKER.test(method.name) ? this.loaded.picture : value;
    } finally {
      this.depth -= 1;
    }
  }

  private callLambda(lambda: Value, args: Value[]): Value {
    if (lambda instanceof Obj) {
      const method = lambda.cls.decl.methods.find((entry) => entry.body && entry.params.length === args.length);
      return method ? this.invoke(lambda.cls, method, lambda, args) : new Unknown("");
    }
    if (!(lambda instanceof Lambda)) return new Unknown("");
    const scope = new Scope(lambda.scope.self, lambda.scope.cls, lambda.scope);
    if (lambda.method !== null) return this.call(this.eval(lambda.body as Expr, scope), lambda.method, args, scope);
    lambda.params.forEach((param, index) => scope.names.set(param, args[index]));
    if (!Array.isArray(lambda.body)) return this.eval(lambda.body, scope);
    const signal = this.run(lambda.body, scope);
    return signal?.k === "return" ? signal.value : undefined;
  }

  // ---------------------------------------------------------- statements

  private guard(work: () => Value): Value {
    try {
      return work();
    } catch (error) {
      if (error instanceof LimitReached) throw error;
      this.skipped += 1;
      return undefined;
    }
  }

  private run(body: Stmt[], scope: Scope): Signal {
    for (const statement of body) {
      let signal: Signal = null;
      try {
        signal = this.exec(statement, scope);
      } catch (error) {
        if (error instanceof LimitReached) throw error;
        this.skipped += 1;
      }
      if (signal) return signal;
    }
    return null;
  }

  /** True, false, or null when it depends on run-time data. */
  private test(expr: Expr, scope: Scope): boolean | null {
    const value = this.eval(expr, scope);
    return typeof value === "boolean" ? value : null;
  }

  private exec(statement: Stmt, scope: Scope): Signal {
    if ((this.steps += 1) > MAX_STEPS) throw new LimitReached();
    switch (statement.k) {
      case "expr":
        if (statement.expr.k === "switch") return this.switchCases(statement.expr, scope);
        this.eval(statement.expr, scope);
        return null;
      case "var": {
        const value = statement.init ? this.eval(statement.init, scope) : null;
        scope.names.set(statement.name, value);
        nameWidget(value, statement.name);
        return null;
      }
      case "block":
        return this.run(statement.body, new Scope(scope.self, scope.cls, scope));
      case "if": {
        const known = this.test(statement.test, scope);
        const yes = known ?? !leaves(statement.yes);
        return this.run(yes ? statement.yes : (statement.no ?? []), new Scope(scope.self, scope.cls, scope));
      }
      case "for": {
        const inner = new Scope(scope.self, scope.cls, scope);
        this.run(statement.init, inner);
        for (let count = 0; count < 60; count += 1) {
          const goes = statement.test ? this.test(statement.test, inner) : null;
          if (goes === false || (goes === null && count > 0)) return null;
          const signal = this.run(statement.body, new Scope(scope.self, scope.cls, inner));
          if (signal?.k === "break") return null;
          if (signal && signal.k !== "continue") return signal;
          for (const step of statement.step) this.eval(step, inner);
        }
        return null;
      }
      case "each": {
        const list = this.eval(statement.list, scope);
        const items = Array.isArray(list) ? list.slice(0, 60) : [new Unknown(statement.name)];
        for (const item of items) {
          const inner = new Scope(scope.self, scope.cls, scope);
          inner.names.set(statement.name, item);
          const signal = this.run(statement.body, inner);
          if (signal?.k === "break") return null;
          if (signal && signal.k !== "continue") return signal;
        }
        return null;
      }
      case "while": {
        for (let count = 0; count < 60; count += 1) {
          const goes = this.test(statement.test, scope);
          if (goes === false || (goes === null && count > 0)) return null;
          const signal = this.run(statement.body, new Scope(scope.self, scope.cls, scope));
          if (signal?.k === "break") return null;
          if (signal && signal.k !== "continue") return signal;
        }
        return null;
      }
      case "return":
        return { k: "return", value: statement.value ? this.eval(statement.value, scope) : undefined };
      case "try": {
        const signal = this.run(statement.body, new Scope(scope.self, scope.cls, scope));
        return this.run(statement.last, scope) ?? (signal?.k === "throw" ? null : signal);
      }
      default:
        return { k: statement.k };
    }
  }

  private switchCases(expr: Extract<Expr, { k: "switch" }>, scope: Scope): Signal {
    const value = this.eval(expr.value, scope);
    const matches = (label: Expr): boolean => {
      if (value instanceof Obj && label.k === "name") return value.constant === label.name;
      return !(value instanceof Unknown) && this.eval(label, scope) === value;
    };
    let start = expr.cases.findIndex((entry) => entry.labels?.some(matches));
    if (start < 0 && value instanceof Unknown)
      start = expr.cases.findIndex((entry) => entry.labels?.some((label) => label.k === "name" && PHONE_NAME.test(label.name)));
    if (start < 0 && value instanceof Unknown) start = expr.cases.findIndex((entry) => entry.body.length > 0 && !leaves(entry.body));
    if (start < 0) start = expr.cases.findIndex((entry) => entry.labels === null);
    if (start < 0) return null;
    const inner = new Scope(scope.self, scope.cls, scope);
    for (const entry of expr.cases.slice(start)) {
      const signal = this.run(entry.body, inner);
      if (signal?.k === "break") return null;
      if (signal) return signal;
      if (entry.arrow) return null;
    }
    return null;
  }

  // ---------------------------------------------------------- expressions

  private eval(expr: Expr, scope: Scope): Value {
    if ((this.steps += 1) > MAX_STEPS) throw new LimitReached();
    switch (expr.k) {
      case "lit":
        return expr.value;
      case "this":
        return scope.self;
      case "super":
        return scope.self;
      case "name":
        return this.lookup(expr.name, scope);
      case "field":
        return this.field(expr, scope);
      case "call":
        return this.evalCall(expr, scope);
      case "new":
        return this.create(expr, scope);
      case "array":
        return expr.items.map((item) => this.eval(item, scope));
      case "index": {
        const list = this.eval(expr.target, scope);
        const index = this.eval(expr.index, scope);
        return Array.isArray(list) && typeof index === "number" ? list[index] : new Unknown(list instanceof Unknown ? list.label : "");
      }
      case "assign":
        return this.assign(expr, scope);
      case "binary":
        return this.binary(expr, scope);
      case "unary": {
        const value = this.eval(expr.value, scope);
        if (expr.op === "!") return typeof value === "boolean" ? !value : new Unknown("");
        if (typeof value !== "number") return value;
        if (expr.op === "-") return -value;
        if (expr.op === "~") return ~value;
        if (expr.op === "+") return value;
        const next = value + (expr.op === "++" ? 1 : -1);
        this.store(expr.value, next, scope);
        return expr.postfix ? value : next;
      }
      case "cond": {
        const known = this.test(expr.test, scope);
        const empty = (part: Expr): boolean => part.k === "lit" && (part.value === null || part.value === "");
        return this.eval((known ?? !empty(expr.yes)) ? expr.yes : expr.no, scope);
      }
      case "lambda":
        return new Lambda(expr.params, expr.body, scope);
      case "ref":
        return new Lambda([], expr.target, scope, expr.name);
      case "class":
        return new ClassRef(expr.type, this.classes.resolve(expr.type, scope.cls));
      case "instanceof": {
        const value = this.eval(expr.value, scope);
        if (value === null) return false;
        if (!(value instanceof Obj)) return new Unknown("");
        const { chain, base } = this.classes.lineage(value.cls);
        const known = chain.some((cls) => cls.decl.name === expr.type || cls.decl.interfaces.includes(expr.type)) || base === expr.type;
        return known ? true : new Unknown("");
      }
      case "switch": {
        const signal = this.switchCases(expr, scope);
        return signal?.k === "return" ? signal.value : new Unknown("");
      }
    }
  }

  private lookup(name: string, scope: Scope): Value {
    const owner = scope.owner(name);
    if (owner) return owner.names.get(name);
    for (let at: Scope | null = scope; at; at = at.parent) if (at.self?.fields.has(name)) return at.self.fields.get(name);
    for (let cls: ClassInfo | null = scope.cls; cls; cls = cls.outer) {
      const value = this.staticValue(cls, name);
      if (value !== undefined) return value;
    }
    const imported = scope.cls.file.imports.get(name);
    if (/^[A-Z]/.test(name)) {
      const cls = this.classes.resolve(name, scope.cls);
      if (cls) return new ClassRef(name, cls);
      if (imported && /^[A-Z][A-Z0-9_]+$/.test(name)) {
        const from = this.classes.byName(imported.slice(0, imported.lastIndexOf(".")));
        const value = from ? this.staticValue(from, name) : undefined;
        if (value !== undefined) return value;
      }
      return new ClassRef(name, null);
    }
    return new Unknown(name);
  }

  private field(expr: Extract<Expr, { k: "field" }>, scope: Scope): Value {
    const target = this.eval(expr.target, scope);
    const { name } = expr;
    if (target instanceof ClassRef) {
      if (target.info) {
        const nested = this.classes.nested(target.info, name);
        if (nested) return new ClassRef(name, nested);
        const value = this.staticValue(target.info, name) ?? new Unknown(name);
        return value instanceof Unknown ? (this.bundleOf(target.info)?.texts[name] ?? value) : value;
      }
      if (target.name === "SWT") return SWT[name] ?? new Unknown(name);
      if (/^String(Utils)?$/.test(target.name)) return name === "SPACE" ? " " : "";
      if (/^(NumberUtils|Integer|BigDecimal|BigInteger|Long)$/.test(target.name))
        return name.includes("ZERO") ? 0 : name.includes("ONE") ? 1 : new Unknown(name);
      if (target.name === "Boolean") return name === "TRUE";
      return /^[A-Z][a-z]/.test(name) ? new ClassRef(name, null) : new Unknown(name);
    }
    if (target instanceof Bundle) return target.texts[name] ?? new Unknown(name);
    if (target instanceof Obj) return target.fields.has(name) ? target.fields.get(name) : new Unknown(name);
    if (Array.isArray(target)) return target.length;
    if (isTagged(target, "area")) return name === "x" || name === "width" ? target.w : target.h;
    if (isTagged(target, "gridData")) return GRID_DATA_FIELDS[name] ? (target[GRID_DATA_FIELDS[name]] as Value) : new Unknown(name);
    return new Unknown(name);
  }

  private assign(expr: Extract<Expr, { k: "assign" }>, scope: Scope): Value {
    let value = this.eval(expr.value, scope);
    if (expr.op !== "=") value = operate(expr.op.slice(0, -1), this.eval(expr.target, scope), value);
    this.store(expr.target, value, scope);
    return value;
  }

  private store(target: Expr, value: Value, scope: Scope): void {
    if (target.k === "name") {
      nameWidget(value, target.name);
      const owner = scope.owner(target.name);
      if (owner) {
        owner.names.set(target.name, value);
        return;
      }
      for (let at: Scope | null = scope; at; at = at.parent) {
        if (at.self?.fields.has(target.name)) {
          at.self.fields.set(target.name, value);
          return;
        }
      }
      for (const cls of this.classes.lineage(scope.cls).chain) if (this.statics(cls).has(target.name)) this.statics(cls).set(target.name, value);
    } else if (target.k === "field") {
      const object = this.eval(target.target, scope);
      nameWidget(value, target.name);
      if (object instanceof Obj) object.fields.set(target.name, value);
      else if (isTagged(object, "gridData")) setGridData(object, target.name, value);
      else if (isTagged(object, "layout")) setLayout(object, target.name, value);
      else if (object instanceof ClassRef && object.info) this.statics(object.info).set(target.name, value);
    } else if (target.k === "index") {
      const list = this.eval(target.target, scope);
      const index = this.eval(target.index, scope);
      if (Array.isArray(list) && typeof index === "number" && index < 1000) list[index] = value;
    }
  }

  private binary(expr: Extract<Expr, { k: "binary" }>, scope: Scope): Value {
    const left = this.eval(expr.left, scope);
    if (expr.op === "&&" || expr.op === "||") {
      const decides = expr.op === "||";
      if (left === decides) return decides;
      const right = this.eval(expr.right, scope);
      if (right === decides) return decides;
      return typeof left === "boolean" && typeof right === "boolean" ? right : new Unknown("");
    }
    return operate(expr.op, left, this.eval(expr.right, scope));
  }

  private create(expr: Extract<Expr, { k: "new" }>, scope: Scope): Value {
    const args = expr.args.map((arg) => this.eval(arg, scope));
    if (expr.body) {
      const cls: ClassInfo = { decl: expr.body, file: scope.cls.file, outer: scope.cls, statics: null };
      const base = this.classes.resolve(expr.type, scope.cls);
      if (!base || base.decl.kind === "interface") return this.widgetFor(expr.type, args) ?? new Obj(cls, null, scope);
      return this.instantiate(cls, args, scope);
    }
    const cls = this.classes.resolve(expr.type, scope.cls);
    if (cls) return this.instantiate(cls, args, cls.outer ? scope : null);
    return this.nativeNew(expr.type.slice(expr.type.lastIndexOf(".") + 1), args, scope.cls);
  }

  private widgetFor(type: string, args: Value[]): Value {
    const kind = WIDGETS[type];
    const parent = widgetOf(args[0]);
    return kind && parent ? { t: "widget", widget: createWidget(kind, type, parent, typeof args[1] === "number" ? args[1] : 0) } : null;
  }

  /** What a call outside the sources makes of the pictures, paths and colors it is given. */
  private pictureFrom(name: string, args: Value[], target: Value, cls: ClassInfo): Picture | null {
    const known = args.find((arg) => isTagged(arg, "picture"));
    if (known) return known as Picture;
    const path = args.find((arg): arg is string => typeof arg === "string" && IMAGE_FILE.test(arg));
    if (path !== undefined) {
      const loader = target instanceof ClassRef && target.info ? target.info : cls;
      const picture: Picture = { t: "picture", file: { path, loader: `${loader.file.package}.${loader.decl.name}` }, paint: null };
      picture.size = this.sources.pictureSize(path, picture.file!.loader);
      this.loaded = { picture, count: this.loaded.count + 1 };
      return picture;
    }
    const color = args.find((arg) => isTagged(arg, "color")) as Color | undefined;
    if (!color || !IMAGE_MAKER.test(name)) return null;
    const last = args.at(-1);
    const arc = typeof last === "number" ? last : last === true ? 22 : 0;
    return { t: "picture", file: null, paint: { color: color.hex, radius: arc / 2 } };
  }

  private nativeNew(type: string, args: Value[], cls: ClassInfo): Value {
    const widget = this.widgetFor(type, args);
    if (widget) return widget;
    return libraryObject(type, args) ?? this.pictureFrom(type, args, null, cls) ?? new Unknown(type);
  }

  // ---------------------------------------------------------- calls

  private evalCall(expr: Extract<Expr, { k: "call" }>, scope: Scope): Value {
    let args = expr.args.map((arg) => this.eval(arg, scope));
    // What depends on data starts out unselected and closed.
    if (/^set(Selected|Expanded|Checked)$/.test(expr.name)) args = args.map((arg) => (arg instanceof Unknown ? false : arg));
    if (/^configureBackNavigation/.test(expr.name) && args.some((arg) => arg instanceof Obj && /^NO_/.test(arg.constant ?? ""))) this.canGoBack = false;
    if (expr.target === null) {
      for (let at: Scope | null = scope; at; at = at.parent) {
        const found = this.classes.findMethod(at.self?.cls ?? at.cls, expr.name, args.length);
        if (found) return this.invoke(found.cls, this.classes.overload(found, args), at.self, args);
      }
      for (let cls = scope.cls.outer; cls; cls = cls.outer) {
        const found = this.classes.findMethod(cls, expr.name, args.length);
        if (found) return this.invoke(found.cls, this.classes.overload(found, args), null, args);
      }
      if (ACTION_CALL.test(expr.name)) return this.actionCall(expr.name, args);
      return scope.self ? this.nativeMember(scope.self, expr.name, args) : new Unknown(expr.name);
    }
    if (expr.target.k === "super" && scope.self) {
      const parent = this.classes.parentOf(scope.cls);
      const found = parent && this.classes.findMethod(parent, expr.name, args.length);
      return found ? this.invoke(found.cls, this.classes.overload(found, args), scope.self, args) : this.nativeMember(scope.self, expr.name, args);
    }
    if (IS_ANDROID.test(expr.name)) return true;
    if (IS_APPLE.test(expr.name)) return false;
    const target = this.eval(expr.target, scope);
    const value = this.call(target, expr.name, args, scope);
    return value instanceof Unknown ? (this.pictureFrom(expr.name, args, target, scope.cls) ?? value) : value;
  }

  private call(target: Value, name: string, args: Value[], scope: Scope): Value {
    const binding = this.bindText(target, name, args);
    if (binding) return binding;
    if (ACTION_CALL.test(name) && !(target instanceof Obj && this.classes.findMethod(target.cls, name, args.length))) return this.actionCall(name, args);
    if (isTagged(target, "action")) return configureAction(target, name, args);
    if (target instanceof ClassRef) return this.callStatic(target, name, args);
    if (target instanceof Obj) {
      const found = this.classes.findMethod(target.cls, name, args.length);
      if (found) return this.invoke(found.cls, this.classes.overload(found, args), target, args);
      return this.nativeMember(target, name, args);
    }
    const widget = widgetOf(target);
    if (widget) return widgetCall(widget, target, name, args, this.host);
    if (isTagged(target, "factory")) return factoryCall(target, name, args);
    if (isTagged(target, "font")) return target;
    if (target instanceof Bundle && typeof args[0] === "string") return target.texts[args[0]] ?? new Unknown(args[0]);
    if (isTagged(target, "builder")) return builderCall(target, name, args);
    if (isTagged(target, "member")) return args[0] instanceof Bundle ? (args[0].texts[target.name] ?? new Unknown(target.name)) : new Unknown(target.name);
    if (typeof target === "string") return stringCall(target, name, args);
    if (typeof target === "number") return numberCall(target, name, args);
    if (Array.isArray(target)) return listCall(target, name, args, (code, values) => this.callLambda(code, values));
    if (target instanceof Lambda) return this.callLambda(target, args);
    if (target instanceof Unknown) {
      if (name === "getSystemColor" && typeof args[0] === "number") return { t: "color", hex: SYSTEM_COLORS[args[0]] ?? "#000000" };
      if (name === "changeFont") return { t: "font", size: Number(args[1]) || 14, style: Number(args[2]) || 0 };
      if (/^(forEach|ifPresent)$/.test(name)) this.callLambda(args[0], [new Unknown(target.label)]);
      if (SIZE_GETTER.test(name)) return { t: "area", ...this.screen };
      if (UNWRAPS.test(name)) return target;
      if (name === "format" && target.label === "DecimalFormat" && typeof args[0] === "number")
        return args[0].toLocaleString(this.sources.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return new Unknown(name);
    }
    if (target === null || target === undefined) return new Unknown(name);
    void scope;
    return new Unknown(name);
  }

  /** The registry of title bar entries, which pages and the app share. */
  private actionCall(name: string, args: Value[]): Value {
    const [first, second] = args;
    if (isTagged(first, "action")) {
      if (name.startsWith("add")) this.actions = [...this.actions.filter((entry) => entry.id !== first.id), first];
      return undefined;
    }
    const id = shown(first);
    const action = this.actions.find((entry) => entry.id === id) ?? null;
    if (name.startsWith("remove")) this.actions = this.actions.filter((entry) => entry !== action);
    if (action && name === "setActionVisible" && typeof second === "boolean") action.visible = second;
    if (action && name === "setActionEnabled" && typeof second === "boolean") action.enabled = second;
    return name.startsWith("get") ? action : undefined;
  }

  /** Data binding helpers: a widget and the value it will show. */
  private bindText(target: Value, name: string, args: Value[]): Value {
    const label = target instanceof ClassRef ? target.name : "";
    if (!/(Listener|Binding|Binder)$/.test(label) || !/^(create|bind)/.test(name)) return null;
    const widget = args.map(widgetOf).find(Boolean);
    const value = args.find((arg) => arg instanceof Unknown);
    if (!widget || !(value instanceof Unknown)) return null;
    if (!widget.text && ["label", "text"].includes(widget.kind)) {
      widget.text = readable(value.label);
      widget.dynamic = true;
    }
    return new Unknown(label);
  }

  private callStatic(target: ClassRef, name: string, args: Value[]): Value {
    if (name === "changeFont") return { t: "font", size: Number(args[1]) || 14, style: Number(args[2]) || 0 };
    if (/^get(Simple|Canonical)?Name$/.test(name) && args.length === 0) return target.name;
    if (target.info) {
      const bundle = name === "get" ? this.bundleOf(target.info) : null;
      if (bundle) return bundle;
      if (target.info.decl.kind === "enum" && name === "values")
        return [...this.statics(target.info).values()].filter((value) => value instanceof Obj && value.constant !== null);
      if (/^get(Declared)?Field$/.test(name) && typeof args[0] === "string") return { t: "member", name: args[0] };
      const found = this.classes.findMethod(target.info, name, args.length);
      const result = found ? this.invoke(found.cls, this.classes.overload(found, args), null, args) : new Unknown(name);
      return result instanceof Unknown && name.endsWith("Instance") ? (this.singleton(args[0]) ?? result) : result;
    }
    if (name.endsWith("Instance")) return this.singleton(args[0]) ?? new Unknown(target.name);
    return staticCall(target.name, name, args, (bundle) => this.sources.messages(bundle));
  }

  /** Holders of session-wide instances are given the class to create. */
  private singleton(type: Value): Value {
    if (!(type instanceof ClassRef) || !type.info) return null;
    if (!this.singletons.has(type.info)) this.singletons.set(type.info, this.instantiate(type.info, []));
    return this.singletons.get(type.info);
  }

  /** A method no source declares: of the page, of the widget, or of an enum constant. */
  private nativeMember(object: Obj, name: string, args: Value[]): Value {
    if (object.constant !== null) {
      if (name === "name" || name === "toString") return object.constant;
      if (name === "ordinal") return object.cls.decl.constants.findIndex((entry) => entry.name === object.constant);
    }
    if (name === "equals") return operate("==", object, args[0]);
    if (object.widget) return widgetCall(object.widget, object, name, args, this.host);
    if (name === "setTitle" && !(args[0] instanceof Unknown)) this.title = shown(args[0]);
    return new Unknown(name);
  }

  // ---------------------------------------------------------- entry point

  page(name: string): PageResult {
    const cls = this.classes.byName(name);
    if (!cls) throw new Error(`${name} was not found`);
    Object.assign(this, { steps: 0, depth: 0, skipped: 0, title: "", resizers: [], actions: [], canGoBack: true });
    if (this.classes.widgetKind(cls)) return this.popup(cls);
    const root = createWidget("composite", "Page", null, 0);
    const parent: Value = { t: "widget", widget: root };
    const page = new Obj(cls);
    try {
      this.construct(page, cls, []);
      if (this.classes.findMethod(cls, "createPageContent", 2)) {
        page.fields.set("pageParent", parent);
        this.call(page, "createPageContent", [parent, new Unknown("data")], new Scope(page, cls));
      } else this.call(page, "createContent", [parent, new Unknown("data")], new Scope(page, cls));
      for (const resizer of this.resizers) this.guard(() => this.callLambda(resizer, [new Unknown("event")]));
      this.call(page, "activatePage", [], new Scope(page, cls));
    } catch (error) {
      if (!(error instanceof LimitReached)) throw error;
      this.skipped += 1;
    }
    return { title: this.title, root, isPopup: false, canGoBack: this.canGoBack, actions: this.actions, skipped: this.skipped };
  }

  /** A shell builds itself in its constructor. */
  private popup(cls: ClassInfo): PageResult {
    const popup = new Obj(cls);
    const [first] = cls.decl.constructors;
    try {
      this.construct(
        popup,
        cls,
        (first?.params ?? []).map((param) => new Unknown(param.name)),
      );
      for (const resizer of this.resizers) this.guard(() => this.callLambda(resizer, [new Unknown("event")]));
    } catch (error) {
      if (!(error instanceof LimitReached)) throw error;
      this.skipped += 1;
    }
    if (!popup.widget) throw new Error(`${cls.decl.name} shows nothing`);
    return { title: "", root: popup.widget, isPopup: true, canGoBack: false, actions: [], skipped: this.skipped };
  }
}
