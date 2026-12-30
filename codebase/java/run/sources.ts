// What the interpreter reads of a codebase.

import type { JavaFile } from "../parse/syntax.ts";

export interface JavaSources {
  /** Language of the texts and numbers. */
  readonly language: string;
  /** The file that declares a fully qualified top-level class. */
  load(name: string): JavaFile | null;
  /** The texts of a resource bundle, by its Java name. */
  messages(bundle: string): Record<string, string> | null;
  /** The page class registered under an id, given the name of the constant that holds the id. */
  pageOf(constant: string): string | null;
  pictureSize(path: string, loader: string): { w: number; h: number } | null;
}
