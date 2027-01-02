// The views of the window that show the design in other ways. Panels with more to them add their view themselves.

import { renderChecks } from "../../features/checks/checks-panel.ts";
import { createComponentsView } from "../../features/components/component-view.ts";
import { renderIconBrowser } from "../../features/icons/icon-browser.ts";
import { renderOverview } from "../../features/overview/overview.ts";
import { renderScreens } from "../../features/screens/screens.ts";
import { renderTokens } from "../../features/tokens/tokens.ts";
import { createTranslationsView } from "../../features/translations/translations-view.ts";
import { $, containsFocus } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import { copyText, downloadText, exportScreens } from "../files/downloads.ts";
import { createCodeView } from "../panels/code-view.ts";
import { createEguiView } from "../panels/egui-view.ts";
import { createJsonFormsView } from "../panels/jsonforms-view.ts";
import type { View } from "../shell/views.ts";
import type { Parts } from "./parts.ts";

function screensView({ editor, navigation }: Parts): View {
  const hooks = {
    jump: navigation.jump,
    copy: copyText,
    exportImages: (frames: Parameters<typeof exportScreens>[2], name: string) => exportScreens(editor.doc, editor.look, frames, name),
    download: (name: string, text: string) => downloadText(name, text, "application/xml"),
  };
  return { id: "screens", panel: $("#screens-panel"), render: () => renderScreens(editor, $("#screens-body"), hooks, $("#screens-actions")) };
}

function componentsView({ editor, navigation, views, insertion, looks }: Parts): View {
  const render = createComponentsView(editor, $("#components-body"), {
    jump: navigation.jump,
    insert: (name) => {
      views.open("canvas");
      insertion.copy(name);
    },
    add: insertion.component,
    framework: looks.framework,
  });
  return { id: "components", panel: $("#components-panel"), render };
}

export function addViews(parts: Parts): void {
  const { editor, views, camera, navigation, checks, findings, insertion, live, preview } = parts;
  const { jump } = navigation;
  const showCanvas = (): void => views.open("canvas");
  const texts = createTranslationsView(editor, $("#texts-body"), $("#texts-summary"), { toast, jump, preview: (language) => preview.openIn(language) });
  const checksHooks = { jump, ...(editor.readOnly ? {} : { fix: findings.fix }) };

  views.add(
    { id: "live", panel: $("#live-panel"), show: () => live.show() },
    createCodeView(editor),
    createJsonFormsView(editor, () => {
      showCanvas();
      camera.fitDesign();
    }),
    createEguiView(editor, showCanvas),
    { id: "tokens", panel: $("#tokens-panel"), render: () => containsFocus($("#tokens-list")) || renderTokens(editor, $("#tokens-list")) },
    { id: "overview", panel: $("#overview-panel"), render: () => renderOverview(editor, $("#overview-body"), jump) },
    { id: "checks", panel: $("#checks-panel"), render: () => renderChecks(editor, $("#checks-body"), checks.findings, checksHooks) },
    { id: "texts", panel: $("#texts-panel"), render: () => texts.render() },
    { id: "icons", panel: $("#icons-panel"), render: () => renderIconBrowser(editor, $("#icons-body"), { onPick: insertion.icon }) },
    screensView(parts),
    componentsView(parts),
  );
}
