// The list of devices in the settings: name and size of each, adding, turning
// and removing them.

import { addDevice, DEFAULT_DEVICES, DEVICE_LIMITS, devices, KNOWN_DEVICES, sizeText, type DeviceSize } from "../../core/design/devices.ts";
import { m } from "../../paraglide/messages.js";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";

export function createDeviceList(change: (list: readonly DeviceSize[]) => void): HTMLElement {
  const box = document.createElement("div");
  box.className = "flex flex-col gap-1.5";

  const input = (type: string, value: string, label: string, run: (value: string) => void): HTMLInputElement => {
    const field = document.createElement("input");
    field.className = "input input-sm";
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
      row.className = "device-row [&_input]:w-full grid grid-cols-[minmax(0,1fr)_76px_auto_76px_auto_auto] items-center gap-1.5 text-muted";
      const by = document.createElement("span");
      by.textContent = "×";
      const remove = glyphButton("btn btn-ghost btn-square btn-sm", "trash", m.device_remove({ label }), m.device_remove({ label }), () =>
        save(list.filter((device) => device.id !== id)),
      );
      remove.disabled = list.length === 1;
      row.append(
        input("text", label, m.device_name(), (value) => edit(id, { label: value })),
        input("number", String(w), m.device_width({ label }), (value) => edit(id, { w: Number(value) || w })),
        by,
        input("number", String(h), m.device_height({ label }), (value) => edit(id, { h: Number(value) || h })),
        glyphButton("btn btn-ghost btn-square btn-sm", "refresh", m.device_turn({ label }), m.device_turn_title(), () => edit(id, { w: h, h: w })),
        remove,
      );
      return row;
    });

    const add = document.createElement("select");
    add.className = "select select-sm";
    add.setAttribute("aria-label", m.device_add());
    const known = KNOWN_DEVICES.filter((device) => !list.some(({ w, h }) => w === device.w && h === device.h));
    add.append(
      new Option(m.device_add_option(), ""),
      ...known.map((device, index) => new Option(`${device.label}, ${sizeText(device)}`, String(index))),
      new Option(m.device_other_size(), "own"),
    );
    add.addEventListener("change", () => {
      if (!add.value) return;
      save(addDevice(list, add.value === "own" ? { label: m.device_own_name(), w: 480, h: 800 } : known[Number(add.value)]));
      if (list.length < devices().length) box.querySelector<HTMLInputElement>(".device-row:last-of-type input")?.select();
    });
    const foot = document.createElement("div");
    foot.className = "flex items-center gap-3";
    foot.append(add);
    if (JSON.stringify(list) !== JSON.stringify(DEFAULT_DEVICES)) {
      const reset = document.createElement("button");
      Object.assign(reset, { type: "button", className: "btn btn-link btn-xs" });
      showGlyph(reset, "restore", m.device_reset());
      reset.addEventListener("click", () => save(DEFAULT_DEVICES));
      foot.append(reset);
    }
    box.replaceChildren(...rows, foot);
  };
  render();
  return box;
}
