// The Components list in the Library: ready-made components of the framework,
// and the reusable components of the design.

import { createScreenPicture } from "../../canvas/screen-picture.ts";
import { createComponentLayer } from "../../core/component-layers.ts";
import {
  COMPONENT_GROUPS,
  type ComponentId,
  componentsFor,
  componentsLacking,
  type ComponentSpec,
  type Framework,
  frameworkLabel,
} from "../../core/components.ts";
import { instancesOf, mastersOf } from "../../core/instances.ts";
import { createDoc, createNode, type DesignNode, findNode } from "../../core/model.ts";
import { icons } from "../../core/icons.ts";
import type { Editor } from "../../core/state.ts";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface ComponentHooks {
  jump(id: string): void;
  insert(name: string): void;
  /** Adds a framework component to the canvas. */
  add(component: ComponentId): void;
  /** The framework selected in the project settings. */
  framework(): Framework;
}

const THUMBNAIL = { w: 220, h: 110 };
const KIT_PICTURE = { w: 150, h: 64 };

const head = (title: string, note: string): HTMLElement => {
  const header = el("header", "kit-head");
  header.append(el("h3", "", title), el("small", "", note));
  return header;
};

/** A component as the framework draws it. A frame around it keeps it from being taken for a screen. */
function kitPicture(component: ComponentId, framework: Framework): HTMLElement {
  const layer = createComponentLayer(component);
  const stage = createNode("frame", { name: "Stage", component: "none", fill: "none", w: layer.w + 8, h: layer.h + 8, children: [{ ...layer, x: 4, y: 4 }] });
  const picture = createScreenPicture();
  picture.draw(createDoc(), stage, Math.min(1, KIT_PICTURE.w / stage.w, KIT_PICTURE.h / stage.h), framework);
  const box = el("span", "kit-picture");
  box.setAttribute("aria-hidden", "true");
  box.append(picture.element);
  return box;
}

const fits = (spec: ComponentSpec, wanted: string): boolean => `${spec.label} ${spec.description} ${spec.group}`.toLowerCase().includes(wanted);

interface Kit {
  framework: Framework;
  element: HTMLElement;
  /** Draws the pictures again, now that more icons are loaded. */
  redraw(): void;
}

/** The components of one framework, by what they are for. */
function createKit(framework: Framework, add: (component: ComponentId) => void): Kit {
  const specs = componentsFor(framework);
  const section = el("section", "kit-section");
  const top = head("Add component", `${frameworkLabel(framework)} · click to add to the canvas, or inside the selected frame`);
  const search = el("input", "input input-sm kit-search");
  Object.assign(search, { type: "search", placeholder: `Search ${specs.length} components` });
  search.setAttribute("aria-label", "Search the components");
  top.append(search);

  const items = new Map<ComponentSpec, HTMLElement>();
  const groups = COMPONENT_GROUPS.map((name) => {
    const box = el("section", "kit-group");
    const grid = el("div", "kit-grid");
    for (const spec of specs.filter(({ group }) => group === name)) {
      const item = button("kit-item", "", () => add(spec.id), spec.description);
      item.dataset.component = spec.id;
      item.append(kitPicture(spec.id, framework), el("strong", "", spec.label));
      items.set(spec, item);
      grid.append(item);
    }
    box.append(el("h4", "", name), grid);
    return box;
  });
  const nothing = el("p", "empty-note hidden");

  const lacking = componentsLacking(framework);
  const missing = el("p", "kit-lacking", `${frameworkLabel(framework)} does not have: ${lacking.map(({ label }) => label).join(", ")}.`);
  missing.classList.toggle("hidden", lacking.length === 0);

  search.addEventListener("input", () => {
    const wanted = search.value.trim().toLowerCase();
    let shown = 0;
    for (const [spec, item] of items) {
      const isShown = fits(spec, wanted);
      item.classList.toggle("hidden", !isShown);
      if (isShown) shown += 1;
    }
    for (const group of groups) group.classList.toggle("hidden", !group.querySelector(".kit-item:not(.hidden)"));
    nothing.classList.toggle("hidden", shown > 0);
    const elsewhere = lacking.find((spec) => fits(spec, wanted));
    nothing.textContent = elsewhere
      ? `${frameworkLabel(framework)} has no ${elsewhere.label.toLowerCase()}.`
      : `Nothing here is called “${search.value.trim()}”.`;
  });

  section.append(top, ...groups.filter((group) => group.querySelector(".kit-item")), nothing, missing);
  return {
    framework,
    element: section,
    redraw() {
      for (const [{ id }, item] of items) item.querySelector(".kit-picture")!.replaceWith(kitPicture(id, framework));
    },
  };
}

function reusableCard(editor: Editor, hooks: ComponentHooks, name: string, master: DesignNode): HTMLElement {
  const card = el("article", "component-card");
  const picture = createScreenPicture();
  picture.draw(editor.doc, master, Math.min(1, THUMBNAIL.w / master.w, THUMBNAIL.h / master.h), editor.look);
  const frame = el("div", "component-picture");
  frame.append(picture.element);
  const isLocal = findNode(editor.doc.root, master.id) !== null;
  const count = instancesOf(editor.doc, name).length;
  const actions = el("div", "component-actions");
  actions.append(glyphButton("btn btn-primary btn-sm", "plus", "Insert copy", `Insert a copy of ${name}`, () => hooks.insert(name)));
  if (isLocal) {
    actions.append(glyphButton("btn btn-outline btn-sm", "target", "Go to", "Go to the main version", () => hooks.jump(master.id)));
  }
  card.append(frame, el("strong", "", name), el("small", "", `${count === 1 ? "1 copy" : `${count} copies`}${isLocal ? "" : " · shared library"}`), actions);
  return card;
}

function drawReusable(editor: Editor, hooks: ComponentHooks): HTMLElement {
  const masters = [...mastersOf(editor.doc)].sort(([a], [b]) => a.localeCompare(b));
  const section = el("section", "reusable-section");
  const cards = el("div", "reusable-grid");
  if (masters.length === 0)
    cards.append(
      el(
        "p",
        "empty-note",
        "No reusable components yet. Select a layer on the canvas and choose “Create component” from its menu. Copies of it follow every later change.",
      ),
    );
  cards.append(...masters.map(([name, master]) => reusableCard(editor, hooks, name, master)));
  section.append(head("Reusable components", "Main versions on this canvas; copies stay in sync"), cards);
  return section;
}

/** Draws the list; the result draws it again after changes. The kit stays, with what was searched in it, until the framework changes. */
export function createComponentsView(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: ComponentHooks): () => void {
  let kit: Kit | null = null;
  let iconsDrawn = icons.revision;
  let drawn = "";
  return () => {
    const framework = hooks.framework();
    const key = `${editor.docRevision}:${framework}:${editor.look}:${icons.revision}`;
    if (key === drawn) return;
    drawn = key;
    if (kit?.framework !== framework) kit = createKit(framework, hooks.add);
    else if (iconsDrawn !== icons.revision) kit.redraw();
    iconsDrawn = icons.revision;
    const reusable = drawReusable(editor, hooks);
    if (container.firstElementChild === kit.element) container.lastElementChild!.replaceWith(reusable);
    else container.replaceChildren(kit.element, reusable);
    summary.textContent = `${mastersOf(editor.doc).size} reusable · ${componentsFor(framework).length} ${frameworkLabel(framework)} components`;
  };
}
