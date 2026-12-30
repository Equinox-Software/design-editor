// Shows presses, holds and keys over the page, so that a video tells what was done.

import { listen } from "./listen.ts";

const STYLES = `
@keyframes slate-dot-ripple { 0% { transform: translate(-50%, -50%) scale(.55); opacity: .9; } 100% { transform: translate(-50%, -50%) scale(2.2); opacity: 0; } }
@keyframes slate-dot-hold { 0% { transform: translate(-50%, -50%) scale(.8); opacity: .9; } 100% { transform: translate(-50%, -50%) scale(1.55); opacity: .35; } }
@keyframes slate-dot-fade { 0% { transform: translate(-50%, -50%) scale(1.55); opacity: .35; } 100% { transform: translate(-50%, -50%) scale(2.4); opacity: 0; } }
@keyframes slate-key-fade { 0% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(.88); } }
.slate-interaction-layer { position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; overflow: hidden; }
.slate-press { position: absolute; width: 28px; height: 28px; border-radius: 50%; background: rgba(79, 107, 240, .42); border: 2px solid #fff; box-shadow: 0 0 0 2px rgba(79, 107, 240, .75); transform: translate(-50%, -50%); animation: slate-dot-ripple .55s ease-out forwards; }
.slate-press.holding { animation: slate-dot-hold .7s ease-in-out infinite alternate; }
.slate-press.release { animation: slate-dot-fade .4s ease-out forwards; }
.slate-key { position: absolute; padding: 4px 9px; border-radius: 7px; background: #1f2329; color: #fff; border: 1px solid rgba(255, 255, 255, .25); box-shadow: 0 3px 10px rgba(0, 0, 0, .25); font: 600 12px/1.2 ui-sans-serif, system-ui, sans-serif; white-space: nowrap; transform: translate(-50%, -50%); animation: slate-key-fade .7s ease-out forwards; }
.slate-key.holding { animation: none; }
.slate-key.release { animation: slate-key-fade .55s ease-out forwards; }
`;

/** A press that lasts longer than this is a hold. */
const HOLD_TIME = 260;
/** How long the marks take to fade, with some time to spare. */
const DOT_FADE = 450;
const KEY_FADE = 600;

export interface Dots {
  show(enabled: boolean): void;
  /** Whether an element belongs to the marks. */
  contains(element: Element): boolean;
  destroy(): void;
}

const keyLabel = ({ key }: KeyboardEvent): string => (key === " " ? "Space" : key.length === 1 ? key.toUpperCase() : key);

/** What is typed into a password field must not end up in a recording. */
function isSecret(event: KeyboardEvent): boolean {
  const field = event.composedPath()[0] as Partial<HTMLInputElement> | undefined;
  return field?.tagName === "INPUT" && (field.type === "password" || /password|one-time-code|cc-/.test(field.autocomplete ?? "")) && event.key.length === 1;
}

const pointerId = (event: PointerEvent): number => (Number.isFinite(event.pointerId) ? event.pointerId : 1);
const keyId = (event: KeyboardEvent): string => event.code || event.key;

/** `isIgnored` names the elements whose presses are not shown. */
export function createDots(win: Window, isIgnored: (element: Element) => boolean): Dots {
  const doc = win.document;
  const presses = new Map<number, { dot: HTMLElement; timer: number }>();
  const keys = new Map<string, HTMLElement>();
  let isOn = false;
  let layer: HTMLElement | null = null;
  let remove = (): void => {};
  let pointer = { x: 0, y: 0 };

  const mark = (className: string, x: number, y: number): HTMLElement => {
    const element = doc.createElement("div");
    element.className = className;
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    layer?.appendChild(element);
    return element;
  };

  const fade = (element: HTMLElement, time: number): void => {
    element.classList.remove("holding");
    element.classList.add("release");
    win.setTimeout(() => element.remove(), time);
  };

  const clear = (): void => {
    for (const { timer } of presses.values()) win.clearTimeout(timer);
    presses.clear();
    keys.clear();
    layer?.replaceChildren();
  };

  const onDown = (event: PointerEvent): void => {
    const target = event.target as Element | null;
    if (!isOn || (target && isIgnored(target))) return;
    pointer = {
      x: Number.isFinite(event.clientX) ? event.clientX : pointer.x,
      y: Number.isFinite(event.clientY) ? event.clientY : pointer.y,
    };
    const dot = mark("slate-press", pointer.x, pointer.y);
    presses.set(pointerId(event), { dot, timer: win.setTimeout(() => dot.classList.add("holding"), HOLD_TIME) });
  };

  const onUp = (event: PointerEvent): void => {
    const id = pointerId(event);
    const press = presses.get(id);
    if (!press) return;
    win.clearTimeout(press.timer);
    presses.delete(id);
    fade(press.dot, DOT_FADE);
  };

  const onMove = ({ clientX, clientY }: PointerEvent): void => {
    if (Number.isFinite(clientX) && Number.isFinite(clientY)) pointer = { x: clientX, y: clientY };
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const id = keyId(event);
    if (!isOn || event.repeat || keys.has(id)) return;
    const x = pointer.x || win.innerWidth / 2;
    const y = pointer.y || win.innerHeight / 2;
    const label = mark("slate-key holding", Math.min(win.innerWidth - 20, Math.max(20, x)), Math.max(20, y - 42));
    label.textContent = isSecret(event) ? "•" : keyLabel(event);
    keys.set(id, label);
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    const id = keyId(event);
    const label = keys.get(id);
    if (!label) return;
    keys.delete(id);
    fade(label, KEY_FADE);
  };

  const install = (): HTMLElement => {
    const styles = doc.createElement("style");
    styles.textContent = STYLES;
    const added = doc.createElement("div");
    added.className = "slate-interaction-layer";
    (doc.documentElement ?? doc.body).append(styles, added);
    const listeners = [
      listen(doc, "pointerdown", onDown, true),
      listen(doc, "pointerup", onUp, true),
      listen(doc, "pointercancel", onUp, true),
      listen(doc, "pointermove", onMove, true),
      listen(doc, "keydown", onKeyDown, true),
      listen(doc, "keyup", onKeyUp, true),
    ];
    remove = () => {
      for (const end of listeners) end();
      styles.remove();
      added.remove();
    };
    return added;
  };

  return {
    show(enabled) {
      isOn = enabled;
      if (enabled) layer ??= install();
      else clear();
      if (layer) layer.style.display = enabled ? "" : "none";
    },
    contains: (element) => layer !== null && layer.contains(element),
    destroy() {
      clear();
      remove();
      layer = null;
    },
  };
}
