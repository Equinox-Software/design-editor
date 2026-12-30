import { describe, expect, test } from "bun:test";
import { addDevice, DEFAULT_DEVICES, devices, loadDevices, readDevices, setDevices } from "../../src/core/design/devices.ts";
import { roleOf } from "../../src/core/design/fonts.ts";
import { PreviewSession } from "../../src/canvas/preview/session.ts";

describe("devices", () => {
  test("keep what is valid and never run empty", () => {
    expect(readDevices("nonsense")).toEqual([...DEFAULT_DEVICES]);
    expect(readDevices([])).toEqual([...DEFAULT_DEVICES]);
    expect(readDevices([{ id: "a", label: " Kiosk ", w: 99999, h: 700.4 }, { id: "a" }, { id: "all", w: 1, h: 1 }, null])).toEqual([
      { id: "a", label: "Kiosk", w: 7680, h: 700 },
    ]);
  });

  test("get an id of their own", () => {
    const list = addDevice(addDevice(DEFAULT_DEVICES, { label: "Phone", w: 400, h: 800 }), { label: "Custom", w: 500, h: 500 });
    expect(list.map((device) => device.id)).toEqual(["phone", "tablet", "desktop", "phone-2", "custom-2"]);
  });

  test("decide what the preview and screens from code are drawn for", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
    const session = new PreviewSession();
    try {
      setDevices(storage, [
        { id: "kiosk", label: "Kiosk", w: 1080, h: 1920 },
        { id: "watch", label: "Watch", w: 200, h: 240 },
      ]);
      loadDevices(storage);
      expect(devices().map((device) => device.id)).toEqual(["kiosk", "watch"]);
      expect(session.deviceSize).toMatchObject({ w: 1080, h: 1920 });
      session.viewportId = "watch";
      expect(session.deviceSize).toEqual({ w: 200, h: 240 });
      session.viewportId = "removed";
      expect(session.viewports.map((viewport) => viewport.id)).toEqual(["design"]);
      session.viewportId = "all";
      expect(session.viewports).toHaveLength(2);
    } finally {
      setDevices(storage, DEFAULT_DEVICES);
    }
  });
});

test.each([
  ["Acme-Regular.ttf", "regular"],
  ["Acme-SemiBold.otf", "bold"],
  ["AcmeBoldItalic.ttf", "boldItalic"],
  ["acme_700.ttf", "bold"],
  ["Acme Oblique.ttf", "italic"],
])("%s is the %s style", (name, role) => expect(roleOf(name)).toBe(role as never));
