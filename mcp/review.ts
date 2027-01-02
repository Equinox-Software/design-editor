// The tool that answers "is it good?" after a change with one call.

import { designChecks } from "../src/core/checks/checks.ts";
import { findingChanges } from "../src/core/checks/compare-findings.ts";
import { type CheckFinding, countText, findingLines } from "../src/core/checks/findings.ts";
import { createDoc, type DesignDoc } from "../src/core/design/model.ts";
import { compareDesigns, type ScreenChange } from "../src/core/editing/compare.ts";
import { type CoveredItem, reportCoverage, type Tracked } from "../src/core/flow/coverage-report.ts";
import { coverageOf } from "../src/core/flow/tracking.ts";
import { wordForLayer } from "../src/exchange/diff/diff-summary.ts";
import { drawTouched, touchedScreens } from "../src/exchange/diff/touched-screens.ts";
import { base64Png } from "../src/exchange/raster/png.ts";
import { trackedFor } from "../workspace/atlassian/tracked.ts";
import { loadIcons } from "../workspace/icons.ts";
import { savedVersion } from "../workspace/versions/baseline.ts";
import { optionalText } from "./args.ts";
import { parseSource, readSource } from "./design-source.ts";
import { isIn } from "./scope.ts";
import type { Args, Tool, ToolOutput } from "./tool.ts";

const MOST_SCREENS = 20;
const MOST_LAYERS = 6;
const MOST_PROBLEMS = 30;
const MOST_REQUIREMENTS = 20;
const MOST_PICTURED = 3;
const LONGEST_SIDE = 900;

/** A titled list with its first entries; nothing when it is empty. */
function listOf<Entry>(title: string, entries: readonly Entry[], most: number, write: (entry: Entry) => string): string[] {
  if (entries.length === 0) return [];
  return ["", title, ...entries.slice(0, most).map(write), ...(entries.length > most ? [`… ${entries.length - most} more`] : [])];
}

function screenLine({ kind, name, after, layers }: ScreenChange): string {
  const place = after ? `${name} #${after.id}` : name;
  if (kind === "same") return `- ${place}: colors changed`;
  const shown = layers.slice(0, MOST_LAYERS).map((layer) => `"${layer.path}" ${wordForLayer(layer)}`);
  const rest = layers.length > MOST_LAYERS ? [`${layers.length - MOST_LAYERS} more`] : [];
  return `- ${place}: ${[...shown, ...rest].join(", ") || kind}`;
}

/** Open requirements that belong together with those the touched screens cover. */
function openBeside(doc: DesignDoc, tracked: Tracked, touched: readonly ScreenChange[]): CoveredItem[] {
  const isTouched = ({ places }: CoveredItem): boolean => places.some(({ id }) => touched.some(({ after }) => after && isIn(id, after.id)));
  return reportCoverage(doc, tracked)
    .groups.filter(({ items }) => items.some(isTouched))
    .flatMap(({ items }) => items.filter(({ places }) => places.length === 0));
}

async function review(args: Args): Promise<ToolOutput> {
  const source = await readSource({ path: args.path });
  const since = optionalText(args.since);
  const baseline = await savedVersion(source.path!, source.text, since);
  const before = baseline ? await parseSource({ text: baseline.text, path: source.path }) : createDoc("");
  const after = await parseSource(source);

  const comparison = compareDesigns(before, after);
  const touched = touchedScreens(comparison);
  const { added, solved } = findingChanges(before, after, comparison);
  const older = designChecks(after).length - added.length;
  const tracked = await trackedFor(after, source.path!);
  const covered = coverageOf(after);
  const uncovered = [...coverageOf(before).keys()].filter((ref) => !covered.has(ref));
  const problem = (finding: CheckFinding): string => findingLines(finding, true).join("\n");

  const pictured = touched.filter((screen) => screen.after?.type === "frame").slice(0, MOST_PICTURED);
  await loadIcons(after);
  const picture = drawTouched(after, pictured, "after", { longestSide: LONGEST_SIDE });
  const text = [
    baseline ? `Compared with ${baseline.label}.` : "There is no other saved version, so everything counts as new.",
    ...(touched.length > 0 ? listOf("Touched screens:", touched, MOST_SCREENS, screenLine) : ["No screen changed."]),
    ...(added.length > 0 ? listOf(`New problems (${countText(added)}):`, added, MOST_PROBLEMS, problem) : ["", "No new problems."]),
    ...listOf(`Solved problems (${countText(solved)}):`, solved, MOST_PROBLEMS, ({ kind, message }) => `- [${kind}] ${message}`),
    ...(older > 0 ? ["", `Problems that were there before: ${older}, see checks_run.`] : []),
    ...listOf("Requirements that no layer covers any more:", uncovered, MOST_REQUIREMENTS, (ref) => `- ${ref}`),
    ...listOf(
      "Open requirements that belong to these screens:",
      openBeside(after, tracked, touched),
      MOST_REQUIREMENTS,
      ({ ref, title }) => `- ${ref}: ${title}`,
    ),
    ...tracked.notes,
    ...(picture ? ["", `The picture shows ${pictured.map(({ name }) => name).join(", ")}. Added layers are framed green, changed ones orange.`] : []),
  ].join("\n");
  return { text, ...(picture ? { image: { data: base64Png(picture.png), mimeType: "image/png" } } : {}) };
}

export const designReview: Tool = {
  name: "design_review",
  description:
    "Is the change good? Compares a file with its last saved version: touched screens with a picture, new and solved problems, open requirements. Call it before you finish.",
  inputSchema: {
    type: "object",
    properties: {
      path: { type: "string", description: "A .slate file." },
      since: { type: "string", description: "Commit or branch to compare with instead, such as main." },
    },
    required: ["path"],
  },
  run: review,
};
