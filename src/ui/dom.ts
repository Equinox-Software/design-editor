// Short ways to make elements.

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Sets the classes of an element that is drawn again and again only when they are others. */
export function setClass(element: HTMLElement, className: string): void {
  if (element.className !== className) element.className = className;
}

export function button(className: string, text: string, run: () => void, title = ""): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  if (title) node.title = title;
  node.addEventListener("click", run);
  return node;
}

export function option(value: string, label = value): HTMLOptionElement {
  const node = el("option", "", label);
  node.value = value;
  return node;
}
