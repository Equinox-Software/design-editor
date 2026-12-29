// Asks for the folder with the code of a project's app.

import { connectCodebase } from "../../api/projects.ts";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import type { ProjectsContext } from "./context.ts";
import { createFolderBrowser } from "./folder-browser.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { removeAfterExit } from "../../ui/leave.ts";

export function openCodebasePicker({ request, hooks, reload }: ProjectsContext, name: string, initial: string): void {
  const dialog = el("dialog", "wizard codebase-picker");
  dialog.setAttribute("aria-label", `Connect a codebase to ${name}`);

  const head = el("header", "wizard-head");
  head.appendChild(el("h2", "wizard-title", "Connect codebase"));
  const close = el("button", "btn btn-ghost btn-sm");
  close.type = "button";
  showGlyph(close, "close", "Close");
  head.appendChild(close);
  dialog.appendChild(head);

  const body = el("div", "wizard-body");
  const browser = createFolderBrowser(request, initial);
  body.appendChild(browser.element);
  dialog.appendChild(body);

  const foot = el("footer", "wizard-foot");
  const status = el("span", "wizard-status");
  const cancel = el("button", "btn btn-outline btn-sm", "Cancel");
  cancel.type = "button";
  const connect = el("button", "btn btn-primary btn-sm", "Connect");
  connect.type = "button";
  foot.append(status, cancel, connect);
  dialog.appendChild(foot);

  const dismiss = (): void => {
    if (dialog.open) dialog.close();
    else removeAfterExit(dialog);
  };
  close.addEventListener("click", dismiss);
  cancel.addEventListener("click", dismiss);
  dialog.addEventListener("close", () => removeAfterExit(dialog));

  connect.addEventListener("click", () => {
    const path = browser.path();
    if (!path) {
      say(status, "Pick a folder first", "warning");
      return;
    }
    connect.disabled = true;
    say(status, "Connecting…", "busy");
    void connectCodebase(name, path, request).then(
      async () => {
        dismiss();
        hooks.toast(`Connected ${path}`, "success");
        await reload();
      },
      (cause) => {
        connect.disabled = false;
        say(status, errorMessage(cause), "error");
      },
    );
  });

  document.body.appendChild(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  window.setTimeout(() => dialog.querySelector<HTMLInputElement>(".folder-path")?.focus(), 0);
}
