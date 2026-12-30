// What the usual devices are called. Devices people named themselves keep their name.

import { DEFAULT_DEVICES } from "../core/design/devices.ts";
import type { ViewportPreset } from "../core/geometry/viewport.ts";
import { m } from "../paraglide/messages.js";

const NAMES: Readonly<Record<string, readonly [name: () => string, inText: () => string]>> = {
  design: [m.ui_device_design, m.ui_device_in_text_design],
  phone: [m.ui_device_phone, m.ui_device_in_text_phone],
  tablet: [m.ui_device_tablet, m.ui_device_in_text_tablet],
  desktop: [m.ui_device_desktop, m.ui_device_in_text_desktop],
};

export const deviceName = (id: string): string => NAMES[id]?.[0]() ?? id;
/** The name within a sentence. */
export const deviceInText = (id: string): string => NAMES[id]?.[1]() ?? id;

const isRenamed = ({ id, label }: Pick<ViewportPreset, "id" | "label">): boolean =>
  id === "design" ? false : DEFAULT_DEVICES.find((device) => device.id === id)?.label !== label;

export function viewportName(preset: Pick<ViewportPreset, "id" | "label">): string {
  if (preset.id === "custom") return m.preview_custom();
  return isRenamed(preset) ? preset.label : deviceName(preset.id);
}

export const viewportInText = (preset: Pick<ViewportPreset, "id" | "label">): string =>
  isRenamed(preset) ? preset.label.toLowerCase() : deviceInText(preset.id);
