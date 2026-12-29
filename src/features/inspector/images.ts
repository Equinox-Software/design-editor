// The picture or icon of the selected layer.

import { iconKey, iconLabel, iconName, icons, parseIconRef } from "../../core/icons.ts";
import { embedImage } from "../../core/image-embed.ts";
import { type DesignNode, findNode, findParent, type IconRef, IMAGE_URL, type ImageFit, imageOf } from "../../core/model.ts";
import { isMuiVariant, MUI_VARIANT_LABELS, MUI_VARIANTS, muiIcon, muiNameOf } from "../../core/mui-icons.ts";
import type { Editor } from "../../core/state.ts";
import { decodeSvgDataUrl, parseSvgLayers } from "../../exchange/svg-import.ts";
import { el } from "../../ui/dom.ts";
import { colorField, ghostButton, labeledSelect, numberField, section, selectField, stepInput, textField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";
import { showGlyph } from "../../ui/glyphs.ts";

/** Picture of the selected image layer: upload, replace, fit, crop or convert. */
export function renderImageInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "Image");
  const url = imageOf(editor.doc, node);
  const preview = el("div", "insp-image-preview");
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = node.name;
    preview.appendChild(img);
  } else {
    const icon = el("span", "insp-image-empty");
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.8 17l5.2-4.4 3.8 3.2 2.6-2.2 3 2.8"/></svg><span>No picture yet</span>';
    preview.appendChild(icon);
  }
  box.appendChild(preview);

  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";
  input.className = "sr-only";
  input.setAttribute("aria-label", "Choose an image");
  const error = el("div", "insp-image-error");
  error.hidden = true;
  const fail = (message: string): void => {
    error.textContent = message;
    error.hidden = false;
  };

  const actions = el("div", "insp-actions");
  const pick = ghostButton(url ? "Replace image…" : "Choose image…", "Embed a picture in the design", () => input.click());
  actions.appendChild(pick);
  if (url) {
    actions.appendChild(
      ghostButton("Remove picture", "Remove the embedded picture", () =>
        updateSelected(editor, (target) => {
          delete target.image;
        }),
      ),
    );
  }
  box.append(input, actions, error);

  box.appendChild(
    labeledSelect(
      "Fit",
      [
        ["contain", "Contain"],
        ["cover", "Cover"],
        ["fill", "Stretch"],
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
  const focusRow = el("div", "insp-row");
  focusRow.append(
    stepInput(
      numberField("Focus X", focus.x, (value) => setFocus("x", value)),
      "0.05",
    ),
    stepInput(
      numberField("Focus Y", focus.y, (value) => setFocus("y", value)),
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
  const cropRow = el("div", "insp-row");
  cropRow.append(
    stepInput(
      numberField("Crop X", crop.x, (value) => setCrop("x", value)),
      "0.05",
    ),
    stepInput(
      numberField("Crop Y", crop.y, (value) => setCrop("y", value)),
      "0.05",
    ),
  );
  const cropRow2 = el("div", "insp-row");
  cropRow2.append(
    stepInput(
      numberField("Crop W", crop.w, (value) => setCrop("w", value)),
      "0.05",
    ),
    stepInput(
      numberField("Crop H", crop.h, (value) => setCrop("h", value)),
      "0.05",
    ),
  );
  box.append(cropRow, cropRow2);

  if (url) {
    const cropActions = el("div", "insp-actions");
    cropActions.appendChild(
      ghostButton(editor.cropId === node.id ? "Done cropping" : "Crop on canvas", "Drag the crop handles on the canvas", () => {
        editor.cropId = editor.cropId === node.id ? null : node.id;
        editor.emit();
      }),
    );
    if (node.imageCrop) {
      cropActions.appendChild(
        ghostButton("Reset crop", "Show the whole picture again", () =>
          updateSelected(editor, (target) => {
            delete target.imageCrop;
          }),
        ),
      );
    }
    box.appendChild(cropActions);
  }

  if (url && /^data:image\/svg\+xml/i.test(url)) {
    const convert = ghostButton("Convert to editable layers", "Turn this SVG into frames, shapes and text", () => {
      const source = decodeSvgDataUrl(url);
      if (!source) return;
      const parsed = parseSvgLayers(source, { name: node.name, x: node.x, y: node.y, width: node.w, height: node.h });
      if (parsed.fallback || !parsed.frame) {
        window.dispatchEvent(new CustomEvent("editor:toast", { detail: { message: parsed.reason ?? "This SVG cannot be split into layers yet" } }));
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
      fail("That image is larger than 4 MB - pick a smaller one.");
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? "");
      if (!IMAGE_URL.test(value)) {
        fail("That file is not a PNG, JPEG, GIF, WebP or SVG image.");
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
    reader.onerror = () => fail("Could not read that image.");
    reader.readAsDataURL(file);
  });
}

/** Icon, style and color of the selected icon layer. */
export function renderIconInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "Icon");
  const ref: IconRef = node.icon ?? muiIcon("Star");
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

  const previewRow = el("div", "insp-icon-preview");
  const preview = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  preview.setAttribute("aria-hidden", "true");
  const glyph = icons.glyph(ref);
  preview.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
  if (glyph) preview.innerHTML = glyph.body;
  const caption = el("span", "insp-icon-caption");
  caption.textContent = node.icon ? iconLabel(ref) : "No icon yet";
  previewRow.append(preview, caption);
  box.appendChild(previewRow);

  const iconField = textField(
    "Icon",
    mui?.name ?? iconKey(ref),
    (value) => {
      const next = parseIconRef(mui && !value.includes(":") ? `mui ${value.trim()} ${mui.variant}` : value);
      if (next && value.trim()) setIcon(next);
    },
    "Home or mdi:home",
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
        "Icon style",
        MUI_VARIANTS.map((variant) => [variant, MUI_VARIANT_LABELS[variant]] as [string, string]),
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
  showGlyph(browse, "search", "Browse all icons");
  browse.addEventListener("click", () => window.dispatchEvent(new CustomEvent("editor:open-icons", { detail: { ref } })));
  box.appendChild(browse);
}
