// The picture of the selected layer: choose, fit, crop or turn it into layers.

import type { DesignNode, ImageFit } from "../../core/design/model.ts";
import { imageOf } from "../../core/design/image-embed.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { SECTION_ACTIONS, SR_ONLY } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { fieldPair, ghostButton, labeledSelect, numberField, stepInput } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { type Crop, isSvg, pictureToLayers, readPicture, setCrop, setFocus, WHOLE } from "./picture-edits.ts";
import { setsSelected, updateSelected } from "./selection.ts";

const FRAME =
  "grid place-items-center min-h-30 border border-base-300 rounded-lg bg-base-200 overflow-hidden mb-2 [&_img]:block [&_img]:max-w-full [&_img]:max-h-42.5";
const NO_PICTURE =
  "[&_svg]:size-7 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.5] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] [&_svg]:opacity-80 flex flex-col items-center gap-1.5 p-4.5 text-muted text-sm";
const NO_PICTURE_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.8 17l5.2-4.4 3.8 3.2 2.6-2.2 3 2.8"/></svg>';
const STEP = "0.05";

function preview(name: string, url: string | null): HTMLElement {
  const frame = el("div", FRAME);
  if (url) {
    frame.append(Object.assign(el("img"), { src: url, alt: name }));
    return frame;
  }
  const empty = el("span", NO_PICTURE);
  empty.innerHTML = NO_PICTURE_ICON;
  empty.append(el("span", "", m.inspector_no_picture()));
  frame.append(empty);
  return frame;
}

/** The buttons to choose or remove the picture, and what went wrong with a file. */
function fileFields(editor: Editor, node: DesignNode, hasPicture: boolean): HTMLElement[] {
  const error = el("div", "mt-1.5 text-error text-xs leading-[1.4]");
  error.hidden = true;
  const input = el("input", SR_ONLY);
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";
  input.setAttribute("aria-label", m.inspector_choose_image_aria());
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    error.hidden = true;
    void readPicture(editor, node.id, file).catch((cause: Error) => {
      error.textContent = cause.message;
      error.hidden = false;
      input.value = "";
    });
  });

  const actions = el("div", SECTION_ACTIONS);
  const choose = hasPicture ? m.inspector_replace_image() : m.inspector_choose_image();
  actions.append(ghostButton(choose, m.inspector_choose_image_title(), () => input.click()));
  if (hasPicture) {
    const remove = (): void => updateSelected(editor, (target) => void delete target.image);
    actions.append(ghostButton(m.inspector_remove_picture(), m.inspector_remove_picture_title(), remove));
  }
  return [input, actions, error];
}

const fitField = (editor: Editor, fit: ImageFit = "contain"): HTMLElement =>
  labeledSelect(
    m.inspector_fit(),
    [
      ["contain", m.inspector_fit_contain()],
      ["cover", m.inspector_fit_cover()],
      ["fill", m.inspector_fit_fill()],
    ],
    fit,
    setsSelected(editor, (target, value) => {
      if (value === "contain") delete target.imageFit;
      else target.imageFit = value as ImageFit;
    }),
  );

/** Shares of the picture, from 0 to 1. */
function shareFields(editor: Editor, node: DesignNode): HTMLElement[] {
  const share = (label: string, value: number, change: (value: number) => void): HTMLElement => stepInput(numberField(label, value, change), STEP);
  const focus = node.imageFocus ?? { x: 0.5, y: 0.5 };
  const focusOn = (axis: "x" | "y") => setsSelected<number>(editor, (target, value) => setFocus(target, { ...focus, [axis]: value }));
  const crop = node.imageCrop ?? WHOLE;
  const cropTo = (side: keyof Crop) => setsSelected<number>(editor, (target, value) => setCrop(target, { ...crop, [side]: value }));
  return [
    fieldPair(share(m.inspector_focus_x(), focus.x, focusOn("x")), share(m.inspector_focus_y(), focus.y, focusOn("y"))),
    fieldPair(share(m.inspector_crop_x(), crop.x, cropTo("x")), share(m.inspector_crop_y(), crop.y, cropTo("y"))),
    fieldPair(share(m.inspector_crop_w(), crop.w, cropTo("w")), share(m.inspector_crop_h(), crop.h, cropTo("h"))),
  ];
}

function cropActions(editor: Editor, node: DesignNode): HTMLElement {
  const isCropping = editor.cropId === node.id;
  const toggle = (): void => {
    editor.cropId = editor.cropId === node.id ? null : node.id;
    editor.emit();
  };
  const actions = el("div", SECTION_ACTIONS);
  actions.append(ghostButton(isCropping ? m.inspector_crop_done() : m.inspector_crop(), m.inspector_crop_title(), toggle));
  if (node.imageCrop) {
    const reset = (): void => updateSelected(editor, (target) => void delete target.imageCrop);
    actions.append(ghostButton(m.inspector_crop_reset(), m.inspector_crop_reset_title(), reset));
  }
  return actions;
}

function convert(editor: Editor, node: DesignNode, url: string): void {
  const problem = pictureToLayers(editor, node, url);
  if (problem) window.dispatchEvent(new CustomEvent("editor:toast", { detail: { message: problem } }));
}

export function renderImageInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const url = imageOf(editor.doc, node);
  const box = section(container, m.tool_image());
  box.append(preview(node.name, url), ...fileFields(editor, node, Boolean(url)), fitField(editor, node.imageFit), ...shareFields(editor, node));
  if (!url) return;
  box.append(cropActions(editor, node));
  if (isSvg(url)) box.append(ghostButton(m.inspector_to_layers(), m.inspector_to_layers_title(), () => convert(editor, node, url)));
}
