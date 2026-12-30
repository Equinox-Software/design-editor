import { beforeAll, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import type * as Alerts from "../../src/ui/alert.ts";

let alerts: typeof Alerts;
beforeAll(async () => {
  const window = new Window();
  Object.assign(globalThis, { window, document: window.document });
  alerts = await import("../../src/ui/alert.ts");
});

describe("messages", () => {
  test("have the color and the icon of their level", () => {
    for (const level of alerts.LEVELS) {
      const box = alerts.alertBox(level, "<b>Hi</b>");
      expect(box.className).toBe(`alert alert-soft alert-${level}`);
      expect(box.querySelector(".level-icon")!.getAttribute("role")).toBe("img");
      expect(box.querySelector(".alert-text")!.innerHTML).toBe("&lt;b&gt;Hi&lt;/b&gt;");
    }
    expect(alerts.alertBox("error", "No").getAttribute("role")).toBe("alert");
  });

  test("turn back into plain text", () => {
    const line = document.createElement("p");
    line.className = "track-note";
    alerts.say(line, "Broken", "error");
    alerts.say(line, "Pushing…");
    expect([line.className, line.innerHTML]).toEqual(["track-note", "Pushing…"]);
    alerts.say(line, "", "error");
    expect([line.className, line.innerHTML]).toEqual(["track-note", ""]);
  });
});
