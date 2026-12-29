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

function walk(nodes: DesignNode[], ancestors: DesignNode[], fn: (node: DesignNode, ancestors: DesignNode[]) => void): void {
  for (const node of nodes) {
    fn(node, ancestors);
    walk(node.children, [...ancestors, node], fn);
  }
}

export function pathTo(doc: DesignDoc, id: string): DesignNode[] | null {
  let found: DesignNode[] | null = null;
  const visit = (nodes: DesignNode[], trail: DesignNode[]): void => {
    for (const node of nodes) {
      const next = [...trail, node];
      if (found) return;
      if (node.id === id) {
        found = next;
        return;
      }
      visit(node.children, next);
    }
  };
  visit(doc.root, []);
  return found;
}

function location(node: DesignNode, ancestors: DesignNode[], property?: UsageLocation["property"]): UsageLocation {
  return {
    nodeId: node.id,
    screen: ancestors[0]?.name ?? node.name,
    path: [...ancestors.map((ancestor) => ancestor.name), node.name],
    ...(property ? { property } : {}),
  };
}

/** Groups every color reference (fill, text color, border) with its usages. */
export function colorUsage(doc: DesignDoc): ColorGroup[] {
  const groups = new Map<string, ColorGroup>();
  const add = (node: DesignNode, ancestors: DesignNode[], value: string, property: UsageLocation["property"]): void => {
    if (!value || value === "none") return;
    let group = groups.get(value);
    if (!group) {
      group = { value, resolved: resolveColor(doc, value), usages: [] };
      groups.set(value, group);
    }
    group.usages.push(location(node, ancestors, property));
  };
  walk(doc.root, [], (node, ancestors) => {
    add(node, ancestors, node.fill, "fill");
    if (node.type === "text" || node.type === "icon") add(node, ancestors, node.textColor, "text");
    if (node.border) add(node, ancestors, node.border.color, "border");
  });
  return [...groups.values()].sort((a, b) => b.usages.length - a.usages.length || a.value.localeCompare(b.value));
}

/** Groups leaf elements (text by its glyph, shapes by their name) with usages. */
export function elementUsage(doc: DesignDoc): ElementGroup[] {
  const groups = new Map<string, ElementGroup>();
  walk(doc.root, [], (node, ancestors) => {
    if (node.type === "frame") return;
    const label = node.type === "text" ? textOfNode(node) : node.name;
    const key = `${node.type}:${label}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, type: node.type, label, usages: [] };
      groups.set(key, group);
    }
    group.usages.push(location(node, ancestors));
  });
  return [...groups.values()].sort((a, b) => b.usages.length - a.usages.length || a.key.localeCompare(b.key));
}

/**
 * Groups the UI components a design is built from with their usages: every
 * JSONForms control by the MUI component it renders as, and every named
 * frame (but the root screens) as a module.
 */
export function componentUsage(doc: DesignDoc): ComponentGroup[] {
  const groups = new Map<string, ComponentGroup>();
  const add = (name: string, kind: ComponentGroup["kind"], node: DesignNode, ancestors: DesignNode[]): void => {
    const key = `${kind}:${name}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, kind, name, usages: [] };
      groups.set(key, group);
    }
    group.usages.push(location(node, ancestors));
  };
  walk(doc.root, [], (node, ancestors) => {
    const meta = node.jsonforms;
    if (meta?.type === "Control") {
      const form = [node, ...ancestors.toReversed()].find((layer) => layer.formSchema !== undefined);
      add(controlInfo(meta, form?.formSchema ?? doc.jsonforms?.dataSchema).mui, "mui", node, ancestors);
      return;
    }
    if (node.type !== "frame" || ancestors.length === 0) return;
    add(node.name, "module", node, ancestors);
  });
  return [...groups.values()].sort(
    (a, b) => b.usages.length - a.usages.length || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind),
  );
}

/** One-line summary: screens, colors, components and elements in the project. */
export function usageSummary(doc: DesignDoc): { screens: number; colors: number; components: number; elements: number } {
  return {
    screens: doc.root.length,
    colors: colorUsage(doc).length,
    components: componentUsage(doc).length,
    elements: elementUsage(doc).reduce((sum, group) => sum + group.usages.length, 0),
  };
}
