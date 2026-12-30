// A frame drawn around an element of the page.

export interface Outline {
  box: HTMLElement;
  /** Null hides the frame. */
  show(element: Element | null): void;
}

export function createOutline(doc: Document, color: string): Outline {
  const box = doc.createElement("div");
  Object.assign(box.style, {
    position: "fixed",
    pointerEvents: "none",
    zIndex: "2147483647",
    boxSizing: "border-box",
    display: "none",
    border: `2px solid ${color}`,
    background: "transparent",
  });
  (doc.documentElement ?? doc.body).appendChild(box);
  return {
    box,
    show(element) {
      if (!element) {
        box.style.display = "none";
        return;
      }
      const { left, top, width, height } = element.getBoundingClientRect();
      Object.assign(box.style, { display: "block", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    },
  };
}
