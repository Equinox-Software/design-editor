// Screens drawn from the code of a project: opening them, adding them and comparing the design with them.

import { compareDesigns } from "../../core/editing/compare.ts";
import { devices } from "../../core/design/devices.ts";
import { parseDesign } from "../../core/format/parse.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { drawCodeScreens, type CodeDesign, type CodeOptions } from "../../api/projects.ts";
import { errorMessage } from "../../shared/text.ts";
import type { Camera } from "../shell/camera.ts";
import type { Version } from "./comparisons.ts";
import { toast } from "../base/toast.ts";
import type { Views } from "../shell/views.ts";
import { m } from "../base/i18n.ts";
import { placeBeside, takeScreen } from "../../core/editing/take-changes.ts";

export interface CodeScreensHooks {
  options(): CodeOptions;
  /** The drawn screens are the open design now. */
  opened(): void;
  compare(title: string, other: Version, isOtherNewer: boolean): void;
}

export interface CodeScreens {
  take(project: string, path: string, result: CodeDesign, mode: "open" | "add"): void;
  compare(): Promise<void>;
}

const reportFailed = ({ failed }: CodeDesign): string =>
  failed.length === 0
    ? ""
    : `, ${m.app_drawn_failed({
        count: failed.length,
        names: `${failed
          .slice(0, 3)
          .map((entry) => entry.name)
          .join(", ")}${failed.length > 3 ? "…" : ""}`,
      })}`;

/** The screen size most pages of the design were drawn for, so only real changes show up. */
function sizeOfPages(doc: DesignDoc): { width: number; height: number } | null {
  const sizes = new Map<string, number>();
  for (const node of doc.root) if (node.source) sizes.set(`${node.w}x${node.h}`, (sizes.get(`${node.w}x${node.h}`) ?? 0) + 1);
  const known = devices().filter(({ w, h }) => sizes.has(`${w}x${h}`));
  const [best] = known.sort((a, b) => sizes.get(`${b.w}x${b.h}`)! - sizes.get(`${a.w}x${a.h}`)!);
  return best ? { width: best.w, height: best.h } : null;
}

export function createCodeScreens(editor: Editor, camera: Camera, views: Views, hooks: CodeScreensHooks): CodeScreens {
  function openCodeDesign(project: string, path: string, result: CodeDesign, mode: "open" | "add"): void {
    const drawn = parseDesign(result.design);
    const count = drawn.root.length;
    if (count === 0) {
      toast(`${m.app_drawn_nothing()}${reportFailed(result)}`, "warning");
      return;
    }
    if (mode === "open") {
      editor.replaceDoc(drawn, { file: { project, path, version: null, saved: null } });
      hooks.opened();
    } else {
      const added: DesignNode[] = [];
      editor.update((doc) => {
        for (const screen of drawn.root) added.push(takeScreen(doc, null, drawn, screen));
        placeBeside(doc, added);
      });
      editor.select(added.map((node) => node.id));
    }
    views.open("canvas");
    if (mode === "open") camera.fitDesign();
    else camera.fitSelection();
    toast(`${count === 1 ? m.app_drawn_one() : m.app_drawn_many({ count })}${reportFailed(result)}`, result.failed.length > 0 ? "warning" : "success");
  }

  /** Draws the screens of the design again from the code as it is now, and shows what differs. */
  async function compareWithCode(): Promise<void> {
    const ids = [...new Set(editor.doc.root.flatMap((node) => node.source ?? []))];
    const project = editor.file?.project;
    if (ids.length === 0 || !project) {
      toast(ids.length === 0 ? m.app_compare_no_code() : m.app_compare_no_codebase(), "warning");
      return;
    }
    toast(ids.length === 1 ? m.app_drawing_one() : m.app_drawing_many({ count: ids.length }));
    try {
      const result = await drawCodeScreens(project, ids, { ...hooks.options(), ...sizeOfPages(editor.doc) }, editor.doc.name);
      const code = parseDesign(result.design);
      // Screens that never came from code are no difference.
      const mine = { ...editor.doc, root: editor.doc.root.filter((node) => node.source) };
      if (compareDesigns(mine, code).screens.every((screen) => screen.kind === "same")) toast(m.app_compare_code_same(), "success");
      else
        hooks.compare(
          `${m.app_compare_code_title()}${reportFailed(result)}`,
          {
            label: m.app_compare_code_now(),
            doc: { ...code, tokens: { ...editor.doc.tokens, ...code.tokens }, root: [...code.root, ...editor.doc.root.filter((node) => !node.source)] },
          },
          true,
        );
    } catch (error) {
      toast(m.app_drawing_failed({ error: errorMessage(error) }), "error");
    }
  }

  return { take: openCodeDesign, compare: compareWithCode };
}
