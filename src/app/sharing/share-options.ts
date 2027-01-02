// The dialog to pick what a link includes.

import { devices } from "../../core/design/devices.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";
import { viewports } from "../../core/geometry/viewport.ts";
import { FIELD } from "../../ui/classes.ts";
import { viewportName } from "../../ui/device-names.ts";
import { createDialog } from "../../ui/dialog.ts";
import { el, option } from "../../ui/dom.ts";
import { m } from "../base/i18n.ts";
import { shareLink } from "./share-link.ts";

const CHECKBOX = "checkbox-field cursor-pointer flex items-center gap-1.75 text-base [&_input]:w-auto [&_input]:flex-none";

function checkbox(text: string, checked = false): { label: HTMLElement; input: HTMLInputElement } {
  const input = el("input");
  Object.assign(input, { type: "checkbox", checked });
  const label = el("label", CHECKBOX);
  label.append(input, el("span", "", text));
  return { label, input };
}

/** A choice that starts with leaving it as the design has it. */
function choice(text: string, options: HTMLOptionElement[]): { label: HTMLElement; select: HTMLSelectElement } {
  const select = el("select", "select select-sm");
  select.setAttribute("aria-label", text);
  select.append(option("", m.share_as_designed()), ...options);
  const label = el("label", FIELD);
  label.append(el("span", "", text), select);
  return { label, select };
}

function screenOption(frame: DesignNode): HTMLOptionElement {
  const state = screenStateOf(frame);
  return option(frame.id, state === "default" ? screenIdOf(frame) : `${screenIdOf(frame)} · ${state}`);
}

export function openShareOptions(editor: Editor): void {
  const comments = checkbox(m.share_comments(), true);
  const review = checkbox(m.share_review());
  const play = checkbox(m.share_play());
  const start = choice(m.share_start(), editor.doc.root.filter((node) => node.type === "frame").map(screenOption));
  const viewport = choice(
    m.share_preview_size(),
    viewports(devices()).flatMap((preset) => (preset.size ? [option(preset.id, `${viewportName(preset)} · ${preset.size.w} × ${preset.size.h}`)] : [])),
  );
  const copy = el("button", "btn btn-primary btn-sm", m.share_copy());
  copy.type = "submit";
  const dialog = createDialog({
    title: m.share_title(),
    className: "share-dialog [&_.dialog-body]:flex [&_.dialog-body]:flex-col [&_.dialog-body]:gap-2.5",
    onSubmit: () => {
      void shareLink(editor.doc, {
        review: review.input.checked,
        includeComments: comments.input.checked,
        startFrameId: start.select.value || null,
        play: play.input.checked,
        viewport: viewport.select.value || null,
      });
      dialog.close();
    },
  });
  dialog.body.append(comments.label, review.label, play.label, start.label, viewport.label);
  dialog.foot.append(copy);
  dialog.open(copy);
}
