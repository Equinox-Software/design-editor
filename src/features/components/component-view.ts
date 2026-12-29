// Actions on reusable components, and the Components list in the Library.

import { createScreenPicture } from "../../canvas/screen-picture.ts";
import { type ComponentId, componentsFor, type Framework, frameworkLabel } from "../../core/components.ts";
import { instancesOf, mastersOf } from "../../core/instances.ts";
import { findNode } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { showGlyph } from "../../ui/glyphs.ts";

export interface ComponentHooks {
  jump(id: string): void;
  insert(name: string): void;
  /** Adds a framework component to the canvas. */
  add(component: ComponentId): void;
  /** The framework selected in the project settings. */
  framework(): Framework;
}

const THUMBNAIL = { w: 220, h: 110 };
const drawn = new WeakMap<HTMLElement, string>();

export function renderComponents(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: ComponentHooks): void {
  const framework = hooks.framework();
  const key = `${editor.docRevision}:${framework}`;
  if (drawn.get(container) === key && container.childElementCount > 0) return;
  drawn.set(container, key);
  const masters = [...mastersOf(editor.doc)].sort(([a], [b]) => a.localeCompare(b));
  const kit = componentsFor(framework);
  summary.textContent = `${masters.length} reusable · ${kit.length} ${frameworkLabel(framework)} components`;

  const sections: HTMLElement[] = [];

  const library = document.createElement("section");
  library.className = "kit-section";
  const libraryHead = document.createElement("header");
  libraryHead.className = "kit-head";
  const libraryTitle = document.createElement("h3");
  libraryTitle.textContent = "Add component";
  const libraryNote = document.createElement("small");
  libraryNote.textContent = `${frameworkLabel(framework)} · click to add to the canvas, or inside the selected frame`;
  libraryHead.append(libraryTitle, libraryNote);
  const grid = document.createElement("div");
  grid.className = "kit-grid";
  for (const spec of kit) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "kit-item";
    item.dataset.component = spec.id;
    item.title = spec.description;
    const name = document.createElement("strong");
    name.textContent = spec.label;
    const description = document.createElement("small");
    description.textContent = spec.description;
    item.append(name, description);
    item.addEventListener("click", () => hooks.add(spec.id));
    grid.appendChild(item);
  }
  library.append(libraryHead, grid);
  sections.push(library);

  const reusable = document.createElement("section");
  reusable.className = "reusable-section";
  const reusableHead = document.createElement("header");
  reusableHead.className = "kit-head";
  const reusableTitle = document.createElement("h3");
  reusableTitle.textContent = "Reusable components";
  const reusableNote = document.createElement("small");
  reusableNote.textContent = "Main versions on this canvas; copies stay in sync";
  reusableHead.append(reusableTitle, reusableNote);
  reusable.appendChild(reusableHead);
  const cards = document.createElement("div");
  cards.className = "reusable-grid";
  if (masters.length === 0) {
    const note = document.createElement("p");
    note.className = "empty-note";
    note.textContent = "No reusable components yet. Select a layer on the canvas and choose “Create component” from its menu. Copies of it follow every later change.";
    cards.appendChild(note);
  }
  cards.append(
    ...masters.map(([name, master]) => {
      const card = document.createElement("article");
      card.className = "component-card";
      const picture = createScreenPicture();
      picture.draw(editor.doc, master, Math.min(1, THUMBNAIL.w / master.w, THUMBNAIL.h / master.h), editor.look);
      const frame = document.createElement("div");
      frame.className = "component-picture";
      frame.appendChild(picture.element);
      const local = findNode(editor.doc.root, master.id) !== null;
      const title = document.createElement("strong");
      title.textContent = name;
      const count = instancesOf(editor.doc, name).length;
      const uses = document.createElement("small");
      uses.textContent = `${count === 1 ? "1 copy" : `${count} copies`}${local ? "" : " · shared library"}`;
      const actions = document.createElement("div");
      actions.className = "component-actions";
      const button = (label: string, className: string, run: () => void): void => {
        const element = document.createElement("button");
        element.type = "button";
        element.className = className;
        element.textContent = label;
        element.addEventListener("click", run);
        actions.appendChild(element);
      };
      button("Insert copy", "primary-btn", () => hooks.insert(name));
      if (local) {
        button("Go to", "ghost-btn", () => hooks.jump(master.id));
        showGlyph(actions.lastElementChild as HTMLButtonElement, "target", "Go to the main version");
      }
      card.append(frame, title, uses, actions);
      return card;
    }),
  );
  reusable.appendChild(cards);
  sections.push(reusable);
  container.replaceChildren(...sections);
}
