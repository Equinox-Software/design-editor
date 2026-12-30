// Asks before programs Slate needs are installed, and shows how it goes.

import { installTool, listTools } from "../../api/tools.ts";
import { errorMessage } from "../../shared/text.ts";
import type { ToolId, ToolInfo } from "../../shared/tools.ts";
import { say } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { createDialog } from "../../ui/dialog.ts";

const TOOLS: Record<ToolId, { name: string; purpose: string }> = {
  git: { name: "Git", purpose: "Keeps every save as a version you can go back to, and pushes projects to GitHub and others." },
  latex: { name: "LaTeX", purpose: "Typesets designs as PDF documents." },
};

export interface SetupOptions {
  request?: typeof fetch;
  pollMs?: number;
}

/** Asks for the given missing programs; resolves when the dialog is closed. */
function askToInstall(title: string, missing: ToolInfo[], { request = fetch, pollMs }: SetupOptions): Promise<void> {
  const list = el("ul", "setup-tools");
  const install = el("button", "btn btn-primary btn-sm", "Install");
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
    const status = el("p", "setup-status");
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
    say(row.status, "Installing… This can take a few minutes and goes on when you close this.", "busy");
    const failure = await installTool(row.tool.id, request, pollMs).catch(errorMessage);
    row.isDone = failure === null;
    if (failure === null) say(row.status, "Installed", "success");
    else say(row.status, `Could not install it: ${failure} ${row.tool.byHand}`, "error");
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
    install.textContent = "Try again";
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
