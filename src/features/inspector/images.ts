// The picture or icon of the selected layer.

import { icons } from "../../core/icons/icons.ts";
import { embedImage, IMAGE_URL, imageOf } from "../../core/design/image-embed.ts";
import type { DesignNode, IconRef, ImageFit } from "../../core/design/model.ts";
import { isMuiVariant, MUI_VARIANTS, muiIcon, muiNameOf, type MuiVariant } from "../../core/icons/mui-icons.ts";
import type { Editor } from "../../core/editing/state.ts";
import { parseSvgLayers } from "../../exchange/image/svg-import.ts";
import { SECTION_ACTIONS } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { colorField, ghostButton, labeledSelect, numberField, section, selectField, stepInput, textField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { m } from "../../paraglide/messages.js";
import { findNode, findParent } from "../../core/design/tree.ts";
import { DEFAULT_ICON, iconKey, iconLabel, iconName, parseIconRef } from "../../core/icons/icon-ref.ts";
import { decodeSvgDataUrl } from "../../exchange/image/svg-data-url.ts";

const ICON_STYLES: Record<MuiVariant, () => string> = {
  filled: m.inspector_icon_filled,
  outlined: m.inspector_icon_outlined,
  rounded: m.inspector_icon_rounded,
  sharp: m.inspector_icon_sharp,
  twoTone: m.inspector_icon_two_tone,
};

/** Picture of the selected image layer: upload, replace, fit, crop or convert. */
export function renderImageInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, m.tool_image());
  const url = imageOf(editor.doc, node);
  const preview = el(
    "div",
    "grid place-items-center min-h-30 border border-base-300 rounded-lg bg-base-200 overflow-hidden mb-2 [&_img]:block [&_img]:max-w-full [&_img]:max-h-42.5",
  );
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = node.name;
    preview.appendChild(img);
  } else {
    const icon = el(
      "span",
      "[&_svg]:size-7 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.5] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] [&_svg]:opacity-80 flex flex-col items-center gap-1.5 p-4.5 text-muted text-sm",
    );
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.8 17l5.2-4.4 3.8 3.2 2.6-2.2 3 2.8"/></svg>';
    icon.append(el("span", "", m.inspector_no_picture()));
    preview.appendChild(icon);
  }
  box.appendChild(preview);

  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";
  input.className = "sr-only absolute size-px p-0 -m-px overflow-hidden [clip:rect(0,0,0,0)] whitespace-nowrap";
  input.setAttribute("aria-label", m.inspector_choose_image_aria());
  const error = el("div", "mt-1.5 text-error text-xs leading-[1.4]");
  error.hidden = true;
  const fail = (message: string): void => {
    error.textContent = message;
    error.hidden = false;
  };

  const actions = el("div", SECTION_ACTIONS);
  const pick = ghostButton(url ? m.inspector_replace_image() : m.inspector_choose_image(), m.inspector_choose_image_title(), () => input.click());
  actions.appendChild(pick);
  if (url) {
    actions.appendChild(
      ghostButton(m.inspector_remove_picture(), m.inspector_remove_picture_title(), () =>
        updateSelected(editor, (target) => {
          delete target.image;
        }),
      ),
    );
  }
  box.append(input, actions, error);

  box.appendChild(
    labeledSelect(
      m.inspector_fit(),
      [
        ["contain", m.inspector_fit_contain()],
        ["cover", m.inspector_fit_cover()],
        ["fill", m.inspector_fit_fill()],
      ],
      node.imageFit ?? "contain",
      (value) =>
        updateSelected(editor, (target) => {
          if (value === "contain") delete target.imageFit;
          else target.imageFit = value as ImageFit;
        }),
    ),
  );
  const focus = node.imageFocus ?? { x: 0.5, y: 0.5 };
  const setFocus = (axis: "x" | "y", value: number): void => {
    const next = { ...focus, [axis]: Math.max(0, Math.min(1, value)) };
    updateSelected(editor, (target) => {
      if (next.x === 0.5 && next.y === 0.5) delete target.imageFocus;
      else target.imageFocus = next;
    });
  };
  const focusRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  focusRow.append(
    stepInput(
      numberField(m.inspector_focus_x(), focus.x, (value) => setFocus("x", value)),
      "0.05",
    ),
    stepInput(
      numberField(m.inspector_focus_y(), focus.y, (value) => setFocus("y", value)),
      "0.05",
    ),
  );
  box.appendChild(focusRow);

  const crop = node.imageCrop ?? { x: 0, y: 0, w: 1, h: 1 };
  const setCrop = (axis: "x" | "y" | "w" | "h", value: number): void => {
    const next = { ...crop, [axis]: value };
    const x = Math.max(0, Math.min(1, next.x));
    const y = Math.max(0, Math.min(1, next.y));
    const w = Math.max(0.01, Math.min(1 - x, next.w));
    const h = Math.max(0.01, Math.min(1 - y, next.h));
    updateSelected(editor, (target) => {
      if (x === 0 && y === 0 && w === 1 && h === 1) delete target.imageCrop;
      else
        target.imageCrop = { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, w: Math.round(w * 1000) / 1000, h: Math.round(h * 1000) / 1000 };
    });
  };
  const cropRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  cropRow.append(
    stepInput(
      numberField(m.inspector_crop_x(), crop.x, (value) => setCrop("x", value)),
      "0.05",
    ),
    stepInput(
      numberField(m.inspector_crop_y(), crop.y, (value) => setCrop("y", value)),
      "0.05",
    ),
  );
  const cropRow2 = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  cropRow2.append(
    stepInput(
      numberField(m.inspector_crop_w(), crop.w, (value) => setCrop("w", value)),
      "0.05",
    ),
    stepInput(
      numberField(m.inspector_crop_h(), crop.h, (value) => setCrop("h", value)),
      "0.05",
    ),
  );
  box.append(cropRow, cropRow2);

  if (url) {
    const cropActions = el("div", SECTION_ACTIONS);
    cropActions.appendChild(
      ghostButton(editor.cropId === node.id ? m.inspector_crop_done() : m.inspector_crop(), m.inspector_crop_title(), () => {
        editor.cropId = editor.cropId === node.id ? null : node.id;
        editor.emit();
      }),
    );
    if (node.imageCrop) {
      cropActions.appendChild(
        ghostButton(m.inspector_crop_reset(), m.inspector_crop_reset_title(), () =>
          updateSelected(editor, (target) => {
            delete target.imageCrop;
          }),
        ),
      );
    }
    box.appendChild(cropActions);
  }

  if (url && /^data:image\/svg\+xml/i.test(url)) {
    const convert = ghostButton(m.inspector_to_layers(), m.inspector_to_layers_title(), () => {
      const source = decodeSvgDataUrl(url);
      if (!source) return;
      const parsed = parseSvgLayers(source, { name: node.name, x: node.x, y: node.y, width: node.w, height: node.h });
      if (parsed.fallback || !parsed.frame) {
        window.dispatchEvent(new CustomEvent("editor:toast", { detail: { message: parsed.reason ?? m.inspector_to_layers_failed() } }));
        return;
      }
      const frame = parsed.frame;
      editor.update((doc) => {
        const parent = findParent(doc.root, node.id);
        const siblings = parent ? parent.children : doc.root;
        const index = siblings.findIndex((entry) => entry.id === node.id);
        if (index >= 0) siblings.splice(index, 1, frame);
        else siblings.push(frame);
      });
      editor.select([frame.id]);
    });
    box.appendChild(convert);
  }

  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    error.hidden = true;
    if (file.size > 4_000_000) {
      fail(m.inspector_image_too_large());
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? "");
      if (!IMAGE_URL.test(value)) {
        fail(m.inspector_image_unsupported());
        return;
      }
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        const name = embedImage(doc, file.name, value);
        target.image = name;
        if (!target.name || target.name === "Image") target.name = file.name.replace(/\.[^.]+$/, "");
      });
    };
    reader.onerror = () => fail(m.inspector_image_unreadable());
    reader.readAsDataURL(file);
  });
}

