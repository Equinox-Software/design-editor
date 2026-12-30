// What every part of the app shell needs to know about the page.

export const $ = <T extends HTMLElement>(selector: string): T => {
  const node = document.querySelector(selector);
  if (!node) throw new Error(`missing element ${selector}`);
  return node as T;
};

export const containsFocus = (element: HTMLElement): boolean => element.contains(document.activeElement);

export const isShown = (element: Element): boolean => !element.classList.contains("hidden");

/** Whether any of it can be seen, and not only is there beyond an edge of the window. */
export function isInView(selector: string): boolean {
  const element = $(selector);
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return element.checkVisibility({ visibilityProperty: true }) && right > 0 && left < window.innerWidth && bottom > 0 && top < window.innerHeight;
}

/** Opened through a review link: to look at and comment on, not to change. */
export const isReview = new URLSearchParams(location.search).get("view") === "review";
