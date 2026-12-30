// How the selected layer behaves at other viewport sizes.

import { componentLabel, componentOf, componentsFor, type Framework, frameworkLabel, supportsComponent } from "../../core/components/components.ts";
import { type DesignNode, DEVICES, RESIZE_X, RESIZE_Y, type ResizeRule } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { FRAMEWORK_MISSING, SEGMENTS } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { deviceInText, deviceName } from "../../ui/device-names.ts";
import { selectField } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { updateSelected } from "./selection.ts";
import { m } from "../../paraglide/messages.js";
import { findParent } from "../../core/design/tree.ts";
import { horizontalRule, verticalRule } from "../../core/geometry/resize-rules.ts";

const RULES: Record<(typeof RESIZE_X | typeof RESIZE_Y)[number], () => string> = {
  left: m.inspector_rule_left,
  center: m.inspector_rule_center,
  right: m.inspector_rule_right,
  top: m.inspector_rule_top,
  bottom: m.inspector_rule_bottom,
  stretch: m.inspector_rule_stretch,
};
const autoRule = (rule: keyof typeof RULES): string => m.inspector_auto_rule({ rule: RULES[rule]().toLowerCase() });

/** How the layer behaves at other viewport sizes, and which component it is. */
export function renderResponsiveInspector(editor: Editor, container: HTMLElement, node: DesignNode, framework: Framework): void {
  const parent = findParent(editor.doc.root, node.id);
  const isMissing = node.component !== undefined && node.component !== "none" && !supportsComponent(framework, node.component);
  const hint = [
    node.hideOn?.length ? m.inspector_not_on({ devices: node.hideOn.map(deviceInText).join(", ") }) : "",
    node.component ? componentLabel(node.component) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const box = section(container, m.inspector_responsive(), { open: isMissing || node.resize !== undefined || hint !== "", hint });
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
      ? { x: m.inspector_auto(), y: m.inspector_auto() }
      : {
          x: autoRule(horizontalRule(parent.w, { ...node, resize: undefined })),
          y: autoRule(verticalRule(parent.h, { ...node, resize: undefined })),
        };
    const row = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
    for (const [axis, rules, label, title] of [
      ["x", RESIZE_X, m.inspector_resize_x(), m.inspector_resize_x_title()],
      ["y", RESIZE_Y, m.inspector_resize_y(), m.inspector_resize_y_title()],
    ] as const) {
      const field = selectField(
        label,
        [["", auto[axis]], ...rules.map((rule) => [rule, RULES[rule]()] as [string, string])],
        node.resize?.[axis] ?? "",
        (value) => setRule(axis, value),
      );
      field.title = title;
      row.appendChild(field);
    }
    box.appendChild(row);

    const hide = el("div", SEGMENTS);
    hide.setAttribute("role", "group");
    hide.setAttribute("aria-label", m.inspector_show_on());
    for (const device of DEVICES) {
      const shown = !node.hideOn?.includes(device);
      const button = el("button", shown ? "active" : "");
      button.type = "button";
      button.textContent = deviceName(device);
      button.title = shown ? m.inspector_shown_on({ device: deviceInText(device) }) : m.inspector_hidden_on({ device: deviceInText(device) });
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
  const notIn = (component: string): string => m.inspector_component_not_in({ name: componentLabel(component), framework: frameworkName });
  const autoLabel =
    recognized === null
      ? m.inspector_component_auto_none()
      : m.inspector_component_auto({ name: supportsComponent(framework, recognized) ? recognized : notIn(recognized) });
  const available = componentsFor(framework).map((spec) => [spec.id, spec.label] as [string, string]);
  const current =
    node.component && node.component !== "none" && !supportsComponent(framework, node.component)
      ? [[node.component, notIn(node.component)] as [string, string]]
      : [];
  const component = selectField(
    m.inspector_component(),
    [["", autoLabel], ...available, ...current, ["none", m.inspector_component_none()]],
    node.component ?? "",
    (value) =>
      updateSelected(editor, (target) => {
        if (value) target.component = value;
        else delete target.component;
      }),
  );
  component.title = m.inspector_component_title({ framework: frameworkName });
  box.appendChild(component);
  if (node.component && node.component !== "none" && !supportsComponent(framework, node.component)) {
    const warning = el("small", FRAMEWORK_MISSING);
    warning.textContent = m.inspector_component_lacking({
      framework: frameworkName,
      name: componentLabel(node.component).toLowerCase(),
    });
    box.appendChild(warning);
  }
}
