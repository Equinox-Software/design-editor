// The devices a design is looked at on: sizes of the preview, of the viewport
// checks and of screens drawn from code. One list, managed in the settings.

export interface DeviceSize {
  id: string;
  label: string;
  w: number;
  h: number;
}

export const DEFAULT_DEVICES: readonly DeviceSize[] = [
  { id: "phone", label: "Phone", w: 390, h: 844 },
  { id: "tablet", label: "Tablet", w: 820, h: 1180 },
  { id: "desktop", label: "Desktop", w: 1440, h: 900 },
];

/** Offered when adding one. */
export const KNOWN_DEVICES: ReadonlyArray<Omit<DeviceSize, "id">> = [
  { label: "Small phone", w: 360, h: 640 },
  { label: "iPhone 16", w: 393, h: 852 },
  { label: "iPhone 16 Pro Max", w: 440, h: 956 },
  { label: "Android phone", w: 412, h: 915 },
  { label: "iPad mini", w: 744, h: 1133 },
  { label: "iPad Pro 13", w: 1032, h: 1376 },
  { label: "Android tablet", w: 800, h: 1280 },
  { label: "Laptop", w: 1280, h: 800 },
  { label: "Full HD screen", w: 1920, h: 1080 },
];

export const DEVICE_LIMITS = { min: 120, max: 7680 } as const;
const MAX_DEVICES = 24;
const KEY = "slate.devices";
/** Ids the preview uses for sizes that are no device. */
const RESERVED = new Set(["design", "all", "custom"]);

const sizeOr = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(DEVICE_LIMITS.max, Math.max(DEVICE_LIMITS.min, Math.round(value))) : fallback;

/** Takes over what is valid; the usual devices when nothing is left. */
export function readDevices(raw: unknown): DeviceSize[] {
  const found = new Map<string, DeviceSize>();
  for (const entry of Array.isArray(raw) ? raw.slice(0, MAX_DEVICES) : []) {
    const { id, label, w, h } = (entry ?? {}) as Partial<DeviceSize>;
    if (typeof id !== "string" || !id || RESERVED.has(id) || found.has(id)) continue;
    found.set(id, { id, label: typeof label === "string" && label.trim() ? label.trim().slice(0, 40) : "Device", w: sizeOr(w, 390), h: sizeOr(h, 844) });
  }
  return found.size > 0 ? [...found.values()] : DEFAULT_DEVICES.map((device) => ({ ...device }));
}

export function addDevice(list: readonly DeviceSize[], { label, w, h }: Omit<DeviceSize, "id">): DeviceSize[] {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "device";
  let id = base;
  for (let count = 2; RESERVED.has(id) || list.some((device) => device.id === id); count += 1) id = `${base}-${count}`;
  return readDevices([...list, { id, label, w, h }]);
}

let current: readonly DeviceSize[] = DEFAULT_DEVICES;
export const devices = (): readonly DeviceSize[] => current;

export function loadDevices(storage: Pick<Storage, "getItem"> | null): void {
  try {
    current = readDevices(JSON.parse(storage?.getItem(KEY) ?? "null"));
  } catch {
    current = readDevices(null);
  }
}

export function setDevices(storage: Pick<Storage, "setItem"> | null, list: readonly DeviceSize[]): void {
  current = readDevices(list);
  try {
    storage?.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage may be full or unavailable; the list still applies until the page closes.
  }
}

export const sizeText = ({ w, h }: { w: number; h: number }): string => `${w} × ${h}`;
