// Asks before programs Slate needs are installed, and shows how it goes.

import { installTool, listTools } from "../../api/tools.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import type { ToolId, ToolInfo } from "../../shared/tools.ts";
import { say } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { createDialog } from "../../ui/dialog.ts";

const TOOLS: Record<ToolId, { name: string; purpose: string }> = {
  git: { name: "Git", purpose: m.setup_git() },
  latex: { name: "LaTeX", purpose: m.setup_latex() },
};

export interface SetupOptions {
  request?: typeof fetch;
  pollMs?: number;
}

/** Asks for the given missing programs; resolves when the dialog is closed. */
function askToInstall(title: string, missing: ToolInfo[], { request = fetch, pollMs }: SetupOptions): Promise<void> {
  const list = el(
    "ul",
    "grid gap-2 m-0 p-0 list-none [&_li]:py-2.5 [&_li]:px-3 [&_li]:border [&_li]:border-base-300 [&_li]:rounded-lg [&_label]:grid [&_label]:grid-cols-[auto_minmax(0,1fr)] [&_label]:gap-2.5 [&_label]:items-start [&_label>span]:grid [&_label>span]:gap-0.5 [&_label>span]:text-base [&_label>span]:leading-[1.45] [&_small]:wrap-anywhere [&_small]:text-muted",
  );
  const install = el("button", "btn btn-primary btn-sm", m.setup_install());
  install.type = "button";

  const rows = missing.map((tool) => {
    const { name, purpose } = TOOLS[tool.id];
    const row = el("li");
    const label = el("label");
    const box = el("input");
    Object.assign(box, { type: "checkbox", checked: tool.offer !== null, disabled: tool.offer === null });
    const words = el("span");
    words.append(el("strong", "", name), el("span", "", purpose), el("small", "", tool.offer ?? tool.byHand));
    label.append(box, words);
    const status = el("p", "setup-status empty:hidden mt-2 mb-0 mx-0");
    status.setAttribute("role", "status");
    row.append(label, status);
    list.append(row);
    return { tool, box, status, isDone: false };
  });
  type Row = (typeof rows)[number];

  const wanted = (): Row[] => rows.filter(({ box, isDone }) => box.checked && !isDone);
  const sync = (): void => {
    install.disabled = wanted().length === 0;
  };
  const installRow = async (row: Row): Promise<void> => {
    say(row.status, m.setup_installing(), "busy");
    const failure = await installTool(row.tool.id, request, pollMs).catch(errorMessage);
    row.isDone = failure === null;
    if (failure === null) say(row.status, m.setup_installed(), "success");
    else say(row.status, m.setup_failed({ error: `${failure} ${row.tool.byHand}` }), "error");
    row.box.disabled = row.isDone;
  };

  install.addEventListener("click", async () => {
    for (const { box } of rows) box.disabled = true;
    install.disabled = true;
    for (const row of wanted()) await installRow(row);
    for (const { tool, box, isDone } of rows) box.disabled = isDone || tool.offer === null;
    if (rows.every((row) => row.isDone)) {
      install.remove();
      return;
    }
    install.textContent = m.try_again();
    sync();
  });
  list.addEventListener("change", sync);
  sync();
  return new Promise((resolve) => {
    const dialog = createDialog({ title, size: "medium", className: "setup", onClose: resolve });
    dialog.body.append(list);
    if (rows.some(({ tool }) => tool.offer !== null)) dialog.foot.append(install);
    dialog.open(install);
  });
}

export interface Setup {
  /** Offers what is missing of the given programs. Tells whether all are there afterwards; null when that is not known here. */
  offer(ids: readonly ToolId[], title: string): Promise<boolean | null>;
}

export function createSetup(options: SetupOptions = {}): Setup {
  return {
    async offer(ids, title) {
      const missingNow = async (): Promise<ToolInfo[] | null> =>
        (await listTools(options.request))?.filter(({ id, state }) => ids.includes(id) && state !== "ready") ?? null;
      const missing = await missingNow();
      if (!missing?.length) return missing && true;
      await askToInstall(title, missing, options);
      return (await missingNow())?.length === 0;
    },
  };
}
