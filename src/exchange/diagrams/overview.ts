// Usage report for the Overview view: where every color, component and
// element is used, as paths through the layer tree (screen / module / layer).

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { textOfNode } from "../../core/design/model.ts";
import { controlInfo } from "../../core/jsonforms/controls.ts";
import { resolveColor } from "../../core/design/tokens.ts";

export interface UsageLocation {
  nodeId: string;
  /** Root frame the layer lives in - the "screen". */
  screen: string;
  /** Names from the screen down to the layer, inclusive. */
  path: string[];
  /** Which property used the color (colors only). */
  property?: "fill" | "text" | "border";
}

export interface ColorGroup {
  /** The reference as stored: "@accent" or "#ffffff". */
  value: string;
  /** The final color, tokens resolved. */
  resolved: string;
  usages: UsageLocation[];
}

export interface ElementGroup {
  key: string;
  type: "text" | "rect" | "ellipse" | "icon" | "image";
  /** Glyph for text layers, layer name otherwise. */
  label: string;
  usages: UsageLocation[];
}

export interface ComponentGroup {
  key: string;
  /**
   * "mui" for JSONForms controls (named by their MUI renderer) and "module"
   * for named frames - the containers a screen is built from.
   */
  kind: "mui" | "module";
  name: string;
  usages: UsageLocation[];
}

export interface UsageReport {
  colors: ColorGroup[];
  components: ComponentGroup[];
  elements: ElementGroup[];
}

export function pathTo(doc: DesignDoc, id: string): DesignNode[] | null {
  const trail: DesignNode[] = [];
  const visit = (nodes: DesignNode[]): DesignNode[] | null => {
    for (const node of nodes) {
      trail.push(node);
      if (node.id === id) return [...trail];
      const found = visit(node.children);
      if (found) return found;
      trail.pop();
    }
    return null;
  };
  return visit(doc.root);
}

type GroupWithUsages = { usages: UsageLocation[] };

function addTo<G extends GroupWithUsages>(groups: Map<string, G>, key: string, usage: UsageLocation, create: () => G): void {
  let group = groups.get(key);
  if (!group) {
    group = create();
    groups.set(key, group);
  }
  group.usages.push(usage);
}

/** The most used groups first; groups used as often are put in order by `compare`. */
const byUsage = <G extends GroupWithUsages>(groups: Map<string, G>, compare: (a: G, b: G) => number): G[] =>
  [...groups.values()].sort((a, b) => b.usages.length - a.usages.length || compare(a, b));

/** Collects all usage groups in one traversal with a shared ancestor stack. */
export function usageReport(doc: DesignDoc): UsageReport {
  const colors = new Map<string, ColorGroup>();
  const components = new Map<string, ComponentGroup>();
  const elements = new Map<string, ElementGroup>();
  const ancestors: DesignNode[] = [];
  const names: string[] = [];

  const location = (node: DesignNode): UsageLocation => ({ nodeId: node.id, screen: names[0] ?? node.name, path: [...names, node.name] });
  const addColor = (node: DesignNode, value: string | undefined, property: UsageLocation["property"]): void => {
    if (!value || value === "none") return;
    addTo(colors, value, { ...location(node), property }, () => ({ value, resolved: resolveColor(doc, value), usages: [] }));
  };
  const addComponent = (node: DesignNode, name: string, kind: ComponentGroup["kind"]): void => {
    const key = `${kind}:${name}`;
    addTo(components, key, location(node), () => ({ key, kind, name, usages: [] }));
  };
  const addElement = (node: DesignNode, type: ElementGroup["type"]): void => {
    const label = type === "text" ? textOfNode(node) : node.name;
    const key = `${type}:${label}`;
    addTo(elements, key, location(node), () => ({ key, type, label, usages: [] }));
  };
  const schemaOf = (node: DesignNode): DesignNode["formSchema"] =>
    node.formSchema ?? ancestors.findLast(({ formSchema }) => formSchema !== undefined)?.formSchema ?? doc.jsonforms?.dataSchema;

  const visit = (nodes: DesignNode[]): void => {
    for (const node of nodes) {
      addColor(node, node.fill, "fill");
      if (node.type === "text" || node.type === "icon") addColor(node, node.textColor, "text");
      addColor(node, node.border?.color, "border");
      if (node.jsonforms?.type === "Control") addComponent(node, controlInfo(node.jsonforms, schemaOf(node)).mui, "mui");
      else if (node.type === "frame" && ancestors.length > 0) addComponent(node, node.name, "module");
      if (node.type !== "frame") addElement(node, node.type);

      ancestors.push(node);
      names.push(node.name);
      visit(node.children);
      names.pop();
      ancestors.pop();
    }
  };
  visit(doc.root);

  return {
    colors: byUsage(colors, (a, b) => a.value.localeCompare(b.value)),
    components: byUsage(components, (a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind)),
    elements: byUsage(elements, (a, b) => a.key.localeCompare(b.key)),
  };
}

/** Groups every color reference (fill, text color, border) with its usages. */
export function colorUsage(doc: DesignDoc): ColorGroup[] {
  return usageReport(doc).colors;
}

/** Groups leaf elements (text by its glyph, shapes by their name) with usages. */
export function elementUsage(doc: DesignDoc): ElementGroup[] {
  return usageReport(doc).elements;
}

/**
 * Groups the UI components a design is built from with their usages: every
 * JSONForms control by the MUI component it renders as, and every named
 * frame (but the root screens) as a module.
 */
export function componentUsage(doc: DesignDoc): ComponentGroup[] {
  return usageReport(doc).components;
}

/** One-line summary: screens, colors, components and elements in the project. */
export function usageSummary(doc: DesignDoc): { screens: number; colors: number; components: number; elements: number } {
  const report = usageReport(doc);
  const elements = report.elements.reduce((sum, group) => sum + group.usages.length, 0);
  return { screens: doc.root.length, colors: report.colors.length, components: report.components.length, elements };
}
