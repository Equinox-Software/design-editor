// A simulated keyboard / screen-reader pass over the design: which layers a
// keyboard would reach, in layer order, with their role and spoken name.
// Pure data, no DOM.

import { componentOf } from "../components/components.ts";
import { computeLayout, type LayoutEntry } from "../geometry/layout.ts";
import { textOfNode, type DesignDoc, type DesignNode } from "../design/model.ts";
import { walkNodes } from "../design/tree.ts";
import { linkOf } from "../flow/links.ts";

export type FocusRole = "link" | "button" | "field" | "control";

export interface FocusStop {
  /** 1-based position in the tab order. */
  index: number;
  nodeId: string;
  name: string;
  /** What a screen reader would announce for the layer. */
  label: string;
  role: FocusRole;
  /** The root screen the layer belongs to. */
  screen: string;
  /** Something to improve before handing the screen over. */
  issue?: string;
  /** The kind of the issue. */
  problem?: FocusProblem;
}

export type FocusProblem = "link" | "control" | "field" | "generic";
const ISSUES: Record<FocusProblem, string> = {
  link: "This link has no visible text; add a label or name it after what it does.",
  control: "This control has no visible text; add a label or name it after what it does.",
  field: "This field has no clear label; add a label or rename it for screen readers.",
  generic: "This layer has a generic name; name it after what it does.",
};

const FIELDS = new Set(["input", "textarea", "select", "number-field", "autocomplete", "date-picker", "file-input"]);
const CONTROLS = new Set(["checkbox", "radio", "switch", "slider", "knob", "rating", "color-button"]);
const GENERIC = /^(rect(angle)?|ellipse|circle|frame|icon|image|img|text|label|button|input|field|switch|checkbox|radio|group|layer|box)?[\s_#-]*\d*( copy)?$/i;

function visibleWords(node: DesignNode): string {
  if (!node.visible) return "";
  const own = node.type === "text" ? textOfNode(node) : "";
  const children = node.children.map(visibleWords).filter(Boolean).join(" ");
  return [own, children].join(" ").replace(/\s+/g, " ").trim();
}

function roleOf(node: DesignNode, isRoot: boolean): FocusRole | null {
  const component = componentOf(node, isRoot);
  const linked = linkOf(node) !== null;
  if (component && FIELDS.has(component)) return "field";
  if (component && CONTROLS.has(component)) return "control";
  if (component === "link") return "link";
  if (component === "button" || component === "fab") return "button";
  if (linked) return node.type === "text" ? "link" : "button";
  return null;
}

/** Interactive layers in layer order, with their roles and labels. */
export function focusStops(doc: DesignDoc, layout: ReadonlyMap<string, LayoutEntry> = computeLayout(doc)): FocusStop[] {
  const stops: FocusStop[] = [];
  for (const screen of doc.root) {
    if (!screen.visible) continue;
    const screenName = screen.name || "Screen";
    walkNodes([screen], (node, parent) => {
      if (!node.visible) return;
      if (!layout.has(node.id)) return;
      const role = roleOf(node, parent === null);
      if (!role) return;
      const words = visibleWords(node);
      const label = words || node.name;
      let problem: FocusProblem | undefined;
      if (linkOf(node) !== null && !words) problem = role === "link" ? "link" : "control";
      else if (role === "field" && (!words || GENERIC.test(words)) && GENERIC.test(label.trim())) problem = "field";
      else if (GENERIC.test(label.trim())) problem = "generic";
      stops.push({
        index: stops.length + 1,
        nodeId: node.id,
        name: node.name,
        label,
        role,
        screen: screenName,
        ...(problem ? { problem, issue: ISSUES[problem] } : {}),
      });
    });
  }
  return stops;
}

/** Just ids and numbers, for drawing focus rings in layer order on the canvas. */
export function focusRings(stops: readonly FocusStop[]): Array<{ id: string; index: number; role: FocusRole }> {
  return stops.map((stop) => ({ id: stop.nodeId, index: stop.index, role: stop.role }));
}
