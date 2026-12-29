// What every part of the app shell needs to know about the page.

export const $ = <T extends HTMLElement>(selector: string): T => {
  const node = document.querySelector(selector);
  if (!node) throw new Error(`missing element ${selector}`);
  return node as T;
};

export const containsFocus = (element: HTMLElement): boolean => element.contains(document.activeElement);

export const isShown = (element: Element): boolean => !element.classList.contains("hidden");

/** Opened through a review link: to look at and comment on, not to change. */
export const isReview = new URLSearchParams(location.search).get("view") === "review";
