// The syntax tree of a Java file. Types are only kept as names.

export type Expr =
  | { k: "lit"; value: string | number | boolean | null }
  | { k: "name"; name: string }
  | { k: "this" }
  | { k: "super" }
  | { k: "field"; target: Expr; name: string }
  | { k: "call"; target: Expr | null; name: string; args: Expr[] }
  | { k: "new"; type: string; args: Expr[]; body: ClassDecl | null }
  | { k: "array"; items: Expr[] }
  | { k: "index"; target: Expr; index: Expr }
  | { k: "assign"; op: string; target: Expr; value: Expr }
  | { k: "binary"; op: string; left: Expr; right: Expr }
  | { k: "unary"; op: string; value: Expr; postfix?: boolean }
  | { k: "cond"; test: Expr; yes: Expr; no: Expr }
  | { k: "lambda"; params: string[]; body: Expr | Stmt[] }
  | { k: "ref"; target: Expr; name: string }
  | { k: "class"; type: string }
  | { k: "instanceof"; value: Expr; type: string }
  | { k: "switch"; value: Expr; cases: SwitchCase[] };

export interface SwitchCase {
  /** Null is the default case. */
  labels: Expr[] | null;
  body: Stmt[];
  arrow: boolean;
}

export type Stmt =
  | { k: "expr"; expr: Expr }
  | { k: "var"; type: string; name: string; init: Expr | null }
  | { k: "block"; body: Stmt[] }
  | { k: "if"; test: Expr; yes: Stmt[]; no: Stmt[] | null }
  | { k: "for"; init: Stmt[]; test: Expr | null; step: Expr[]; body: Stmt[] }
  | { k: "each"; name: string; list: Expr; body: Stmt[] }
  | { k: "while"; test: Expr; body: Stmt[] }
  | { k: "return"; value: Expr | null }
  | { k: "break" }
  | { k: "continue" }
  | { k: "throw" }
  | { k: "try"; body: Stmt[]; last: Stmt[] };

export interface Param {
  type: string;
  name: string;
  varargs: boolean;
}

export interface MethodDecl {
  name: string;
  isStatic: boolean;
  params: Param[];
  /** Null for abstract and interface methods. */
  body: Stmt[] | null;
}

export interface FieldDecl {
  name: string;
  type: string;
  isStatic: boolean;
  init: Expr | null;
}

export interface EnumConstant {
  name: string;
  args: Expr[];
}

export interface ClassDecl {
  name: string;
  kind: "class" | "interface" | "enum" | "record";
  isAbstract: boolean;
  /** Simple name of the superclass, without type arguments. */
  parent: string | null;
  interfaces: string[];
  fields: FieldDecl[];
  methods: MethodDecl[];
  constructors: MethodDecl[];
  classes: ClassDecl[];
  constants: EnumConstant[];
}

export interface JavaFile {
  package: string;
  /** Simple name to fully qualified name. */
  imports: Map<string, string>;
  wildcards: string[];
  classes: ClassDecl[];
}

export function emptyClass(name: string, kind: ClassDecl["kind"], isAbstract: boolean): ClassDecl {
  return { name, kind, isAbstract, parent: null, interfaces: [], fields: [], methods: [], constructors: [], classes: [], constants: [] };
}

/** The last part of a name or a chain of them; empty for anything else. */
export const lastName = (expr: Expr): string => (expr.k === "name" || expr.k === "field" ? expr.name : "");

/** Whether a branch only leaves the method, the loop or the program. */
export function leaves(body: Stmt[]): boolean {
  const last = body.at(-1);
  if (last?.k === "block") return leaves(last.body);
  return last !== undefined && ["return", "throw", "break", "continue"].includes(last.k) && (body.length === 1 || last.k === "throw");
}
