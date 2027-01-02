// Elements of MUI, and the imports their file needs.

import type { IconRef } from "../../core/design/model.ts";
import { iconKey } from "../../core/icons/icon-ref.ts";
import { muiNameOf } from "../../core/icons/mui-icons.ts";
import { type Content, type Element, element, js } from "./markup.ts";
import type { Sx } from "./mui-style.ts";
import { pascalCase } from "./names.ts";

/** What the components of one file import. */
export class Imports {
  private readonly components = new Set<string>();
  private readonly icons = new Set<string>();
  private usesIconify = false;

  /** An element of MUI, which is imported by using it. */
  mui(tag: string, attributes: Element["attributes"] = {}, children: Content[] = []): Element {
    this.components.add(tag);
    return element(tag, attributes, children);
  }

  icon(ref: IconRef, attributes: Element["attributes"] = {}, size = 24): Element {
    const known = muiNameOf(ref);
    if (known) {
      const name = `${known.name}${known.variant === "filled" ? "" : pascalCase(known.variant)}`;
      this.icons.add(name);
      return element(`${name}Icon`, attributes);
    }
    this.usesIconify = true;
    return element("Icon", { icon: iconKey(ref), width: js(size), ...attributes });
  }

  names(): string[] {
    return [...this.components, ...[...this.icons].map((name) => `${name}Icon`), ...(this.usesIconify ? ["Icon"] : [])];
  }

  lines(): string[] {
    const names = [...this.components].sort();
    const single = `import { ${names.join(", ")} } from "@mui/material";`;
    return [
      ...(names.length === 0 ? [] : single.length <= 100 ? [single] : ["import {", ...names.map((name) => `  ${name},`), '} from "@mui/material";']),
      ...[...this.icons].sort().map((name) => `import ${name}Icon from "@mui/icons-material/${name}";`),
      ...(this.usesIconify ? ['import { Icon } from "@iconify/react";'] : []),
    ];
  }
}

export const sxOf = (...styles: Sx[]): Element["attributes"] => {
  const sx: Sx = Object.assign({}, ...styles);
  return Object.values(sx).some((value) => value !== undefined) ? { sx: js(sx) } : {};
};
