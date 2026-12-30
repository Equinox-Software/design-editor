import { walkNodes } from "../../core/design/tree.ts";
import type { DesignDoc } from "../../core/design/model.ts";

/** Gives a token another name, also in the layers that use it. */
export function renameToken(doc: DesignDoc, name: string, next: string): void {
  const renamed = (value: string): string => (value === `@${name}` ? `@${next}` : value);
  doc.tokens[next] = doc.tokens[name];
  delete doc.tokens[name];
  walkNodes(doc.root, (node) => {
    node.fill = renamed(node.fill);
    node.textColor = renamed(node.textColor);
    if (node.border) node.border.color = renamed(node.border.color);
  });
}
