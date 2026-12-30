// Where the selected layer leads.

import { flowOf } from "../../core/flow/flow.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { el } from "../../ui/dom.ts";
import { selectField } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { type Glyph, showGlyph } from "../../ui/glyphs.ts";
import { m } from "../../paraglide/messages.js";
import { findNode } from "../../core/design/tree.ts";
import { linksOf, type Outcome, setLinks } from "../../core/flow/links.ts";
import { screenOfNode } from "../../core/flow/screens.ts";

export function goToScreen(screen: string, state?: string): void {
  window.dispatchEvent(new CustomEvent("editor:navigate", { detail: { screen, state } }));
}

/** Where the selected layer leads, under which conditions, with a canvas picker. */
export function renderLinkInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const { screens } = flowOf(editor);
  const outcomes = linksOf(node);
  const box = section(container, m.inspector_link(), { hint: outcomes.map(({ screen }) => screen).join(", ") });

  const change = (run: (outcomes: Outcome[]) => Outcome[]): void =>
    editor.update((doc) => {
      const selected = findNode(doc.root, node.id);
      if (selected) setLinks(selected, run(linksOf(selected)));
    });
  const button = (name: Glyph, label: string, title: string, run: () => void): HTMLButtonElement => {
    const made = el("button", "btn btn-outline btn-sm");
    made.type = "button";
    showGlyph(made, name, label, title);
    made.addEventListener("click", run);
    return made;
  };

  const outcomeFields = (outcome: Outcome | null, index: number): HTMLElement => {
    const target = outcome?.screen ?? "";
    const group = el(
      "div",
      "link-outcome flex flex-col gap-1.5 [.link-outcome+&]:mt-1 [.link-outcome+&]:pt-2.5 [.link-outcome+&]:border-t [.link-outcome+&]:border-dashed [.link-outcome+&]:border-t-base-300",
    );
    const set = (values: Partial<Outcome>): void =>
      change((all) => {
        const next = { ...all[index], ...values };
        if (!next.state) delete next.state;
        if (!next.when) delete next.when;
        return Object.assign([...all], { [index]: next });
      });
    const options: Array<[string, string]> = [["", m.inspector_link_none()], ...screens.map((screen) => [screen.id, screen.id] as [string, string])];
    if (target && !screens.some((screen) => screen.id === target)) options.push([target, m.inspector_missing({ name: target })]);
    const row = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
    const statesOf = (id: string): string[] => screens.find((screen) => screen.id === id)?.states.map((state) => state.name) ?? [];
    row.append(
      selectField(m.inspector_link_to(), options, target, (value) =>
        value
          ? set({ screen: value, state: outcome?.state && statesOf(value).includes(outcome.state) ? outcome.state : undefined })
          : change((all) => all.filter((_, other) => other !== index)),
      ),
      selectField(
        m.inspector_link_state(),
        [["", m.inspector_link_any_state()], ...statesOf(target).map((state) => [state, state] as [string, string])],
        outcome?.state ?? "",
        (value) => outcome && set({ state: value || undefined }),
      ),
    );
    group.append(row);
    if (!outcome) return group;
    const when = el("label", "[&_input]:w-full flex items-center gap-1.5 text-muted text-sm [&_input]:flex-1 [&_input]:min-w-0");
    const input = el("input", "input input-xs");
    Object.assign(input, { value: outcome.when ?? "", placeholder: outcomes.length > 1 ? m.inspector_link_condition_example() : m.inspector_link_always() });
    input.setAttribute("aria-label", m.inspector_link_condition());
    input.addEventListener("change", () => set({ when: input.value.trim() || undefined }));
    when.append(m.inspector_link_when(), input);
    group.append(when);
    return group;
  };
  box.append(...(outcomes.length > 0 ? outcomes : [null]).map(outcomeFields));

  const actions = el("div", "grid gap-1.5 grid-cols-[auto_1fr_1fr] flex-nowrap");
  actions.append(
    button("pointer", m.inspector_link_pick(), m.inspector_link_pick_title(), () => {
      editor.tool = "link";
      editor.emit();
    }),
  );
  if (outcomes.length > 0) {
    const [{ screen, state }] = outcomes;
    actions.append(
      button("plus", m.inspector_link_add(), m.inspector_link_add_title(), () =>
        change((all) => [...all, { screen: screenOfNode(editor.doc, node.id) ?? screen }]),
      ),
      button("target", m.inspector_link_go(), m.inspector_link_go(), () => goToScreen(screen, state)),
      button("unlink", m.inspector_link_clear(), m.inspector_link_clear(), () => change(() => [])),
    );
  }
  box.append(actions);
}
