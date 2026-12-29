import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { skeleton } from "../../src/ui/skeleton.ts";

const window = new Window();
(globalThis as unknown as { document: Document }).document = window.document as unknown as Document;

describe("loading skeletons", () => {
  test("every kind builds shimmering boxes with a status label", () => {
    const kinds = [
      "projects",
      "history",
      "folders",
      "code-screens",
      "diff",
      "docs",
      "docs-nav",
      "icons",
      "icon-sets",
      "versions",
      "changes",
      "requirements",
      "web-page",
    ] as const;
    for (const kind of kinds) {
      const root = skeleton(kind);
      expect(root.getAttribute("role")).toBe("status");
      expect(root.getAttribute("aria-busy")).toBe("true");
      expect(root.querySelectorAll(".skeleton").length).toBeGreaterThan(0);
      expect(root.querySelector(".sr-only")?.textContent?.length).toBeGreaterThan(0);
      expect(root.getAttribute("aria-label")?.length).toBeGreaterThan(0);
    }
    expect(skeleton("code-screens").querySelectorAll(".skeleton-screen-row").length).toBe(3);
    expect(skeleton("icons").querySelectorAll(".skeleton-icon").length).toBe(30);
    expect(skeleton("docs", "Loading custom page").getAttribute("aria-label")).toBe("Loading custom page");
    expect(skeleton("docs", "Loading custom page").querySelector(".sr-only")?.textContent).toBe("Loading custom page");
  });
});
