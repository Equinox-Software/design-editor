// What is known of a screen before it is drawn.

export interface CodeScreen {
  /** Stable within the codebase: class name, ui schema path, or file#Component. */
  id: string;
  name: string;
  module: string;
  kind: "page" | "form" | "react";
  /** Path of the source file, relative to the codebase. */
  file: string;
}
