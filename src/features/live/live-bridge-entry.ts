// Served as /api/live/bridge.js: the Live tab's in-page half for pages the
// editor cannot reach directly. A classic script, so document.currentScript
// carries the editor origin the page was configured with.

import { installLiveBridge } from "./live-bridge.ts";

const script = document.currentScript as HTMLScriptElement | null;
installLiveBridge(window, {
  parent: true,
  allowedParentOrigin: script?.getAttribute("data-slate-origin") || null,
});
