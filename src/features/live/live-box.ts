// Dragging a box over the live page.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoxPicker {
  readonly isOpen: boolean;
  start(): void;
  cancel(): void;
}

/** Smaller boxes are slips of the hand. */
const MIN_SIZE = 4;

/** `picked` gets null when the box was too small. */
export function createBoxPicker(overlay: HTMLElement, marker: HTMLElement, picked: (box: Box | null) => void): BoxPicker {
  let from: { x: number; y: number } | null = null;

  const pointOf = (event: PointerEvent): { x: number; y: number } => {
    const rect = overlay.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const boxTo = (event: PointerEvent, start: { x: number; y: number }): Box => {
    const point = pointOf(event);
    return { x: Math.min(start.x, point.x), y: Math.min(start.y, point.y), w: Math.abs(point.x - start.x), h: Math.abs(point.y - start.y) };
  };

  const showMarker = ({ x, y, w, h }: Box): void => {
    Object.assign(marker.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  };

  const cancel = (): void => {
    from = null;
    overlay.classList.add("hidden");
    marker.classList.add("hidden");
    overlay.style.cursor = "";
  };

  overlay.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    from = pointOf(event);
    overlay.setPointerCapture?.(event.pointerId);
    showMarker({ ...from, w: 0, h: 0 });
    marker.classList.remove("hidden");
  });
  overlay.addEventListener("pointermove", (event) => {
    if (from) showMarker(boxTo(event, from));
  });
  overlay.addEventListener("pointerup", (event) => {
    if (!from) return;
    const box = boxTo(event, from);
    cancel();
    picked(box.w < MIN_SIZE || box.h < MIN_SIZE ? null : box);
  });
  overlay.addEventListener("pointercancel", cancel);

  return {
    get isOpen() {
      return !overlay.classList.contains("hidden");
    },
    start() {
      from = null;
      overlay.classList.remove("hidden");
      marker.classList.add("hidden");
      overlay.style.cursor = "crosshair";
    },
    cancel,
  };
}
