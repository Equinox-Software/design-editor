// What greets somebody who opens the page: the tour, the missing programs, or what is new.

import type { Preview } from "../../canvas/preview/preview.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { welcomeDoc } from "../../features/projects/welcome.ts";
import { shouldShowTour, showTour } from "../../features/tour/tour.ts";
import { isReview } from "../base/page.ts";
import { browserLocal } from "../base/storage.ts";
import type { ProjectFiles } from "../files/project-files.ts";
import type { Parts } from "./parts.ts";

/** A design somebody already has stays open instead of the example. */
async function introduce({ editor, projectFiles, tools }: Parts): Promise<void> {
  const isEmpty = !editor.file && serializeDesign(editor.doc) === serializeDesign(welcomeDoc());
  const example = isEmpty && (await projectFiles.openExample());
  showTour({ storage: browserLocal, example, onDone: () => void tools.firstStart() });
}

export async function replayTour(projectFiles: ProjectFiles): Promise<void> {
  if (await projectFiles.openExample()) showTour({ storage: browserLocal });
}

/** A shared address can name the size of the preview, and open it. */
function followAddress(preview: Preview): void {
  const params = new URLSearchParams(location.search);
  const viewport = params.get("viewport");
  if (viewport) preview.setViewport(viewport);
  if (params.get("play") === "1") preview.open();
}

export function greet(parts: Parts): void {
  const isFirstRun = !isReview && shouldShowTour(browserLocal);
  if (isFirstRun) void introduce(parts);
  else void parts.tools.firstStart();
  followAddress(parts.preview);
  if (!isReview) void parts.news.greet(isFirstRun);
}
