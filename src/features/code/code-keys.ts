// What the keys do in a code field.

export interface KeyPress {
  key: string;
  code: string;
  shift: boolean;
  alt: boolean;
  /** Ctrl or Cmd, without Alt. */
  isCommand: boolean;
  /** After Escape, Tab leaves the field instead of indenting. */
  isTabFree: boolean;
}

type Run = () => void;

/** What a field can do; an action that is missing leaves its key to the browser. */
export interface CodeActions {
  undo: Run;
  redo: Run;
  find: Run;
  replace: Run;
  nextMatch: Run;
  previousMatch: Run;
  closeFind?: Run;
  suggest: Run;
  submit?: Run;
  comment?: Run;
  prettify?: Run;
  moveUp: Run;
  moveDown: Run;
  indent: Run;
  outdent: Run;
  freeTab: Run;
}

type Action = keyof CodeActions;

const command =
  (wanted: string) =>
  ({ isCommand, key }: KeyPress): boolean =>
    isCommand && key === wanted;
const alone =
  (wanted: string) =>
  ({ key }: KeyPress): boolean =>
    key === wanted;
const moving =
  (wanted: string) =>
  ({ key, alt, isCommand }: KeyPress): boolean =>
    alt && !isCommand && key === wanted;

/** The first entry that fits and has something to do counts. */
const KEYS: ReadonlyArray<[fits: (press: KeyPress) => boolean, action: Action, withShift?: Action]> = [
  [command("z"), "undo", "redo"],
  [command("y"), "redo"],
  [command("f"), "find"],
  [command("h"), "replace"],
  [command("Enter"), "submit"],
  [command(" "), "suggest"],
  [({ isCommand, key, code }) => isCommand && (key === "/" || code === "Slash"), "comment"],
  [alone("F3"), "nextMatch", "previousMatch"],
  [({ alt, shift, code }) => alt && shift && code === "KeyF", "prettify"],
  [moving("ArrowUp"), "moveUp"],
  [moving("ArrowDown"), "moveDown"],
  [({ key, isCommand, alt, isTabFree }) => key === "Tab" && !isCommand && !alt && !isTabFree, "indent", "outdent"],
  [alone("Escape"), "closeFind"],
  [({ key, isTabFree }) => key === "Escape" && !isTabFree, "freeTab"],
];

export function keyAction(press: KeyPress, actions: CodeActions): Run | null {
  for (const [fits, action, withShift = action] of KEYS) {
    const run = fits(press) && actions[press.shift ? withShift : action];
    if (run) return run;
  }
  return null;
}
