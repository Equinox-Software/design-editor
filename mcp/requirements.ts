// What a design has to do, for an agent: written in the design or tracked in
// Jira and Confluence, and which layers cover it.

import { findNode, walkNodes } from "../src/core/design/tree.ts";
import { isAbsolute, relative, resolve, sep } from "node:path";
import type { DesignDoc, DesignNode } from "../src/core/design/model.ts";
import { addRequirements, isOwnRequirement, linkable, ownItems } from "../src/core/flow/requirements.ts";
import { addReference, coverageOf, groupItems, isReference, parseSource, removeReference, sourceText, type TrackedItem } from "../src/core/flow/tracking.ts";
import { AtlassianClient } from "../workspace/atlassian/client.ts";
import { readSignIn, signInFile } from "../workspace/atlassian/sign-in.ts";
import { readSources, SourceCache } from "../workspace/atlassian/sources.ts";
import { expandHome, projectsRoot } from "../workspace/paths.ts";
import { readProject } from "../workspace/projects/projects.ts";
import { boolArg, optionalText, requiredText } from "./args.ts";
import { change, loadDesign, withDesign } from "./design-source.ts";
import { DESIGN_INPUT, EDIT_INPUT, type Tool } from "./tool.ts";

const cache = new SourceCache();
const MOST_SHOWN = 200;

/** What the project of a design tracks, and why something of it may be missing. */
async function trackedFor(doc: DesignDoc, path: string | undefined): Promise<{ items: TrackedItem[]; notes: string[] }> {
  const refs = [...coverageOf(doc).keys()].filter(isReference);
  const [name] = path ? relative(projectsRoot(), resolve(expandHome(path))).split(sep) : [];
  const isInProject = name !== undefined && name !== ".." && !isAbsolute(name);
  const sources = isInProject
    ? await readProject(projectsRoot(), name).then(
        ({ tracking }) => tracking,
        () => [],
      )
    : [];
  if (sources.length === 0 && refs.length === 0) return { items: [], notes: [] };
  const signIn = await readSignIn(signInFile());
  if (!signIn) return { items: [], notes: ["Slate is not connected to Jira and Confluence, so titles from there are missing."] };
  try {
    const { items, failed, cut } = await readSources(new AtlassianClient(signIn), cache, sources, refs);
    return {
      items,
      notes: [
        ...failed.map(({ source, reason }) => `${source} could not be read: ${reason}.`),
        ...cut.map((source) => `${source} has more items than are read.`),
      ],
    };
  } catch (error) {
    return { items: [], notes: [`Jira and Confluence could not be read: ${error instanceof Error ? error.message : String(error)}.`] };
  }
}

async function listRequirements(doc: DesignDoc, { path, show = "all", search = "" }: { path?: string; show?: string; search?: string }): Promise<string> {
  const coverage = coverageOf(doc);
  const { items: tracked, notes } = await trackedFor(doc, path);
  const items = [...ownItems(doc), ...tracked];
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const isWanted = (item: TrackedItem): boolean =>
    (show === "all" || coverage.has(item.ref) === (show === "designed")) && words.every((word) => `${item.ref} ${item.title}`.toLowerCase().includes(word));
  let left = MOST_SHOWN;
  const lines: string[] = [];
  for (const { head, items: members } of groupItems(items, coverage)) {
    const rows = (members.length > 0 || !head ? members : linkable([head])).filter(isWanted);
    const shown = rows.slice(0, left);
    if (shown.length === 0) continue;
    left -= shown.length;
    lines.push("", head ? `${head.ref.replace(/^group:/, "")} ${head.title}`.trim() : "Without an epic");
    for (const { ref, title, status } of shown) {
      const places = coverage.get(ref)?.map(({ id, name }) => `#${id} ${name}`) ?? [];
      lines.push(`- ${ref}: ${title}${status ? ` [${status}]` : ""} -> ${places.length > 0 ? places.join("; ") : "not designed"}`);
    }
  }
  const known = new Set(items.map(({ ref }) => ref));
  const strange = [...coverage].filter(([ref]) => !known.has(ref));
  if (strange.length > 0 && show !== "open")
    lines.push("", "Only known in the design", ...strange.map(([ref, places]) => `- ${ref} -> ${places.map(({ id, name }) => `#${id} ${name}`).join("; ")}`));
  const all = linkable(items).filter(({ kind }) => kind === "story" || kind === "requirement");
  const designed = all.filter(({ ref }) => coverage.has(ref)).length;
  return [
    `${designed} of ${all.length} requirements are designed.`,
    ...notes,
    ...(left <= 0 ? [`Only the first ${MOST_SHOWN} are listed: narrow it down with \`search\`.`] : []),
    ...lines,
  ].join("\n");
}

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
      "What the design has to do and which layers cover it: requirements written in the design, and the epics, stories and pages its project tracks in Jira and Confluence. Pass the design as `path`: with inline `design` only what is written in it is known.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        show: { type: "string", enum: ["all", "open", "designed"], description: "Only those no layer covers yet (open), or only the others (default all)." },
        search: { type: "string", description: "Only those with all of these words in the key or title." },
      },
    },
    run: async (args) =>
      listRequirements(await loadDesign(args), { path: optionalText(args.path), show: optionalText(args.show), search: optionalText(args.search) }),
  },
  {
    name: "requirement_link",
    description:
      "Say that a layer covers a requirement, a Jira issue or a Confluence page. Link the smallest layer that does the job, or the frame when the whole screen does.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id of the layer, or its name when only one layer is called that." },
        ref: { type: "string", description: "R-1 of the design, a Jira key such as SHOP-12, page:<id>#<number>, or a link to an issue or page." },
        remove: { type: "boolean", description: "Take the link away instead." },
      },
      required: ["id", "ref"],
    },
    run: (args) =>
      change(args, (doc) =>
        withDesign(linkRequirement(doc, { id: requiredText(args.id), ref: requiredText(args.ref).trim(), isRemoved: boolArg(args.remove) }), doc),
      ),
  },
  {
    name: "requirement_add",
    description:
      "Write requirements into the design, one per line. Use it for what is in no Jira issue; link existing issues with requirement_link instead of copying them.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        text: { type: "string", description: "One requirement per line. A Markdown heading names the group of the lines below it." },
        group: { type: "string", description: "Group for lines without a heading." },
      },
      required: ["text"],
    },
    run: (args) => change(args, (doc) => withDesign(writeRequirements(doc, requiredText(args.text), requiredText(args.group)), doc)),
  },
];
