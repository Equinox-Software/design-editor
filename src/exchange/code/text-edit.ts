// Places in a text and the changes a code field makes to it. Pure text, no DOM.

export interface Selection {
  start: number;
  end: number;
}

/** Replaces text[from, to) and leaves the selection at start..end. */
export interface Edit extends Selection {
  from: number;
  to: number;
  insert: string;
}

export const lineStart = (text: string, at: number): number => text.lastIndexOf("\n", at - 1) + 1;
export const lineEnd = (text: string, at: number): number => {
  const end = text.indexOf("\n", at);
  return end < 0 ? text.length : end;
};
export const indentOf = (line: string): string => /^[ \t]*/.exec(line)![0];

export const INDENT = "  ";
export const PAIRS: Record<string, string> = { "{": "}", "[": "]", "(": ")", '"': '"' };
