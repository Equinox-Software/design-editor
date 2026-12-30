// The screen and state a frame stands for.

import { flowOf } from "../../core/flow/flow.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { screenMapOf } from "../../exchange/diagrams/screen-map.ts";
import { el } from "../../ui/dom.ts";
import { checkboxField, textField } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { goToScreen } from "./links.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { m } from "../../paraglide/messages.js";
import { findNode } from "../../core/design/tree.ts";
import { addScreenState, screenIdOf } from "../../core/flow/screens.ts";
import { placeOnMap } from "../../exchange/diagrams/screen-map-picture.ts";

/** Screen id, state, start and state variants - only for root frames. */
export function renderScreenInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  if (node.type !== "frame" || !editor.doc.root.includes(node)) return;
  const box = section(container, m.inspector_screen());

  const place = placeOnMap(screenMapOf(flowOf(editor), editor.doc), screenIdOf(node), { w: 250, h: 170 });
  if (place) {
    const picture = el("div", "screen-place mb-2.5 p-0.5 rounded-lg bg-base-200");
    picture.innerHTML = place.svg;
    const svg = picture.querySelector("svg")!;
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", m.inspector_screen_place({ name: screenIdOf(node) }));
    svg.querySelectorAll<SVGGElement>(".map-screen").forEach((card) => {
      const id = card.querySelector("title")!.textContent;
      if (id === screenIdOf(node)) return;
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.addEventListener("click", () => goToScreen(id));
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter") goToScreen(id);
      });
    });
    box.appendChild(picture);
  }

  box.appendChild(
    textField(m.inspector_screen(), node.screen?.id ?? "", (value) =>
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        const id = value.trim();
        target.screen = { ...target.screen, ...(id ? { id } : { id: undefined }) };
        if (target.screen && Object.values(target.screen).every((entry) => entry === undefined)) delete target.screen;
      }),
    ),
  );

  box.appendChild(
    textField(m.inspector_state(), node.screen?.state ?? "", (value) =>
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        const state = value.trim();
        target.screen = { ...target.screen, ...(state && state !== "default" ? { state } : { state: undefined }) };
        if (target.screen && Object.values(target.screen).every((entry) => entry === undefined)) delete target.screen;
      }),
    ),
  );

  box.appendChild(
    checkboxField(m.inspector_start_screen(), node.screen?.start === true, (value) =>
      editor.update((doc) => {
        for (const frame of doc.root) {
          if (!frame.screen?.start) continue;
          frame.screen.start = false;
        }
        const target = findNode(doc.root, node.id);
        if (!target) return;
        target.screen = { ...target.screen, start: value };
      }),
    ),
  );

  const addRow = el("div", "flex gap-1.5 mt-1.5 [&_input]:flex-1");
  const stateInput = el("input", "input input-sm");
  stateInput.placeholder = m.inspector_new_state();
  stateInput.setAttribute("aria-label", m.inspector_new_state_name());
  const add = el("button", "btn btn-outline btn-sm");
  add.type = "button";
  showGlyph(add, "plus", m.inspector_add_state());
  add.addEventListener("click", () => {
    const state = stateInput.value.trim();
    if (!state) return;
    let created = "";
    editor.update((doc) => {
      created = addScreenState(doc, node.id, state)?.id ?? "";
    });
    if (created) {
      editor.select([created]);
      stateInput.value = "";
    }
  });
  addRow.append(stateInput, add);
  box.appendChild(addRow);
}
