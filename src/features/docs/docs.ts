// The Docs tab: lists the Markdown pages of the documentation and renders the
// selected one into the panel. Loading, empty and error states are handled
// here so the panel never shows a blank box.

import { type DocEntry, listDocs, readDoc } from "../../api/docs.ts";
import { embeddedAssets } from "../../core/design/embedded.ts";
import { renderMermaid } from "../../exchange/diagrams/mermaid.ts";
import { renderMarkdown } from "../../exchange/documents/markdown.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { skeleton } from "../../ui/skeleton.ts";

export interface DocsView {
  /** Called when the Docs tab becomes visible; opens a page when one is named. */
  show(slug?: string): void;
}

/** A page that is part of the editor itself has the documentation in it. */
const entriesOf = async (): Promise<DocEntry[]> => embeddedAssets()?.docs?.entries ?? listDocs();

async function pageOf(slug: string): Promise<string> {
  const embedded = embeddedAssets()?.docs;
  if (!embedded) return readDoc(slug);
  const page = embedded.pages[slug];
  if (page === undefined) throw new Error(m.docs_page_missing({ page: slug }));
  return page;
}

/** The page a link such as `projects.md` leads to; null for a link to somewhere else. */
function linkedPage(href: string): string | null {
  if (href === "" || /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(href)) return null;
  return /^(?:\.\/)?([\w-]+)\.md(?:#.*)?$/.exec(href)?.[1] ?? null;
}

export function createDocsView(nav: HTMLElement, article: HTMLElement): DocsView {
  let entries: DocEntry[] | null = null;
  let active: string | null = null;
  let pending: Promise<void> | null = null;
  /** Page to open once the index is loaded. */
  let requested: string | null = null;

  const navButton = ({ slug, title }: DocEntry): HTMLElement => {
    const node = button(slug === active ? "active" : "", title, () => void open(slug));
    if (slug === active) node.setAttribute("aria-current", "page");
    return node;
  };
  const renderNav = (): void => nav.replaceChildren(...(entries ?? []).map(navButton));

  const open = async (slug: string): Promise<void> => {
    active = slug;
    renderNav();
    article.replaceChildren(skeleton("docs"));
    try {
      article.innerHTML = renderMarkdown(await pageOf(slug), { mermaid: renderMermaid });
      article.scrollTop = 0;
    } catch (error) {
      article.replaceChildren(alertBox("error", m.docs_page_failed({ page: slug, error: errorMessage(error) })));
    }
  };

  const load = async (): Promise<void> => {
    nav.replaceChildren(skeleton("docs-nav"));
    article.replaceChildren(skeleton("docs"));
    try {
      entries = await entriesOf();
      renderNav();
      if (entries.length === 0) article.replaceChildren(el("p", "text-muted", m.docs_empty()));
      else await open(entries.find((entry) => entry.slug === requested)?.slug ?? entries[0].slug);
    } catch (error) {
      entries = null;
      nav.replaceChildren();
      article.replaceChildren(alertBox("error", m.docs_failed({ error: errorMessage(error) })));
    }
  };

  // Links between pages open in place: the server has no file under their address.
  article.addEventListener("click", (event) => {
    const page = linkedPage((event.target as HTMLElement).closest("a")?.getAttribute("href") ?? "");
    if (page === null || !entries?.some((entry) => entry.slug === page)) return;
    event.preventDefault();
    void open(page);
  });

  return {
    show(slug) {
      if (entries) {
        if (slug && slug !== active) void open(slug);
        else renderNav();
        return;
      }
      requested = slug ?? requested;
      pending ??= load().finally(() => (pending = null));
    },
  };
}
