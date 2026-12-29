// The Docs tab: lists the Markdown pages served from api/docs and renders the
// selected one into the panel. Loading, empty and error states are handled
// here so the panel never shows a blank box.

import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { embeddedAssets } from "../../core/embedded.ts";
import { renderMarkdown } from "../../exchange/markdown.ts";
import { renderMermaid } from "../../exchange/mermaid.ts";
import { skeleton } from "../../ui/skeleton.ts";

interface DocEntry {
  slug: string;
  title: string;
}

/**
 * Resolve a docs path against the page base. The editor can be served behind a
 * path prefix (e.g. https://host/factory/editor/), where root-absolute URLs
 * would escape the prefix; relative ones follow wherever the page was opened.
 */
export function docsUrl(path: string, base: string = document.baseURI): URL {
  return new URL(path, base);
}

export interface DocsView {
  /** Called when the Docs tab becomes visible; opens a page when one is named. */
  show(slug?: string): void;
}

export function createDocsView(nav: HTMLElement, article: HTMLElement, summary: HTMLElement): DocsView {
  let entries: DocEntry[] | null = null;
  let active: string | null = null;
  let pending: Promise<void> | null = null;
  /** Page to open once the index is loaded. */
  let requested: string | null = null;

  const note = (text: string, extra = ""): void => {
    article.replaceChildren();
    const paragraph = document.createElement("p");
    paragraph.className = `docs-note${extra ? ` ${extra}` : ""}`;
    paragraph.textContent = text;
    article.appendChild(paragraph);
  };

  const renderNav = (): void => {
    nav.replaceChildren();
    for (const entry of entries ?? []) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = entry.title;
      button.classList.toggle("active", entry.slug === active);
      if (entry.slug === active) button.setAttribute("aria-current", "page");
      button.addEventListener("click", () => void open(entry.slug));
      nav.appendChild(button);
    }
  };

  const open = async (slug: string): Promise<void> => {
    active = slug;
    renderNav();
    article.replaceChildren(skeleton("docs"));
    try {
      const embedded = embeddedAssets()?.docs;
      if (embedded) {
        const page = embedded.pages[slug];
        if (page === undefined) throw new Error(`No page named "${slug}"`);
        article.innerHTML = renderMarkdown(page, { mermaid: renderMermaid });
        article.scrollTop = 0;
        return;
      }
      const response = await fetch(docsUrl(`api/docs/${encodeURIComponent(slug)}`));
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      article.innerHTML = renderMarkdown(await response.text(), { mermaid: renderMermaid });
      article.scrollTop = 0;
    } catch (error) {
      article.replaceChildren(alertBox("error", `Could not load "${slug}": ${errorMessage(error)}`));
    }
  };

  // Cross-links between pages (`[Projects](projects.md)`) navigate in place
  // instead of opening a file URL that the server does not have.
  article.addEventListener("click", (event) => {
    const anchor = (event.target as HTMLElement).closest("a");
    if (!anchor) return;
    const href = anchor.getAttribute("href") ?? "";
    if (href === "" || /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(href)) return;
    const match = href.replace(/^\.\//, "").match(/^([\w-]+)\.md(?:#.*)?$/);
    if (!match || !entries?.some((entry) => entry.slug === match[1])) return;
    event.preventDefault();
    void open(match[1]);
  });

  const load = async (): Promise<void> => {
    nav.replaceChildren(skeleton("docs-nav"));
    article.replaceChildren(skeleton("docs"));
    try {
      const embedded = embeddedAssets()?.docs;
      if (embedded) {
        entries = embedded.entries;
      } else {
        const response = await fetch(docsUrl("api/docs"));
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        entries = (await response.json()) as DocEntry[];
      }
      if (entries.length === 0) {
        summary.textContent = "";
        nav.replaceChildren();
        note("No documentation yet.");
        return;
      }
      summary.textContent = `${entries.length} ${entries.length === 1 ? "page" : "pages"}`;
      renderNav();
      await open(entries.find((entry) => entry.slug === requested)?.slug ?? entries[0].slug);
    } catch (error) {
      entries = null;
      nav.replaceChildren();
      article.replaceChildren(
        alertBox(
          "error",
          `Could not load the documentation index: ${errorMessage(error)}. Start the editor with "bun run dev" so serve.ts can provide /api/docs.`,
        ),
      );
    }
  };

  return {
    show(slug?: string): void {
      if (entries) {
        if (slug && slug !== active) void open(slug);
        else renderNav();
        return;
      }
      requested = slug ?? requested;
      if (!pending) pending = load().finally(() => (pending = null));
    },
  };
}
