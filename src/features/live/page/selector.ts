// Names an element of the page so that it is found again.

const escaped = (value: string): string => value.replace(/[^\w-]/g, (char) => `\\${char}`);

/** The tag, up to two plain classes, and the place among siblings of the same tag. */
function partFor(element: Element): string {
  const classes = [...element.classList]
    .filter((name) => /^[A-Za-z_][\w-]*$/.test(name))
    .slice(0, 2)
    .map((name) => `.${name}`)
    .join("");
  const part = `${element.tagName.toLowerCase()}${classes}`;
  const sameTag = [...(element.parentElement?.children ?? [])].filter((child) => child.tagName === element.tagName);
  return sameTag.length > 1 ? `${part}:nth-of-type(${sameTag.indexOf(element) + 1})` : part;
}

/** A short, stable CSS selector for an element - the nearest id wins, else the child path. */
export function selectorFor(element: Element): string {
  const parts: string[] = [];
  for (let current: Element | null = element; current && current.nodeType === 1; current = current.parentElement) {
    const tag = current.tagName.toLowerCase();
    if (tag === "html") break;
    if (current.id) {
      parts.unshift(`#${escaped(current.id)}`);
      break;
    }
    parts.unshift(partFor(current));
    if (tag === "body") break;
  }
  return parts.join(" > ");
}
