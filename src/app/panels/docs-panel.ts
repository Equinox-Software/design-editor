// The documentation beside the tools, opened at a page of it.

import { createDocsView } from "../../features/docs/docs.ts";
import { $ } from "../base/page.ts";
import type { Views } from "../shell/views.ts";

/** The result opens the documentation, at the page it was left at when none is given. */
export function createDocsPanel(views: Views): (page?: string) => void {
  const docs = createDocsView($("#docs-nav"), $("#docs-article"));
  views.add({ id: "docs", panel: $("#docs-panel"), show: () => docs.show() });
  return (page) => {
    views.open("docs");
    docs.show(page);
  };
}
