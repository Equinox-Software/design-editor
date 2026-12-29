// How the selected layer behaves at other viewport sizes.

import { componentLabel, componentOf, componentsFor, type Framework, frameworkLabel, supportsComponent } from "../../core/components.ts";
import { type DesignNode, DEVICES, findParent, RESIZE_X, RESIZE_Y, type ResizeRule } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { horizontalRule, verticalRule } from "../../core/viewport.ts";
import { el } from "../../ui/dom.ts";
import { section, selectField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";

/** How the layer behaves at other viewport sizes, and which component it is. */
export function renderResponsiveInspector(editor: Editor, container: HTMLElement, node: DesignNode, framework: Framework): void {
  const parent = findParent(editor.doc.root, node.id);
  const isMissing = node.component !== undefined && node.component !== "none" && !supportsComponent(framework, node.component);
  const hint = [node.hideOn?.length ? `not on ${node.hideOn.join(", ")}` : "", node.component ? componentLabel(node.component) : ""]
    .filter(Boolean)
    .join(" · ");
  const box = section(container, "Responsive", { open: isMissing || node.resize !== undefined || hint !== "", hint });
  if (parent) {
    const setRule = (axis: "x" | "y", value: string): void =>
      updateSelected(editor, (target) => {
        const rule = { ...target.resize } as Record<"x" | "y", string | undefined>;
        if (value) rule[axis] = value;
        else delete rule[axis];
        if (rule.x || rule.y) target.resize = rule as ResizeRule;
        else delete target.resize;
      });
    const auto = parent.stack
      ? { x: "Auto", y: "Auto" }
      : { x: `Auto (${horizontalRule(parent.w, { ...node, resize: undefined })})`, y: `Auto (${verticalRule(parent.h, { ...node, resize: undefined })})` };
    const row = el("div", "insp-row");
    for (const [axis, rules, label] of [
      ["x", RESIZE_X, "Horizontal"],
      ["y", RESIZE_Y, "Vertical"],
    ] as const) {
      const field = selectField(
        `${label} resizing`,
        [["", auto[axis]], ...rules.map((rule) => [rule, rule[0].toUpperCase() + rule.slice(1)] as [string, string])],
        node.resize?.[axis] ?? "",
        (value) => setRule(axis, value),
      );
      field.title = `${label}: what the layer does when its parent gets another size`;
      row.appendChild(field);
    }
    box.appendChild(row);

    const hide = el("div", "seg");
    hide.setAttribute("role", "group");
    hide.setAttribute("aria-label", "Show on");
    for (const device of DEVICES) {
      const shown = !node.hideOn?.includes(device);
      const button = el("button", shown ? "active" : "");
      button.type = "button";
      button.textContent = device[0].toUpperCase() + device.slice(1);
      button.title = shown ? `Shown on ${device}, click to hide it there` : `Hidden on ${device}`;
      button.setAttribute("aria-pressed", String(shown));
      button.addEventListener("click", () =>
        updateSelected(editor, (target) => {
          const hidden = new Set(target.hideOn);
          if (!hidden.delete(device)) hidden.add(device);
          if (hidden.size > 0) target.hideOn = DEVICES.filter((entry) => hidden.has(entry));
          else delete target.hideOn;
        }),
      );
      hide.appendChild(button);
    }
    box.appendChild(hide);
  }

  const recognized = componentOf({ ...node, component: undefined }, parent === null);
  const frameworkName = frameworkLabel(framework);
  const autoLabel =
    recognized === null ? "none" : supportsComponent(framework, recognized) ? recognized : `${componentLabel(recognized)} (not in ${frameworkName})`;
  const available = componentsFor(framework).map((spec) => [spec.id, spec.label] as [string, string]);
  const current =
    node.component && node.component !== "none" && !supportsComponent(framework, node.component)
      ? [[node.component, `${componentLabel(node.component)} (not in ${frameworkName})`] as [string, string]]
      : [];
  const component = selectField(
    "Component",
    [["", `Component: auto (${autoLabel})`], ...available, ...current, ["none", "No component"]],
    node.component ?? "",
    (value) =>
      updateSelected(editor, (target) => {
        if (value) target.component = value;
        else delete target.component;
      }),
  );
  component.title = `What the layer is drawn as in the ${frameworkName} framework`;
  box.appendChild(component);
  if (node.component && node.component !== "none" && !supportsComponent(framework, node.component)) {
    const warning = el("small", "framework-missing");
    warning.textContent = `${frameworkName} does not have a ${componentLabel(node.component).toLowerCase()} - pick a supported component or switch the project framework.`;
    box.appendChild(warning);
  }
}
