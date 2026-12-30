// The Components list in the Library: ready-made components of the framework,
// and the reusable components of the design.

import { createScreenPicture } from "../../canvas/screen-picture.ts";
import { createComponentLayer } from "../../core/components/component-layers.ts";
import {
  COMPONENT_GROUPS,
  type ComponentId,
  componentsFor,
  componentsLacking,
  type ComponentSpec,
  type Framework,
  frameworkLabel,
} from "../../core/components/components.ts";
import { mastersOf } from "../../core/components/instances.ts";
import { createDoc, createNode, type DesignNode } from "../../core/design/model.ts";
import { icons } from "../../core/icons/icons.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { findNode } from "../../core/design/tree.ts";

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

const head = (title: string): HTMLElement => {
  const header = el("header", "flex items-baseline gap-2 flex-wrap [&_h3]:m-0 [&_h3]:text-base [&_h3]:font-[650]");
  header.append(el("h3", "", title));
  return header;
};

/** A component as the framework draws it. A frame around it keeps it from being taken for a screen. */
function kitPicture(component: ComponentId, framework: Framework): HTMLElement {
  const layer = createComponentLayer(component);
  const stage = createNode("frame", { name: "Stage", component: "none", fill: "none", w: layer.w + 8, h: layer.h + 8, children: [{ ...layer, x: 4, y: 4 }] });
  const picture = createScreenPicture();
  picture.draw(createDoc(), stage, Math.min(1, KIT_PICTURE.w / stage.w, KIT_PICTURE.h / stage.h), framework);
  const box = el("span", "kit-picture grid place-items-center h-19 overflow-hidden rounded-lg bg-[color:#f6f7f9] pointer-events-none");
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
  const section = el("section", "flex flex-col gap-2.5");
  const top = head(frameworkLabel(framework));
  const search = el("input", "input input-sm kit-search flex-1 max-w-65 ml-auto");
  Object.assign(search, { type: "search", placeholder: m.components_search() });
  search.setAttribute("aria-label", m.components_search_label());
  top.append(search);

  const items = new Map<ComponentSpec, HTMLElement>();
  const groups = COMPONENT_GROUPS.map((name) => {
    const box = el("section", "[&_h4]:mt-1 [&_h4]:mb-1.5 [&_h4]:mx-0 [&_h4]:text-muted [&_h4]:text-xs [&_h4]:font-semibold");
    const grid = el("div", "grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-2");
    for (const spec of specs.filter(({ group }) => group === name)) {
      const item = button(
        "kit-item flex flex-col gap-1.75 pt-1.5 pb-2 px-1.5 overflow-hidden border border-base-300 rounded-lg bg-base-100 text-base-content text-left hover:border-primary hover:bg-primary-soft focus-visible:border-primary focus-visible:bg-primary-soft [&_strong]:py-0 [&_strong]:px-1 [&_strong]:text-base [&_strong]:font-semibold",
        "",
        () => add(spec.id),
        spec.description,
      );
      item.dataset.component = spec.id;
      item.append(kitPicture(spec.id, framework), el("strong", "", spec.label));
      items.set(spec, item);
      grid.append(item);
    }
    box.append(el("h4", "", name), grid);
    return box;
  });
  const nothing = el("p", "empty-note hidden pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]");

  const lacking = componentsLacking(framework);
  const missing = el(
    "p",
    "kit-lacking max-w-[80ch] m-0 text-muted text-sm leading-[1.5]",
    m.components_lacking({ framework: frameworkLabel(framework), components: lacking.map(({ label }) => label).join(", ") }),
  );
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
      ? m.components_lacks({ framework: frameworkLabel(framework), component: elsewhere.label.toLowerCase() })
      : m.components_no_match({ query: search.value.trim() });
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
  const card = el(
    "article",
    "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 p-2.5 border border-base-300 rounded-xl text-base [&_strong]:overflow-hidden [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap [&_small]:text-muted",
  );
  const picture = createScreenPicture();
  picture.draw(editor.doc, master, Math.min(1, THUMBNAIL.w / master.w, THUMBNAIL.h / master.h), editor.look);
  const frame = el("div", "col-span-full grid place-items-center h-36.5 rounded-lg bg-canvas overflow-hidden");
  frame.append(picture.element);
  const isLocal = findNode(editor.doc.root, master.id) !== null;
  const actions = el("div", "col-span-full flex gap-1.5");
  actions.append(glyphButton("btn btn-primary btn-sm", "plus", m.components_insert(), m.components_insert_of({ name }), () => hooks.insert(name)));
  if (isLocal) {
    actions.append(glyphButton("btn btn-outline btn-sm", "target", m.cmd_go_to(), m.components_go_to_main(), () => hooks.jump(master.id)));
  }
  card.append(frame, el("strong", "", name), ...(isLocal ? [] : [el("small", "", m.components_shared())]), actions);
  return card;
}

function drawReusable(editor: Editor, hooks: ComponentHooks): HTMLElement {
  const masters = [...mastersOf(editor.doc)].sort(([a], [b]) => a.localeCompare(b));
  const section = el("section", "flex flex-col gap-2.5");
  const cards = el("div", "grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3");
  if (masters.length === 0) cards.append(el("p", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.components_none()));
  cards.append(...masters.map(([name, master]) => reusableCard(editor, hooks, name, master)));
  section.append(head(m.components_reusable()), cards);
  return section;
}

/** Draws the list; the result draws it again after changes. The kit stays, with what was searched in it, until the framework changes. */
export function createComponentsView(editor: Editor, container: HTMLElement, hooks: ComponentHooks): () => void {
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
  };
}
