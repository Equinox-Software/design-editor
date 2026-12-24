// Search behind the command palette. Pure data, no DOM.

export interface Command {
  title: string;
  /** Shown beside the title and searched as well: a group, a path, a shortcut. */
  detail: string;
  shortcut?: string;
  run(): void;
}

/**
 * How well a query matches a text, higher is better; null when it does not.
 * Every word has to appear, at best at the start of the text or of a word.
 */
export function matchScore(query: string, text: string): number | null {
  const haystack = text.toLowerCase();
  let score = 0;
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    const at = haystack.indexOf(word);
    if (at < 0) return null;
    if (at === 0) score += 3;
    else if (new RegExp(`[^\\p{L}\\p{N}]${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(haystack)) score += 2;
    else score += 1;
  }
  return score;
}

/** Commands for a query, best first; the given order decides ties. */
export function searchCommands(commands: Command[], query: string, limit = 50): Command[] {
  if (!query.trim()) return commands.slice(0, limit);
  return commands
    .flatMap((command) => {
      const inTitle = matchScore(query, command.title);
      const score = inTitle !== null ? inTitle * 2 + 1 / command.title.length : matchScore(query, `${command.title} ${command.detail}`);
      return score === null ? [] : [{ command, score }];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ command }) => command);
}
