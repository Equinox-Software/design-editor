import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { installTooltips } from "../../src/ui/tooltip.ts";

function setup() {
  const window = new Window({ width: 800, height: 600, url: "http://localhost/" });
  const doc = window.document as unknown as Document;
  const button = doc.createElement("button");
  button.type = "button";
  button.textContent = "Undo";
  button.setAttribute("title", "Undo (Ctrl+Z)");
  button.setAttribute("aria-label", "Undo");
  doc.body.appendChild(button);
  const cleanup = installTooltips(doc, window as unknown as Window, { delay: 0 });
  return { window, doc, button, cleanup };
}

describe("app tooltips", () => {
  test("shows the title in a floating bubble and restores it on leave", () => {
    const { window, doc, button, cleanup } = setup();
    try {
      const bubble = doc.querySelector<HTMLElement>(".app-tooltip")!;
      expect(bubble).toBeTruthy();
      expect(bubble.hidden).toBe(true);

      button.dispatchEvent(new window.Event("pointerover", { bubbles: true }));
      expect(bubble.hidden).toBe(false);
      expect(bubble.textContent).toBe("Undo (Ctrl+Z)");
      expect(button.hasAttribute("title")).toBe(false);
      expect(button.getAttribute("aria-describedby")).toBe("app-tooltip");
      expect(bubble.style.left).toMatch(/px$/);
      expect(bubble.style.top).toMatch(/px$/);

      button.dispatchEvent(new window.Event("pointerout", { bubbles: true }));
      expect(bubble.hidden).toBe(true);
      expect(button.getAttribute("title")).toBe("Undo (Ctrl+Z)");
      expect(button.hasAttribute("aria-describedby")).toBe(false);
    } finally {
      cleanup();
    }
  });

  test("hides on press, Escape and keeps a title updated while shown", () => {
    const { window, doc, button, cleanup } = setup();
    try {
      const bubble = doc.querySelector<HTMLElement>(".app-tooltip")!;
      button.dispatchEvent(new window.Event("pointerover", { bubbles: true }));
      expect(bubble.hidden).toBe(false);
      button.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      expect(bubble.hidden).toBe(true);
      expect(button.getAttribute("title")).toBe("Undo (Ctrl+Z)");

      button.dispatchEvent(new window.Event("pointerover", { bubbles: true }));
      button.setAttribute("title", "Fresh title");
      button.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
      expect(bubble.hidden).toBe(true);
      expect(button.getAttribute("title")).toBe("Fresh title");
    } finally {
      cleanup();
    }
  });

  test("cleanup removes listeners and the bubble", () => {
    const { window, doc, button, cleanup } = setup();
    const bubble = doc.querySelector<HTMLElement>(".app-tooltip")!;
    cleanup();
    expect(doc.querySelector(".app-tooltip")).toBeNull();
    button.dispatchEvent(new window.Event("pointerover", { bubbles: true }));
    expect(bubble.hidden).toBe(true);
  });
});
