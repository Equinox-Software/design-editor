import { expect } from "bun:test";
import { join } from "node:path";

const PATH = join(import.meta.dir, "known.json");

interface Known {
  /** Findings of `slate check` in a sample, counted by kind. */
  sampleFindings: Record<string, Record<string, number>>;
  /** Texts for people in the code of a file instead of in `messages/`. */
  literalTexts: Record<string, number>;
  /** Messages that no code shows. */
  unusedMessages: string[];
}

/**
 * Compares what a check finds with what is known in `known.json`. New findings fail, and so do entries that are no
 * longer needed: the lists only get shorter. `SHRINK_KNOWN=1 bun test test/repository` removes those.
 */
export async function expectKnown<K extends keyof Known>(key: K, found: Known[K], worse: string[]): Promise<void> {
  const known = (await Bun.file(PATH).json()) as Known;
  expect(worse).toEqual([]);
  if (process.env.SHRINK_KNOWN) await Bun.write(PATH, `${JSON.stringify({ ...known, [key]: found }, null, 2)}\n`);
  else expect(found).toEqual(known[key]);
}

export const readKnown = async (): Promise<Known> => (await Bun.file(PATH).json()) as Known;

/** Counts above the known ones, as readable lines. */
export const moreThan = (found: Record<string, number>, known: Record<string, number> = {}): string[] =>
  Object.entries(found)
    .filter(([key, count]) => count > (known[key] ?? 0))
    .map(([key, count]) => `${key}: ${count} instead of ${known[key] ?? 0}`);
