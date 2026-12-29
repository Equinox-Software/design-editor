// Where the selected layer leads.

import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { flowOf, linksOf, type Outcome, screenOfNode, setLinks } from "../../core/flow.ts";
import { type DesignNode, findNode } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { section, selectField } from "../../ui/fields.ts";
import { showGlyph, type Glyph } from "../../ui/glyphs.ts";

export function goToScreen(screen: string, state?: string): void {
  window.dispatchEvent(new CustomEvent("editor:navigate", { detail: { screen, state } }));
}

/** Where the selected layer leads, under which conditions, with a canvas picker. */
export function renderLinkInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const { screens } = flowOf(editor);
  const outcomes = linksOf(node);
  const box = section(container, "Link", { hint: outcomes.map(({ screen }) => screen).join(", ") });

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
    const group = el("div", "link-outcome");
    const set = (values: Partial<Outcome>): void =>
      change((all) => {
        const next = { ...all[index], ...values } as Outcome;
        if (!next.state) delete next.state;
        if (!next.when) delete next.when;
        return Object.assign([...all], { [index]: next });
      });
    const options: Array<[string, string]> = [["", "No link"], ...screens.map((screen) => [screen.id, screen.id] as [string, string])];
    if (target && !screens.some((screen) => screen.id === target)) options.push([target, `${target} (missing)`]);
    const row = el("div", "insp-row");
    const statesOf = (id: string): string[] => screens.find((screen) => screen.id === id)?.states.map((state) => state.name) ?? [];
    row.append(
      selectField("Leads to", options, target, (value) =>
        value
          ? set({ screen: value, state: outcome?.state && statesOf(value).includes(outcome.state) ? outcome.state : undefined })
          : change((all) => all.filter((_, other) => other !== index)),
      ),
      selectField(
        "State it leads to",
        [["", "any state"], ...statesOf(target).map((state) => [state, state] as [string, string])],
        outcome?.state ?? "",
        (value) => outcome && set({ state: value || undefined }),
      ),
    );
    group.append(row);
    if (!outcome) return group;
    const when = el("label", "link-when");
    const input = el("input", "input input-xs");
    Object.assign(input, { value: outcome.when ?? "", placeholder: outcomes.length > 1 ? "the password is wrong" : "always" });
    input.setAttribute("aria-label", "Condition");
    input.addEventListener("change", () => set({ when: input.value.trim() || undefined }));
    when.append("When", input);
    group.append(when);
    return group;
  };
  box.append(...(outcomes.length > 0 ? outcomes : [null]).map(outcomeFields));

  const actions = el("div", "insp-row link-actions");
  actions.append(
    button("pointer", "Pick target", "Pick the target: click a screen on the canvas (L)", () => {
      editor.tool = "link";
      editor.emit();
    }),
  );
  if (outcomes.length > 0) {
    const [{ screen, state }] = outcomes;
    actions.append(
      button("plus", "Another outcome", "Lead somewhere else under another condition", () =>
        change((all) => [...all, { screen: screenOfNode(editor.doc, node.id) ?? screen }]),
      ),
      button("target", "Go to the target", "Go to the target", () => goToScreen(screen, state)),
      button("unlink", "Clear the link", "Clear the link", () => change(() => [])),
    );
  }
  box.append(actions);

  if (outcomes.length === 0) {
    const note = el("div", "jf-insp-note");
    note.textContent = showsShortcuts() ? "Pick a screen, or press L and click one on the canvas." : "Pick a screen.";
    box.append(note);
  }
}
