// What a design has to do, for an agent: written in the design or tracked in
// Jira and Confluence, and which layers cover it.

import { findNode, walkNodes } from "../src/core/design/tree.ts";
import type { DesignDoc, DesignNode } from "../src/core/design/model.ts";
import { coverageText, reportCoverage, type Shown } from "../src/core/flow/coverage-report.ts";
import { trackedFor } from "../workspace/atlassian/tracked.ts";
import { addRequirements, isOwnRequirement } from "../src/core/flow/requirements.ts";
import { addReference, isReference, parseSource, removeReference, sourceText } from "../src/core/flow/tracking.ts";
import { boolArg, optionalText, requiredText } from "./args.ts";
import { change, loadDesign } from "./design-source.ts";
import { DESIGN_INPUT, EDIT_INPUT, type Tool } from "./tool.ts";

const MOST_SHOWN = 200;

/** A layer by its id, or by a name only one layer has. */
function layerFor(doc: DesignDoc, id: string): DesignNode {
  const node = findNode(doc.root, id);
  if (node) return node;
  const named: DesignNode[] = [];
  walkNodes(doc.root, (other) => void (other.name.toLowerCase() === id.toLowerCase() && named.push(other)));
  if (named.length === 1) return named[0];
  if (named.length === 0) throw new Error(`no layer has the id or name "${id}"; layout_compute lists all layers with their ids`);
  throw new Error(`${named.length} layers are called "${id}": pass one of the ids ${named.map((other) => `#${other.id}`).join(", ")}`);
}

/** Says that a layer covers something, or no longer does. */
export function linkRequirement(doc: DesignDoc, { id, ref, isRemoved }: { id: string; ref: string; isRemoved: boolean }): string {
  const node = layerFor(doc, id);
  const source = parseSource(ref);
  const wanted = isOwnRequirement(ref) || isReference(ref) ? ref : source ? sourceText(source) : ref;
  if (isOwnRequirement(wanted)) {
    if (!isRemoved && !doc.requirements?.some((entry) => entry.id === wanted))
      throw new Error(`the design has no requirement ${wanted}; see requirements_list`);
  } else if (!isReference(wanted)) throw new Error(`"${ref}" is no requirement: pass a number such as R-1, a Jira key, or page:<id>#<number>`);
  if (isRemoved) removeReference(node, wanted);
  else addReference([node], wanted);
  return `"${node.name}" #${node.id} ${isRemoved ? "does not cover" : "covers"} ${wanted}${isRemoved ? " any more" : ""}`;
}

function writeRequirements(doc: DesignDoc, text: string, group: string): string {
  const added = addRequirements(doc, text, group);
  if (added.length === 0) throw new Error("`text` has no requirement: write one per line");
  return `Added ${added.join(", ")}`;
}

export const requirementTools: Tool[] = [
  {
    name: "requirements_list",
    description:
      "What the design has to do and which layers cover it: requirements of the design, and with `path` also the Jira issues and Confluence pages its project tracks.",
    shorter: "Narrow it down with `show` or `search`.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        show: { type: "string", enum: ["all", "open", "designed"], description: "open: those no layer covers yet." },
        search: { type: "string", description: "Words in the key or title." },
      },
    },
    run: async (args) => {
      const doc = await loadDesign(args);
      const question = { show: optionalText(args.show) as Shown | undefined, search: optionalText(args.search) };
      return coverageText(reportCoverage(doc, await trackedFor(doc, optionalText(args.path)), question), MOST_SHOWN);
    },
  },
  {
    name: "requirement_link",
    description:
      "Say that a layer covers a requirement, a Jira issue or a Confluence page. Link the smallest layer that does the job, or the frame when the whole screen does.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id, or a name only one layer has." },
        ref: { type: "string", description: "R-1, a key such as SHOP-12, page:<id>#<number>, or a link to an issue or page." },
        remove: { type: "boolean", description: "Take the link away." },
      },
      required: ["id", "ref"],
    },
    run: (args) =>
      change(args, (doc) => linkRequirement(doc, { id: requiredText(args.id), ref: requiredText(args.ref).trim(), isRemoved: boolArg(args.remove) })),
  },
  {
    name: "requirement_add",
    description: "Write requirements into the design. Link Jira issues with requirement_link instead of copying them.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        text: { type: "string", description: "One per line. A Markdown heading names the group below it." },
        group: { type: "string", description: "Group for lines without a heading." },
      },
      required: ["text"],
    },
    run: (args) => change(args, (doc) => writeRequirements(doc, requiredText(args.text), requiredText(args.group))),
  },
];
