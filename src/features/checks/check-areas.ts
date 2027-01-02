// What the checks look at, and the overview of it for a design without problems.

import type { CheckKind } from "../../core/checks/findings.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { type CheckIcon, checkIcon } from "./check-icon.ts";

export const AREAS: Record<CheckKind, { icon: CheckIcon; label: () => string; description: () => string }> = {
  Contrast: { icon: "contrast", label: m.checks_kind_contrast, description: m.checks_group_contrast },
  Accessibility: { icon: "accessibility", label: m.checks_kind_accessibility, description: m.checks_group_accessibility },
  Translations: { icon: "translations", label: m.checks_kind_translations, description: m.checks_group_translations },
  Text: { icon: "text", label: m.checks_kind_text, description: m.checks_group_text },
  Layout: { icon: "layout", label: m.checks_kind_layout, description: m.checks_group_layout },
  Targets: { icon: "targets", label: m.checks_kind_targets, description: m.checks_group_targets },
  Viewports: { icon: "viewports", label: m.checks_kind_viewports, description: m.checks_group_viewports },
  Tokens: { icon: "tokens", label: m.checks_kind_tokens, description: m.checks_group_tokens },
  Flow: { icon: "flow", label: m.checks_kind_flow, description: m.checks_group_flow },
  Libraries: { icon: "libraries", label: m.checks_kind_libraries, description: m.checks_group_libraries },
};

const BOX =
  "checks-covered flex flex-col gap-2.5 p-3.5 border border-base-300 rounded-xl bg-base-200 shadow-[0_1px_2px_color-mix(in_srgb,var(--text)_4%,transparent)]";

export function checkedAreas(): HTMLElement {
  const title = el("h3", "checks-covered-title m-0 font-display text-lg font-bold tracking-[-0.01em]", m.checks_checked_areas());
  title.id = "checks-covered-title";
  const head = el("header", "flex items-baseline justify-between gap-2.5 flex-wrap");
  head.append(title);
  const grid = el("div", "grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-2 max-sm:grid-cols-1");
  for (const { icon, label, description } of Object.values(AREAS)) {
    const picture = el("span", "flex-none grid place-items-center size-6.5 rounded-lg bg-primary-soft text-primary");
    picture.append(checkIcon(icon, "size-3.5"));
    const text = el("span", "flex flex-col gap-px min-w-0");
    text.append(el("strong", "text-base-content text-sm font-semibold", label()), el("small", "text-muted text-xs leading-[1.35]", description()));
    const item = el("div", "checks-covered-item flex items-start gap-2.25 py-2.25 px-2.5 border border-base-300/72 rounded-lg bg-base-100");
    item.append(picture, text);
    grid.append(item);
  }
  const box = el("section", BOX);
  box.setAttribute("aria-labelledby", title.id);
  box.append(head, grid);
  return box;
}
