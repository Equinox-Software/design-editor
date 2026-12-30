// Short, readable labels for undo steps ("Moved 3 layers", "Changed fill",
// "Imported form"), inferred from what changed between two document snapshots.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { isSame } from "../../shared/json.ts";
import { ENGLISH_STEPS, type StepTexts } from "./step-texts.ts";

interface NodeInfo {
  node: DesignNode;
  parentId: string | null;
  index: number;
}

const NODE_FIELDS: Array<keyof DesignNode> = [
  "type",
  "name",
  "x",
  "y",
  "w",
  "h",
  "fill",
  "radius",
  "opacity",
  "border",
  "shadow",
  "visible",
  "locked",
  "stack",
  "text",
  "fontSize",
  "fontWeight",
  "textColor",
  "align",
  "jsonforms",
  "icon",
  "image",
  "link",
  "screen",
  "resize",
  "hideOn",
  "component",
  "formSchema",
  "source",
  "selector",
  "liveUrl",
  "master",
  "instance",
  "part",
  "sizing",
  "minW",
  "maxW",
  "minH",
  "maxH",
  "clip",
  "fontFamily",
  "lineHeight",
  "letterSpacing",
  "textKey",
  "runs",
  "imageFit",
  "imageFocus",
  "imageCrop",
  "properties",
  "props",
  "slot",
];

function collect(doc: DesignDoc): Map<string, NodeInfo> {
  const found = new Map<string, NodeInfo>();
  const visit = (nodes: DesignNode[], parentId: string | null): void => {
    nodes.forEach((node, index) => {
      found.set(node.id, { node, parentId, index });
      visit(node.children, node.id);
    });
  };
  visit(doc.root, null);
  return found;
}

/** The layers that only one of two documents has, without those inside of others. */
function onlyIn(one: Map<string, NodeInfo>, other: Map<string, NodeInfo>): DesignNode[] {
  const isNew = (id: string | null): boolean => id !== null && one.has(id) && !other.has(id);
  return [...one].filter(([id, { parentId }]) => isNew(id) && !isNew(parentId)).map(([, { node }]) => node);
}

/** Which layers came, went or changed between two documents. */
interface LayerEdits {
  added: DesignNode[];
  removed: DesignNode[];
  /** The names of the changed fields by layer, with "parent" and "order" for its place in the tree. */
  changed: Map<string, string[]>;
  after: Map<string, NodeInfo>;
}

function fieldChanges(from: NodeInfo, to: NodeInfo): string[] {
  const fields: string[] = NODE_FIELDS.filter((field) => !isSame(from.node[field], to.node[field]));
  if (from.parentId !== to.parentId) fields.push("parent");
  else if (from.index !== to.index) fields.push("order");
  return fields;
}

function layerEdits(before: DesignDoc, after: DesignDoc): LayerEdits {
  const left = collect(before);
  const right = collect(after);
  const changed = new Map<string, string[]>();
  for (const [id, to] of right) {
    const from = left.get(id);
    const fields = from ? fieldChanges(from, to) : [];
    if (fields.length > 0) changed.set(id, fields);
  }
  return { added: onlyIn(right, left), removed: onlyIn(left, right), changed, after: right };
}

function tokenLabel(before: Record<string, string>, after: Record<string, string>, texts: StepTexts): string | null {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) => before[name] !== after[name]);
  if (names.length === 0) return null;
  if (names.length > 1) return texts.changedTokens(names.length);
  const [name] = names;
  if (before[name] === undefined) return texts.addedToken(name);
  return after[name] === undefined ? texts.removedToken(name) : texts.changedToken(name);
}

/** The label of a step that leaves the layers alone. */
function documentLabel(before: DesignDoc, after: DesignDoc, texts: StepTexts): string {
  const tokens = tokenLabel(before.tokens ?? {}, after.tokens ?? {}, texts);
  if (tokens) return tokens;
  if (!isSame(before.jsonforms?.messages, after.jsonforms?.messages) || !isSame(before.i18n, after.i18n)) return texts.editedTranslations();
  if (!isSame(before.jsonforms?.dataSchema, after.jsonforms?.dataSchema)) return texts.editedFormSchema();
  if (before.name !== after.name) return texts.renamedDesign();
  if (!isSame(before.uses ?? [], after.uses ?? [])) return texts.changedLibraries();
  if (!isSame(before.guides ?? [], after.guides ?? [])) return texts.editedGuides();
  if (!isSame(before.comments ?? [], after.comments ?? [])) return texts.editedComments();
  return isSame(before, after) ? texts.changedDesign() : texts.editedDesign();
}

