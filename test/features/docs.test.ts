import { afterAll, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createDocsView, docsUrl } from "../../src/features/docs/docs.ts";
import type { EmbeddedAssets } from "../../src/core/embedded.ts";

const window = new Window({ url: "http://localhost:3000/" });
(globalThis as unknown as { document: Document }).document = window.document as unknown as Document;

const originalFetch = globalThis.fetch;
afterAll(() => {
  globalThis.fetch = originalFetch;
});

const PAGES: Record<string, string> = {
  "/api/docs": JSON.stringify([
    { slug: "README", title: "Home" },
    { slug: "factory", title: "Factory" },
  ]),
  "/api/docs/README": "# Home\n\nHello **world**",
  "/api/docs/factory": "# Factory\n\nBody",
};

function stubFetch(pages: Record<string, string>): void {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const page = pages[new URL(String(input), "http://localhost").pathname];
    return page === undefined ? new Response("not found", { status: 404 }) : new Response(page);
  }) as typeof fetch;
}

function elements(): { nav: HTMLElement; article: HTMLElement; summary: HTMLElement } {
  return {
    nav: document.createElement("nav"),
    article: document.createElement("article"),
    summary: document.createElement("span"),
  };
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("docs URL resolution", () => {
  test("stays at the server root when the editor is served at /", () => {
    expect(docsUrl("api/docs", "http://localhost:3000/").pathname).toBe("/api/docs");
  });

  test("follows a path prefix in front of the editor", () => {
    expect(docsUrl("api/docs", "https://host/factory/editor/").pathname).toBe("/factory/editor/api/docs");
    expect(docsUrl("api/docs/README", "https://host/factory/editor/").pathname).toBe("/factory/editor/api/docs/README");
  });
});

describe("docs view", () => {
  test("loads the index and the first page", async () => {
    stubFetch(PAGES);
    const { nav, article, summary } = elements();
    createDocsView(nav, article, summary).show();
    await flush();

    expect([...nav.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Home", "Factory"]);
    expect(nav.querySelector("button.active")?.textContent).toBe("Home");
    expect(nav.querySelector("button.active")?.getAttribute("aria-current")).toBe("page");
    expect(article.querySelector("h1")?.textContent).toBe("Home");
    expect(article.querySelector("strong")?.textContent).toBe("world");
    expect(summary.textContent).toBe("2 pages");
  });

  test("shows layout skeletons while the index and pages load", async () => {
    stubFetch(PAGES);
    const { nav, article, summary } = elements();
    createDocsView(nav, article, summary).show();
    expect(nav.querySelector(".skeleton-docs-nav")).toBeTruthy();
    expect(article.querySelector(".skeleton-docs")).toBeTruthy();
    await flush();
    expect(nav.querySelector(".skeleton-docs-nav")).toBeNull();
    expect(article.querySelector(".skeleton-docs")).toBeNull();
    expect(article.querySelector("h1")?.textContent).toBe("Home");
  });

  test("opens another page on click", async () => {
    stubFetch(PAGES);
    const { nav, article, summary } = elements();
    createDocsView(nav, article, summary).show();
    await flush();

    nav.querySelectorAll("button")[1].click();
    await flush();

    expect(article.querySelector("h1")?.textContent).toBe("Factory");
    expect(nav.querySelector("button.active")?.textContent).toBe("Factory");
  });

  test("opens a named page, before and after the index is loaded", async () => {
    stubFetch(PAGES);
    const { nav, article, summary } = elements();
    const view = createDocsView(nav, article, summary);
    view.show();
    view.show("factory");
    await flush();
    expect(article.querySelector("h1")?.textContent).toBe("Factory");
    view.show("README");
    await flush();
    expect(article.querySelector("h1")?.textContent).toBe("Home");
  });

  test("shows an error when the index cannot be loaded", async () => {
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    const { nav, article, summary } = elements();
    createDocsView(nav, article, summary).show();
    await flush();

    expect(nav.querySelectorAll("button")).toHaveLength(0);
    expect(article.querySelector(".alert-error")?.textContent).toContain("offline");
  });

  test("shows an empty state when no pages exist", async () => {
    stubFetch({ "/api/docs": JSON.stringify([]) });
    const { nav, article, summary } = elements();
    createDocsView(nav, article, summary).show();
    await flush();

    expect(nav.querySelectorAll("button")).toHaveLength(0);
    expect(article.textContent).toContain("No documentation yet");
    expect(summary.textContent).toBe("");
  });
});

describe("docs cross-links", () => {
  test("a link to another page opens it in place", async () => {
    stubFetch({
      "/api/docs": JSON.stringify([
        { slug: "one", title: "One" },
        { slug: "two", title: "Two" },
      ]),
      "/api/docs/one": "# One\n\nSee [Two](two.md)",
      "/api/docs/two": "# Two\n\nBody",
    });
    const { nav, article, summary } = elements();
    createDocsView(nav, article, summary).show();
    await flush();

    (article.querySelector("a") as HTMLAnchorElement).click();
    await flush();

    expect(article.querySelector("h1")?.textContent).toBe("Two");
    expect(nav.querySelector("button.active")?.textContent).toBe("Two");
  });
});

describe("docs embedded in a single-file build", () => {
  test("opens pages from the embedded assets without fetching", async () => {
    const originalFetchNow = globalThis.fetch;
    const holder = globalThis as unknown as { __SLATE_ASSETS__?: EmbeddedAssets };
    const previous = holder.__SLATE_ASSETS__;
    holder.__SLATE_ASSETS__ = {
      docs: {
        entries: [
          { slug: "README", title: "Home" },
          { slug: "factory", title: "Factory" },
        ],
        pages: {
          README: "# Home\n\nHello **embedded** world",
          factory: "# Factory\n\nFrom one file",
        },
      },
    };
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    try {
      const { nav, article, summary } = elements();
      const view = createDocsView(nav, article, summary);
      view.show();
      await flush();
      expect(summary.textContent).toBe("2 pages");
      expect([...nav.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Home", "Factory"]);
      expect(article.querySelector("h1")?.textContent).toBe("Home");
      expect(article.querySelector("strong")?.textContent).toBe("embedded");
      expect(article.querySelector(".alert-error")).toBeNull();
      nav.querySelectorAll("button")[1].click();
      await flush();
      expect(article.querySelector("h1")?.textContent).toBe("Factory");
      expect(article.querySelector(".alert-error")).toBeNull();
    } finally {
      globalThis.fetch = originalFetchNow;
      if (previous === undefined) delete holder.__SLATE_ASSETS__;
      else holder.__SLATE_ASSETS__ = previous;
    }
  });

  test("an unknown embedded page shows an error instead of fetching", async () => {
    const originalFetchNow = globalThis.fetch;
    const holder = globalThis as unknown as { __SLATE_ASSETS__?: EmbeddedAssets };
    const previous = holder.__SLATE_ASSETS__;
    holder.__SLATE_ASSETS__ = {
      docs: { entries: [{ slug: "README", title: "Home" }], pages: { README: "# Home" } },
    };
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    try {
      const { nav, article } = elements();
      const view = createDocsView(nav, article, elements().summary);
      view.show();
      await flush();
      view.show("missing");
      await flush();
      expect(article.querySelector(".alert-error")?.textContent).toContain('Could not load "missing"');
    } finally {
      globalThis.fetch = originalFetchNow;
      if (previous === undefined) delete holder.__SLATE_ASSETS__;
      else holder.__SLATE_ASSETS__ = previous;
    }
  });
});