/** Icon, style and color of the selected icon layer. */
export function renderIconInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, m.tool_icon());
  const ref: IconRef = node.icon ?? DEFAULT_ICON;
  const mui = muiNameOf(ref);
  void icons.ensure([ref]);

  const setIcon = (next: IconRef): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target) return;
      target.icon = next;
      target.name = iconName(next);
    });
  };

  const previewRow = el("div", "insp-icon-preview flex items-center gap-2.5 pt-1 pb-2 px-px [&_svg]:size-7 [&_svg]:flex-none [&_svg]:fill-current");
  const preview = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  preview.setAttribute("aria-hidden", "true");
  const glyph = icons.glyph(ref);
  preview.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
  if (glyph) preview.innerHTML = glyph.body;
  const caption = el("span", "text-muted text-xs truncate");
  caption.textContent = node.icon ? iconLabel(ref) : m.inspector_no_icon();
  previewRow.append(preview, caption);
  box.appendChild(previewRow);

  const iconField = textField(
    m.tool_icon(),
    mui?.name ?? iconKey(ref),
    (value) => {
      const next = parseIconRef(mui && !value.includes(":") ? `mui ${value.trim()} ${mui.variant}` : value);
      if (next && value.trim()) setIcon(next);
    },
    m.inspector_icon_example(),
  );
  const options = document.createElement("datalist");
  options.id = "icon-name-options";
  for (const name of icons.muiNames() ?? []) {
    const option = document.createElement("option");
    option.value = name;
    options.appendChild(option);
  }
  iconField.querySelector("input")?.setAttribute("list", options.id);
  iconField.appendChild(options);
  box.appendChild(iconField);

  if (mui) {
    box.appendChild(
      selectField(
        m.inspector_icon_style(),
        MUI_VARIANTS.map((variant) => [variant, ICON_STYLES[variant]()] as [string, string]),
        mui.variant,
        (value) => {
          if (isMuiVariant(value)) setIcon(muiIcon(mui.name, value));
        },
      ),
    );
  }

  box.appendChild(
    colorField(editor, node.textColor, (value) =>
      updateSelected(editor, (target) => {
        target.textColor = value;
      }),
    ),
  );

  const browse = el("button", "btn btn-outline btn-sm");
  browse.type = "button";
  showGlyph(browse, "search", m.inspector_browse_icons());
  browse.addEventListener("click", () => window.dispatchEvent(new CustomEvent("editor:open-icons", { detail: { ref } })));
  box.appendChild(browse);
}