function addedLabel({ added, after }: LayerEdits, texts: StepTexts): string {
  if (added.length > 1) return texts.addedLayers(added.length);
  const [{ id, name, type }] = added;
  if (type !== "frame") return texts.added(name);
  return after.get(id)!.parentId === null ? texts.addedScreen(name) : texts.addedFrame(name);
}

function removedLabel({ removed }: LayerEdits, texts: StepTexts): string {
  if (removed.length > 1) return texts.deletedLayers(removed.length);
  const [{ name, type }] = removed;
  return type === "frame" ? texts.deletedScreen(name) : texts.deleted(name);
}

const isOnly = (fields: Iterable<string>, allowed: readonly string[]): boolean => [...fields].every((field) => allowed.includes(field));

/** Whether the only new layer is a frame that all the changed layers moved into. */
function isWrapped({ added, removed, changed, after }: LayerEdits): boolean {
  if (added.length !== 1 || removed.length > 0 || added[0].type !== "frame") return false;
  return [...changed].every(
    ([id, fields]) => fields.includes("parent") && after.get(id)?.parentId === added[0].id && isOnly(fields, ["parent", "order", "x", "y"]),
  );
}

/** The label of a step that changed layers and also added or removed some. */
function rearrangedLabel(edits: LayerEdits, texts: StepTexts): string {
  const { added, removed, changed } = edits;
  if (isWrapped(edits)) return added[0].stack ? texts.stackedLayers(changed.size) : texts.groupedLayers(changed.size);
  if (isOnly([...changed.values()].flat(), ["parent", "order"])) {
    if (added.length === 0) return texts.ungroupedLayers();
    return texts.groupedLayers([...changed.values()].filter((fields) => fields.includes("parent")).length);
  }
  return texts.editedLayers(added.length + removed.length + changed.size);
}

type FieldLabel = (texts: StepTexts, count: number) => string;

/** The label of a step that changed nothing but these fields; the first match counts. */
const FIELD_LABELS: ReadonlyArray<[fields: readonly string[], label: FieldLabel]> = [
  [["x", "y"], (texts, count) => texts.movedLayers(count)],
  [["x", "y", "w", "h"], (texts, count) => texts.resizedLayers(count)],
  [["fill"], (texts) => texts.changedFill()],
  [["text", "runs"], (texts, count) => (count === 1 ? texts.editedText() : texts.editedTexts(count))],
  [["textKey"], (texts) => texts.editedTranslations()],
  [["textColor", "fontSize", "fontWeight", "align", "fontFamily", "lineHeight", "letterSpacing"], (texts) => texts.changedTextStyle()],
  [["radius", "opacity", "border", "shadow"], (texts) => texts.changedStyle()],
  [["link"], (texts) => texts.changedLink()],
  [["visible"], (texts) => texts.changedVisibility()],
  [["locked"], (texts) => texts.changedLock()],
  [["icon"], (texts) => texts.changedIcon()],
  [["image"], (texts) => texts.changedPicture()],
  [["imageFit", "imageFocus", "imageCrop"], (texts) => texts.changedPictureFit()],
  [["sizing", "minW", "maxW", "minH", "maxH"], (texts) => texts.changedSizing()],
  [["clip"], (texts) => texts.changedClipping()],
  [["stack"], (texts) => texts.changedStack()],
  [["screen"], (texts) => texts.changedScreenSettings()],
  [["resize", "hideOn"], (texts) => texts.changedResponsiveRules()],
  [["jsonforms", "formSchema"], (texts) => texts.editedForm()],
  [["parent", "order"], (texts) => texts.arrangedLayers()],
  [["master", "component", "properties", "props", "slot"], (texts) => texts.changedComponent()],
];

function changedLabel({ changed, after }: LayerEdits, texts: StepTexts): string {
  const fields = new Set([...changed.values()].flat());
  if (changed.size === 1 && isOnly(fields, ["name"])) return texts.renamedTo(after.get([...changed.keys()][0])!.node.name);
  if (isOnly(fields, ["name"])) return texts.renamedLayers(changed.size);
  const label = FIELD_LABELS.find(([allowed]) => isOnly(fields, allowed))?.[1];
  return label ? label(texts, changed.size) : texts.changedLayers(changed.size);
}

/** Infers a short action label from two documents (explicit labels win). */
export function inferActionLabel(before: DesignDoc, after: DesignDoc, texts: StepTexts = ENGLISH_STEPS): string {
  const edits = layerEdits(before, after);
  const { added, removed, changed } = edits;
  if (changed.size > 0) return added.length + removed.length > 0 ? rearrangedLabel(edits, texts) : changedLabel(edits, texts);
  if (added.length > 0 && removed.length > 0) return texts.editedLayers(added.length + removed.length);
  if (added.length > 0) return addedLabel(edits, texts);
  if (removed.length > 0) return removedLabel(edits, texts);
  return documentLabel(before, after, texts);
}
