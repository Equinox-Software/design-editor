// Covers the moment in which one version of the page makes way for the next.

const FLAG = "slate.changing";
const DURATION = 220;

const isCalm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fades the page to its background, then loads it again. */
export async function changePage(): Promise<void> {
  sessionStorage.setItem(FLAG, "1");
  if (!isCalm()) await document.body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DURATION, easing: "ease-in", fill: "forwards" }).finished;
  location.reload();
}

/** Fades the page in when it took the place of another one. */
export function arrive(): void {
  if (sessionStorage.getItem(FLAG) === null) return;
  sessionStorage.removeItem(FLAG);
  if (!isCalm()) document.body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DURATION * 1.5, easing: "ease-out" });
}
