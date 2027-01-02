// Which lines of a text were added and removed.

export interface LineChange {
  sign: "+" | "-";
  /** Counted from 1, in the new text for added lines and in the old one for removed lines. */
  line: number;
  text: string;
}

/** Above this many comparisons the changed part counts as replaced as a whole. */
const MOST_COMPARISONS = 4_000_000;

/** Lengths of the longest common part of what follows after each pair of lines. */
function commonLengths(before: string[], after: string[]): Uint32Array[] {
  const table = Array.from({ length: before.length + 1 }, () => new Uint32Array(after.length + 1));
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--) table[i][j] = before[i] === after[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  return table;
}

/** The changed lines in the order of the text, removed ones before the added ones that take their place. */
export function changedLines(before: string, after: string): LineChange[] {
  const old = before.split("\n");
  const now = after.split("\n");
  let start = 0;
  while (start < old.length && start < now.length && old[start] === now[start]) start += 1;
  let kept = 0;
  while (kept < Math.min(old.length, now.length) - start && old.at(-1 - kept) === now.at(-1 - kept)) kept += 1;
  const removed = old.slice(start, old.length - kept);
  const added = now.slice(start, now.length - kept);

  const changes: LineChange[] = [];
  const remove = (index: number): void => void changes.push({ sign: "-", line: start + index + 1, text: removed[index] });
  const add = (index: number): void => void changes.push({ sign: "+", line: start + index + 1, text: added[index] });
  let i = 0;
  let j = 0;
  if (removed.length * added.length <= MOST_COMPARISONS) {
    const common = commonLengths(removed, added);
    while (i < removed.length && j < added.length) {
      if (removed[i] === added[j]) {
        i += 1;
        j += 1;
      } else if (common[i + 1][j] >= common[i][j + 1]) remove(i++);
      else add(j++);
    }
  }
  while (i < removed.length) remove(i++);
  while (j < added.length) add(j++);
  return changes;
}
