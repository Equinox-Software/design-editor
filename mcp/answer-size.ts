// Keeps answers short enough for an agent to work with.

/** About 5,000 tokens. */
export const LONGEST_ANSWER = 20_000;
/** What one answer lists at most. */
const MOST_LISTED = 200;

const sizeOf = (lines: readonly string[]): number => lines.reduce((sum, line) => sum + line.length + 1, 0);

/** Whether everything can be told at once. */
export const isShort = (lines: readonly string[]): boolean => lines.length <= MOST_LISTED && sizeOf(lines) <= LONGEST_ANSWER;

/** The first of the entries that fit beside what is said around them. */
export function thatFit<Entry>(entries: readonly Entry[], write: (entry: Entry) => string, around: readonly string[]): Entry[] {
  let room = LONGEST_ANSWER - sizeOf(around);
  const fitting: Entry[] = [];
  for (const entry of entries.slice(0, MOST_LISTED)) {
    room -= write(entry).length + 1;
    if (room < 0) break;
    fitting.push(entry);
  }
  return fitting;
}

/** Cuts a text at the end of a line, and says how to ask for less. */
export function shortened(text: string, hint = ""): string {
  if (text.length <= LONGEST_ANSWER) return text;
  const note = `… cut after the first part of ${text.length} characters. ${hint}`.trim();
  const start = text.slice(0, LONGEST_ANSWER - note.length - 1);
  const end = start.lastIndexOf("\n");
  return `${end > 0 ? start.slice(0, end) : start}\n${note}`;
}
