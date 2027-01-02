// What changed between two versions of a design, as Markdown for a pull request.

import type { CheckFinding } from "../../core/checks/findings.ts";
import type { FindingChanges } from "../../core/checks/compare-findings.ts";
import type { Comparison, LayerChange, ScreenChange } from "../../core/editing/compare.ts";

/** A touched screen with the files of its pictures. */
export interface PicturedScreen {
  screen: ScreenChange;
  before: string | null;
  after: string | null;
}

const MOST_LAYERS = 50;
const MOST_PROBLEMS = 50;

/** Text of a design as it is: no Markdown, no HTML, and nobody is notified by an @. */
const plain = (text: string): string =>
  text.replace(/\s+/g, " ").replace(/[&<@\\`*_[\]|#~]/g, (sign) => ("&<@".includes(sign) ? `&#${sign.charCodeAt(0)};` : `\\${sign}`));
const code = (text: string): string => `\`${text.replace(/\s+/g, " ").replaceAll("`", "'")}\``;

const counted = (count: number, what: string): string => `${count} ${what}${count === 1 ? "" : "s"}`;

/** What happened to a layer in one word. */
export function wordForLayer({ kind, details }: LayerChange): string {
  if (kind !== "changed") return kind;
  if (details.every((detail) => detail.startsWith("position "))) return "moved";
  return details.every((detail) => detail.startsWith("name ")) ? "renamed" : "changed";
}

/** The first lines of a list, and how many are left out. */
function capped(lines: string[], most: number): string[] {
  return lines.length <= most ? lines : [...lines.slice(0, most), `- … ${lines.length - most} more`];
}

const layerLine = (change: LayerChange): string =>
  `- **${wordForLayer(change)}** ${code(change.path)}${change.details.length > 0 ? `: ${change.details.map(code).join(", ")}` : ""}`;

const problemLine = ({ severity, kind, message, fix }: CheckFinding): string =>
  `- **${severity}** ${kind}: ${plain(message)}${fix ? `. ${plain(fix.label)}` : ""}`;

function pictureLines({ screen, before, after }: PicturedScreen): string[] {
  const picture = (file: string | null, side: string): string => (file ? `![${plain(screen.name)} ${side}](${file})` : "");
  return before || after ? ["| Before | After |", "| --- | --- |", `| ${picture(before, "before")} | ${picture(after, "after")} |`, ""] : [];
}

function screenPart(pictured: PicturedScreen): string[] {
  const { kind, name, layers } = pictured.screen;
  const lines = kind === "same" ? ["- **changed** colors"] : capped(layers.map(layerLine), MOST_LAYERS);
  return [
    `## ${plain(name)}${kind === "added" || kind === "removed" ? ` (${kind})` : ""}`,
    "",
    ...pictureLines(pictured),
    ...lines,
    ...(lines.length > 0 ? [""] : []),
  ];
}

const problemPart = (title: string, findings: readonly CheckFinding[]): string[] =>
  findings.length > 0 ? [`## ${title}`, "", ...capped(findings.map(problemLine), MOST_PROBLEMS), ""] : [];

/** The change in one line, such as "1 screen added, 2 screens changed · 1 new problem". */
export function diffHeadline(touched: readonly ScreenChange[], { added, solved }: FindingChanges): string {
  const count = (...kinds: Array<ScreenChange["kind"]>): number => touched.filter(({ kind }) => kinds.includes(kind)).length;
  const screens = [
    { count: count("added"), word: "added" },
    { count: count("changed", "same"), word: "changed" },
    { count: count("removed"), word: "removed" },
  ].filter((entry) => entry.count > 0);
  return [
    screens.map((entry) => `${counted(entry.count, "screen")} ${entry.word}`).join(", ") || "No screen changed",
    added.length > 0 ? counted(added.length, "new problem") : "no new problems",
    ...(solved.length > 0 ? [`${solved.length} solved`] : []),
  ].join(" · ");
}

export function diffSummary(name: string, pictured: readonly PicturedScreen[], { tokens }: Comparison, findings: FindingChanges): string {
  const color = (value: string | null): string => (value === null ? "" : code(value));
  const colors = tokens.map((token) => `| ${code(token.name)} | ${color(token.before)} | ${color(token.after)} |`);
  return [
    `# Changes of ${plain(name)}`,
    "",
    diffHeadline(
      pictured.map(({ screen }) => screen),
      findings,
    ),
    "",
    ...problemPart("New problems", findings.added),
    ...problemPart("Solved problems", findings.solved),
    ...pictured.flatMap(screenPart),
    ...(colors.length > 0 ? ["## Colors", "", "| Name | Before | After |", "| --- | --- | --- |", ...colors, ""] : []),
  ].join("\n");
}
