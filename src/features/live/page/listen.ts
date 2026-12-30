/** Listens before the page does with `isFirst`; the result ends it. */
export function listen<Kind extends Event>(target: EventTarget, type: string, run: (event: Kind) => void, isFirst = false): () => void {
  const listener = run as (event: Event) => void;
  target.addEventListener(type, listener, isFirst);
  return () => target.removeEventListener(type, listener, isFirst);
}
