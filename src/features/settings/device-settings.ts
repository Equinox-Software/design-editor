// The list of devices in the settings: name and size of each, adding, turning
// and removing them.

import { addDevice, DEFAULT_DEVICES, DEVICE_LIMITS, devices, KNOWN_DEVICES, sizeText, type DeviceSize } from "../../core/devices.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export function createDeviceList(change: (list: readonly DeviceSize[]) => void): HTMLElement {
  const box = document.createElement("div");
  box.className = "device-list";

  const input = (type: string, value: string, label: string, run: (value: string) => void): HTMLInputElement => {
    const field = document.createElement("input");
    Object.assign(field, { type, value });
    field.setAttribute("aria-label", label);
    if (type === "number") Object.assign(field, { min: String(DEVICE_LIMITS.min), max: String(DEVICE_LIMITS.max) });
    field.addEventListener("change", () => run(field.value));
    return field;
  };

  const render = (): void => {
    const list = devices();
    const save = (next: readonly DeviceSize[]): void => {
      change(next);
      render();
    };
    const edit = (id: string, values: Partial<DeviceSize>): void => save(list.map((device) => (device.id === id ? { ...device, ...values } : device)));
    const rows = list.map(({ id, label, w, h }) => {
      const row = document.createElement("div");
      row.className = "device-row";
      const by = document.createElement("span");
      by.textContent = "×";
      const remove = glyphButton("icon-btn", "trash", `Remove ${label}`, `Remove ${label}`, () => save(list.filter((device) => device.id !== id)));
      remove.disabled = list.length === 1;
      row.append(
        input("text", label, "Name of the device", (value) => edit(id, { label: value })),
        input("number", String(w), `Width of ${label}`, (value) => edit(id, { w: Number(value) || w })),
        by,
        input("number", String(h), `Height of ${label}`, (value) => edit(id, { h: Number(value) || h })),
        glyphButton("icon-btn", "refresh", `Turn ${label}`, "Swap width and height", () => edit(id, { w: h, h: w })),
        remove,
      );
      return row;
    });

    const add = document.createElement("select");
    add.setAttribute("aria-label", "Add a device");
    const known = KNOWN_DEVICES.filter((device) => !list.some(({ w, h }) => w === device.w && h === device.h));
    add.append(
      new Option("Add a device…", ""),
      ...known.map((device, index) => new Option(`${device.label}, ${sizeText(device)}`, String(index))),
      new Option("Another size", "own"),
    );
    add.addEventListener("change", () => {
      if (!add.value) return;
      save(addDevice(list, add.value === "own" ? { label: "My device", w: 480, h: 800 } : known[Number(add.value)]));
      if (list.length < devices().length) box.querySelector<HTMLInputElement>(".device-row:last-of-type input")?.select();
    });
    const foot = document.createElement("div");
    foot.className = "device-foot";
    foot.append(add);
    if (JSON.stringify(list) !== JSON.stringify(DEFAULT_DEVICES)) {
      const reset = document.createElement("button");
      Object.assign(reset, { type: "button", className: "link-btn", textContent: "Back to the usual ones" });
      reset.addEventListener("click", () => save(DEFAULT_DEVICES));
      foot.append(reset);
    }
    box.replaceChildren(...rows, foot);
  };
  render();
  return box;
}
