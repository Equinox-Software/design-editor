// The styles the editor gave to elements of the page, and what they had before.

import type { LiveOverride } from "../../../shared/live-protocol.ts";
import { selectorFor } from "./selector.ts";

interface Change {
  value: string;
  original: string;
  originalPriority: string;
}

/** Some elements of a page, such as those of foreign XML, have no style. */
const styleOf = (element: Element): CSSStyleDeclaration | undefined => (element as Partial<HTMLElement>).style;

export class StyleChanges {
  private readonly changes = new Map<Element, Map<string, Change>>();

  list(): LiveOverride[] {
    return [...this.changes].flatMap(([element, props]) => {
      const selector = selectorFor(element);
      return [...props].map(([prop, { value }]) => ({ selector, prop, value }));
    });
  }

  /** An empty value takes the change back. Returns whether the element can have styles. */
  apply(element: Element, prop: string, value: string): boolean {
    const style = styleOf(element);
    if (!style) return false;
    if (value.trim() === "") {
      this.restore(element, prop);
      return true;
    }
    const props = this.changes.get(element) ?? new Map<string, Change>();
    this.changes.set(element, props);
    const before = props.get(prop) ?? { original: style.getPropertyValue(prop), originalPriority: style.getPropertyPriority(prop) };
    props.set(prop, { ...before, value });
    style.setProperty(prop, value, "important");
    return true;
  }

  /** Takes back the changes of a property, of all elements or of those with the selector. */
  clear(prop: string, selector?: string): void {
    for (const element of [...this.changes.keys()]) if (selector === undefined || selectorFor(element) === selector) this.restore(element, prop);
  }

  reset(): void {
    for (const [element, props] of [...this.changes]) for (const prop of [...props.keys()]) this.restore(element, prop);
  }

  private restore(element: Element, prop: string): void {
    const props = this.changes.get(element);
    const change = props?.get(prop);
    if (!props || !change) return;
    const style = styleOf(element);
    if (change.original) style?.setProperty(prop, change.original, change.originalPriority);
    else style?.removeProperty(prop);
    props.delete(prop);
    if (props.size === 0) this.changes.delete(element);
  }
}
