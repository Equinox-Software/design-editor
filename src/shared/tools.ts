// The programs on the machine Slate works with, as the server and the page name them.

export type ToolId = "git" | "latex";

export type ToolState = "missing" | "installing" | "ready";

export interface ToolInfo {
  id: ToolId;
  state: ToolState;
  /** What Slate would install and from where; null when it has to be installed by hand. */
  offer: string | null;
  /** How to install it without Slate. */
  byHand: string;
  /** Why the last try failed. */
  error?: string;
}

export const isToolId = (value: unknown): value is ToolId => value === "git" || value === "latex";
