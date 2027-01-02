// The parts of the app that actions, views and events work with. src/main.ts creates them.

import type { Preview } from "../../canvas/preview/preview.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { AgentView } from "../../features/agent/agent-view.ts";
import type { FindView } from "../../features/find/find-view.ts";
import type { LiveView } from "../../features/live/live.ts";
import type { Clipboard } from "../commands/clipboard.ts";
import type { Insertion } from "../commands/insertion.ts";
import type { CodeScreens } from "../files/code-screens.ts";
import type { Comparisons } from "../files/comparisons.ts";
import type { Files } from "../files/files.ts";
import type { ProjectFiles } from "../files/project-files.ts";
import type { FeatureHints } from "../greetings/feature-hints.ts";
import type { NewsOffer } from "../greetings/news.ts";
import type { Updates } from "../greetings/updates.ts";
import type { AccessibilityPreview } from "../panels/accessibility-preview.ts";
import type { Checks } from "../panels/checks.ts";
import type { LayerFindings } from "../panels/layer-findings.ts";
import type { ThemePanel } from "../panels/theme-panel.ts";
import type { Looks } from "../settings/look.ts";
import type { ToolsSetup } from "../settings/tools-setup.ts";
import type { Camera } from "../shell/camera.ts";
import type { Navigation } from "../shell/navigation.ts";
import type { Rulers } from "../shell/rulers.ts";
import type { SidePanels } from "../shell/side-panels.ts";
import type { Views } from "../shell/views.ts";

export interface Parts {
  editor: Editor;
  viewport: HTMLElement;
  views: Views;
  camera: Camera;
  navigation: Navigation;
  looks: Looks;
  closeDrawers(): void;
  sidePanels: SidePanels;
  rulers: Rulers;
  accessibility: AccessibilityPreview;
  checks: Checks;
  findings: LayerFindings;
  clipboard: Clipboard;
  insertion: Insertion;
  themePanel: ThemePanel;
  preview: Preview;
  /** Opens the preview at the selected layer's screen, or where it was last. */
  openPreview(): void;
  openDocs(page?: string): void;
  live: LiveView;
  tools: ToolsSetup;
  comparisons: Comparisons;
  codeScreens: CodeScreens;
  projectFiles: ProjectFiles;
  files: Files;
  agent: AgentView;
  find: FindView;
  featureHints: FeatureHints;
  news: NewsOffer;
  /** Null while the page does not update itself. */
  updates(): Updates | null;
  /** Shows the tour again, with the example. */
  replayTour(): void;
}
