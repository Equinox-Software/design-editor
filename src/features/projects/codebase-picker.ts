// Asks for the folder with the code of a project's app.

import { connectCodebase } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import type { ProjectsContext } from "./context.ts";
import { createFolderBrowser } from "./folder-browser.ts";
import { createDialog } from "../../ui/dialog.ts";

export function openCodebasePicker({ request, hooks, reload }: ProjectsContext, name: string, initial: string): void {
  const dialog = createDialog({ title: m.projects_codebase_title({ project: name }), size: "large", className: "codebase-picker" });
  const browser = createFolderBrowser(request, initial);
  dialog.body.append(browser.element);
  const status = el("span", "dialog-status");
  const connect = el("button", "btn btn-primary btn-sm", m.track_connect());
  connect.type = "button";
  dialog.foot.append(status, connect);

  connect.addEventListener("click", () => {
    const path = browser.path();
    if (!path) {
      say(status, m.projects_codebase_pick(), "warning");
      return;
    }
    connect.disabled = true;
    say(status, m.project_wizard_connecting(), "busy");
    void connectCodebase(name, path, request).then(
      async () => {
        dialog.close();
        hooks.toast(m.projects_codebase_connected({ path }), "success");
        await reload();
      },
      (cause) => {
        connect.disabled = false;
        say(status, errorMessage(cause), "error");
      },
    );
  });

  dialog.open(dialog.body.querySelector<HTMLInputElement>(".folder-path"));
}
