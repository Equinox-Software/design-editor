// The icon of the selected layer: its name, style and color.

import type { DesignNode, IconRef } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { DEFAULT_ICON, iconKey, iconLabel, iconName, parseIconRef } from "../../core/icons/icon-ref.ts";
import { icons } from "../../core/icons/icons.ts";
import { isMuiVariant, MUI_VARIANTS, muiIcon, muiNameOf, type MuiVariant } from "../../core/icons/mui-icons.ts";
import { m } from "../../paraglide/messages.js";
import { colorField } from "../../ui/color-field.ts";
import { el } from "../../ui/dom.ts";
import { selectField, suggest, textField } from "../../ui/fields.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { iconSvg } from "../../ui/icon-svg.ts";
import { section } from "../../ui/section.ts";
import { setsSelected } from "./selection.ts";

const STYLES: Record<MuiVariant, () => string> = {
  filled: m.inspector_icon_filled,
  outlined: m.inspector_icon_outlined,
  rounded: m.inspector_icon_rounded,
  sharp: m.inspector_icon_sharp,
  twoTone: m.inspector_icon_two_tone,
};

function preview(icon: IconRef, isChosen: boolean): HTMLElement {
  const row = el("div", "insp-icon-preview flex items-center gap-2.5 pt-1 pb-2 px-px [&_svg]:size-7 [&_svg]:flex-none [&_svg]:fill-current");
  row.append(iconSvg(icon, icons), el("span", "text-muted text-xs truncate", isChosen ? iconLabel(icon) : m.inspector_no_icon()));
  return row;
}

/** The name of the icon. For one of MUI its name there is enough, and the style stays. */
function nameField(icon: IconRef, setIcon: (icon: IconRef) => void): HTMLElement {
  const mui = muiNameOf(icon);
  const commit = (value: string): void => {
    const next = parseIconRef(mui && !value.includes(":") ? `mui ${value.trim()} ${mui.variant}` : value);
    if (next && value.trim()) setIcon(next);
  };
  return suggest(textField(m.tool_icon(), mui?.name ?? iconKey(icon), commit, m.inspector_icon_example()), "icon-name-options", icons.muiNames() ?? []);
}

function styleField({ name, variant }: { name: string; variant: MuiVariant }, setIcon: (icon: IconRef) => void): HTMLElement {
  return selectField(
    m.inspector_icon_style(),
    MUI_VARIANTS.map((id) => [id, STYLES[id]()]),
    variant,
    (value) => {
      if (isMuiVariant(value)) setIcon(muiIcon(name, value));
    },
  );
}

export function renderIconInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const icon = node.icon ?? DEFAULT_ICON;
  const mui = muiNameOf(icon);
  void icons.ensure([icon]);
  const setIcon = (next: IconRef): void =>
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) Object.assign(target, { icon: next, name: iconName(next) });
    });
  const browse = (): void => void window.dispatchEvent(new CustomEvent("editor:open-icons", { detail: { ref: icon } }));
  section(container, m.tool_icon()).append(
    preview(icon, node.icon !== undefined),
    nameField(icon, setIcon),
    ...(mui ? [styleField(mui, setIcon)] : []),
    colorField(
      editor,
      node.textColor,
      setsSelected(editor, (target, value) => void (target.textColor = value)),
    ),
    glyphButton("btn btn-outline btn-sm", "search", m.inspector_browse_icons(), m.inspector_browse_icons(), browse),
  );
}
