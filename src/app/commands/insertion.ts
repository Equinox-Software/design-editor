// Putting new layers on the canvas: components, copies, icons, frames and drawings.

import { type ComponentId, componentLabel } from "../../core/components/components.ts";
import { icons } from "../../core/icons/icons.ts";
import { createNode, type DesignNode, type IconRef } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { dropPlace, moveInto } from "../../core/editing/structure.ts";
import { importSvgIntoDoc, parseSvgLayers } from "../../exchange/image/svg-import.ts";
import { createComponent } from "../../canvas/component-actions.ts";
import { insertCopy, insertKitComponent } from "../../canvas/editing/component-actions.ts";
import { SR_ONLY } from "../../ui/classes.ts";
import { errorMessage } from "../../shared/text.ts";
import type { Camera } from "../shell/camera.ts";
import { $ } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import type { Views } from "../shell/views.ts";
import { m } from "../base/i18n.ts";
import { findNode } from "../../core/design/tree.ts";
import { iconName } from "../../core/icons/icon-ref.ts";

export interface Insertion {
  /** Adds a copy of a component of the design. */
  copy(name: string): void;
  /** Adds a component of the framework. */
  component(component: ComponentId): void;
  /** Gives the selected icon layer another icon, or adds one. */
  icon(ref: IconRef): void;
  /** Asks for an SVG and adds it as layers. */
  pickSvg(): void;
  /** Turns the selection into a component. */
  makeComponent(): void;
}

/** A file field that is only opened from commands. */
function hiddenFileField(accept: string, label: string): HTMLInputElement {
  const field = document.createElement("input");
  Object.assign(field, { type: "file", accept, className: SR_ONLY });
  field.setAttribute("aria-label", label);
  document.body.append(field);
  return field;
}

export function createInsertion(editor: Editor, camera: Camera, views: Views): Insertion {
  /** The middle of the selected frame, else the middle of the free canvas area. */
  const insertionPoint = (): { x: number; y: number } => {
    const ids = editor.selectedIds();
    const entry = ids.length === 1 ? editor.layout().get(ids[0]) : undefined;
    return entry?.node.type === "frame" ? { x: entry.x + entry.w / 2, y: entry.y + entry.h / 2 } : camera.freeCenter();
  };

  /** Adds a layer around a place, inside the frame that is there. */
  const place = (node: DesignNode, at: { x: number; y: number }): void => {
    editor.update((doc) => {
      doc.root.push(node);
      const target = dropPlace(doc, editor.layout(), [node.id], at.x, at.y);
      if (target.parentId !== null || target.index !== undefined) moveInto(doc, [node.id], target);
    });
    editor.select([node.id]);
  };

  const importSvg = (source: string, fileName: string): void => {
    if (!/<svg[\s>]/i.test(source)) {
      toast(m.app_not_svg(), "error");
      return;
    }
    const name = fileName.replace(/\.[^.]+$/, "") || "SVG";
    const { frame, width, height, fallback } = parseSvgLayers(source, { name });
    const center = camera.center();
    const x = Math.round(center.x - width / 2);
    const y = Math.round(center.y - height / 2);
    if (fallback || !frame) {
      let ids: string[] = [];
      editor.update((doc) => {
        ids = importSvgIntoDoc(doc, source, { name, x, y, width, height }).ids;
      });
      if (ids.length > 0) editor.select(ids);
      toast(m.canvas_svg_as_image(), "warning");
      return;
    }
    place(Object.assign(frame, { x, y }), center);
    toast(m.canvas_svg_imported({ name }), "success");
  };

  const svgField = hiddenFileField(".svg,image/svg+xml", m.app_svg_choose());
  svgField.addEventListener("change", async () => {
    const file = svgField.files?.[0];
    if (!file) return;
    try {
      importSvg(await file.text(), file.name);
    } catch (error) {
      toast(m.app_svg_unreadable({ error: errorMessage(error) }), "error");
    }
    svgField.value = "";
  });

  $<HTMLButtonElement>("#add-frame").addEventListener("click", () => {
    const { x, y } = camera.center();
    const frame = createNode("frame", { x: Math.round(x - 240), y: Math.round(y - 160), w: 480, h: 320 });
    editor.update((doc) => {
      doc.root.push(frame);
    });
    editor.select([frame.id]);
  });

  $<HTMLButtonElement>("#add-token").addEventListener("click", () => {
    const palette = ["#4f6bf0", "#f2b84b", "#4caf7d", "#d96c4f", "#8b5cf6", "#1b1b1a"];
    const count = Object.keys(editor.doc.tokens).length;
    let name = `color-${count + 1}`;
    while (editor.doc.tokens[name] !== undefined) name = `${name}-x`;
    editor.update((doc) => {
      doc.tokens[name] = palette[count % palette.length];
    });
    views.open("tokens");
  });

  return {
    copy(name) {
      if (insertCopy(editor, name, insertionPoint()) === null) toast(m.app_component_missing({ name }), "warning");
    },
    component(component) {
      const at = insertionPoint();
      views.open("canvas");
      insertKitComponent(editor, component, at);
      toast(m.app_component_added({ name: componentLabel(component) }), "success");
    },
    icon(ref) {
      icons.rememberIcon(ref);
      const ids = editor.selectedIds();
      if (ids.length === 1 && findNode(editor.doc.root, ids[0])?.type === "icon") {
        editor.update((doc) => {
          const target = findNode(doc.root, ids[0]);
          if (target) Object.assign(target, { icon: ref, name: iconName(ref) });
        });
        return;
      }
      const at = camera.center();
      place(createNode("icon", { x: Math.round(at.x - 12), y: Math.round(at.y - 12), icon: ref, name: iconName(ref) }), at);
    },
    pickSvg: () => svgField.click(),
    makeComponent() {
      const obstacle = createComponent(editor);
      toast(obstacle ?? m.app_component_created(), obstacle ? "warning" : "success");
    },
  };
}
