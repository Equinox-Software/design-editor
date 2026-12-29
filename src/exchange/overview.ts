// Usage report for the Overview view: where every color, component and
// element is used, as paths through the layer tree (screen / module / layer).

import type { DesignDoc, DesignNode } from "../core/model.ts";
import { resolveColor, textOfNode } from "../core/model.ts";
import { controlInfo } from "../core/jsonforms/controls.ts";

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

export interface UsageReport {
  colors: ColorGroup[];
  components: ComponentGroup[];
  elements: ElementGroup[];
}

/** Collects every color, component and element usage in one traversal with a shared ancestor stack. */
export function usageReport(doc: DesignDoc): UsageReport {
  const colorGroups = new Map<string, ColorGroup>();
  const componentGroups = new Map<string, ComponentGroup>();
  const elementGroups = new Map<string, ElementGroup>();
  const resolveCache = new Map<string, string>();
  const ancestors: DesignNode[] = [];
  const names: string[] = [];

  const location = (node: DesignNode, property?: UsageLocation["property"]): UsageLocation => ({
    nodeId: node.id,
    screen: names[0] ?? node.name,
    path: [...names, node.name],
    ...(property ? { property } : {}),
  });
  const addColor = (node: DesignNode, value: string, property: UsageLocation["property"]): void => {
    if (!value || value === "none") return;
    let group = colorGroups.get(value);
    if (!group) {
      let resolved = resolveCache.get(value);
      if (resolved === undefined) {
        resolved = resolveColor(doc, value);
        resolveCache.set(value, resolved);
      }
      group = { value, resolved, usages: [] };
      colorGroups.set(value, group);
    }
    group.usages.push(location(node, property));
  };
  const addComponent = (name: string, kind: ComponentGroup["kind"], node: DesignNode): void => {
    const key = `${kind}:${name}`;
    let group = componentGroups.get(key);
    if (!group) {
      group = { key, kind, name, usages: [] };
      componentGroups.set(key, group);
    }
    group.usages.push(location(node));
  };

  const visit = (nodes: DesignNode[]): void => {
    for (const node of nodes) {
      addColor(node, node.fill, "fill");
      if (node.type === "text" || node.type === "icon") addColor(node, node.textColor, "text");
      if (node.border) addColor(node, node.border.color, "border");

      const meta = node.jsonforms;
      if (meta?.type === "Control") {
        let schema = node.formSchema;
        if (schema === undefined) {
          for (let at = ancestors.length - 1; at >= 0; at -= 1) {
            if (ancestors[at].formSchema !== undefined) {
              schema = ancestors[at].formSchema;
              break;
            }
          }
        }
        addComponent(controlInfo(meta, schema ?? doc.jsonforms?.dataSchema).mui, "mui", node);
      } else if (node.type === "frame" && ancestors.length > 0) {
        addComponent(node.name, "module", node);
      }

      if (node.type !== "frame") {
        const label = node.type === "text" ? textOfNode(node) : node.name;
        const key = `${node.type}:${label}`;
        let group = elementGroups.get(key);
        if (!group) {
          group = { key, type: node.type, label, usages: [] };
          elementGroups.set(key, group);
        }
        group.usages.push(location(node));
      }

      if (node.children.length === 0) continue;
      ancestors.push(node);
      names.push(node.name);
      visit(node.children);
      names.pop();
      ancestors.pop();
    }
  };
  visit(doc.root);

  const colors = [...colorGroups.values()].sort((a, b) => b.usages.length - a.usages.length || a.value.localeCompare(b.value));
  const components = [...componentGroups.values()].sort(
    (a, b) => b.usages.length - a.usages.length || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind),
  );
  const elements = [...elementGroups.values()].sort((a, b) => b.usages.length - a.usages.length || a.key.localeCompare(b.key));
  return { colors, components, elements };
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
  let elements = 0;
  for (const group of report.elements) elements += group.usages.length;
  return {
    screens: doc.root.length,
    colors: report.colors.length,
    components: report.components.length,
    elements,
  };
}
