// The accessibility preview panel: keyboard focus order with roles, labels and
// issues, paired with numbered rings drawn on the canvas by the main view.

import { type FocusProblem, focusStops, type FocusRole, type FocusStop } from "../../core/checks/accessibility-preview.ts";
import type { Editor } from "../../core/editing/state.ts";
import { el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { m } from "../base/i18n.ts";

export interface AccessibilityPreview {
  toggle(open?: boolean): void;
  close(): void;
  isOpen(): boolean;
  render(): void;
}

const PROBLEMS: Record<FocusProblem, () => string> = {
  link: m.app_focus_issue_link,
  control: m.app_focus_issue_control,
  field: m.app_focus_issue_field,
  generic: m.app_focus_issue_generic,
};

function roleLabel(role: FocusRole): string {
  if (role === "link") return m.role_link();
  if (role === "button") return m.role_button();
  if (role === "field") return m.role_field();
  return m.role_control();
}

export function createAccessibilityPreview(editor: Editor, host: HTMLElement, jump: (id: string) => void): AccessibilityPreview {
  const panel = el(
    "aside",
    "island accessibility-preview hidden bg-base-100 border border-field-line rounded-xl shadow-island absolute top-16 right-72 w-70 max-h-[calc(100%_-_148px)] p-0 flex flex-col overflow-hidden z-9 [#stage:not([data-view=canvas])_&]:hidden",
  );
  panel.setAttribute("aria-label", m.accessibility_preview());
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    setOpen(false);
  });
  host.appendChild(panel);
  let shownKey = "";

  const setOpen = (open: boolean): void => {
    if (editor.accessibilityPreview === open) return;
    editor.accessibilityPreview = open;
    if (!open) {
      panel.classList.add("hidden");
      shownKey = "";
    }
    editor.emit();
  };

  const goTo = (stop: FocusStop): void => {
    editor.select([stop.nodeId]);
    jump(stop.nodeId);
  };

  const stopButton = (stop: FocusStop): HTMLButtonElement => {
    const row = el(
      "button",
      `accessibility-stop w-full flex items-start gap-1.75 p-1.5 border border-transparent rounded-lg bg-transparent text-base-content text-left text-sm leading-[1.35] hover:border-[color:color-mix(in_srgb,var(--accent)_30%,var(--border))] hover:bg-base-200 focus-visible:border-[color:color-mix(in_srgb,var(--accent)_30%,var(--border))] focus-visible:bg-base-200 ${stop.role}${stop.problem ? " has-issue" : ""}`,
    );
    row.type = "button";
    row.dataset.stop = String(stop.index);
    row.dataset.node = stop.nodeId;
    const number = el(
      "span",
      "flex-none grid place-items-center size-4.5 rounded-xl bg-base-200 text-muted font-mono text-xs font-bold [.accessibility-stop.field_&]:bg-brand-sun [.accessibility-stop.field_&]:text-brand-ink [.accessibility-stop.link_&]:border [.accessibility-stop.link_&]:border-dashed [.accessibility-stop.link_&]:border-primary [.accessibility-stop.link_&]:text-primary",
    );
    number.textContent = String(stop.index);
    const copy = el("span", "flex flex-col gap-0.5 min-w-0");
    const head = el("span", "flex items-center gap-1.25 flex-wrap");
    const badge = el(
      "span",
      `py-px px-1.25 rounded-sm bg-primary-soft text-primary text-xs font-bold tracking-[0.04em] uppercase [&.field]:bg-[color:color-mix(in_srgb,var(--brand-sun)_24%,var(--surface))] [&.field]:text-brand-ink ${stop.role}`,
    );
    badge.textContent = roleLabel(stop.role);
    const label = el("strong", "wrap-anywhere");
    label.textContent = stop.label;
    head.append(badge, label);
    const meta = el("small", "text-muted text-xs wrap-anywhere");
    meta.textContent = `${stop.screen} · ${stop.name}`;
    copy.append(head, meta);
    if (stop.problem) {
      const issue = el("small", "text-warning text-xs leading-[1.35]");
      issue.textContent = PROBLEMS[stop.problem]();
      copy.append(issue);
    }
    row.append(number, copy);
    row.addEventListener("click", () => goTo(stop));
    return row;
  };

  const render = (): void => {
    if (!editor.accessibilityPreview) {
      panel.classList.add("hidden");
      shownKey = "";
      return;
    }
    panel.classList.remove("hidden");
    const stops = focusStops(editor.doc, editor.layout());
    const issues = stops.filter((stop) => stop.problem).length;
    const key = JSON.stringify(stops);
    if (key === shownKey) return;
    shownKey = key;

    panel.replaceChildren();
    const head = el("header", "flex items-start justify-between gap-2 pt-2.5 pb-2 pr-2.5 pl-3 border-b border-b-base-300");
    const heading = el("div", "flex flex-col gap-0.5 min-w-0 [&_strong]:font-display [&_strong]:text-lg [&_strong]:font-bold");
    const title = el("strong", "", m.accessibility_preview());
    heading.append(title);
    if (issues > 0)
      heading.append(
        el(
          "span",
          "accessibility-summary text-muted text-xs tabular-nums",
          issues === 1 ? m.app_focus_issues_one() : m.app_focus_issues_many({ count: issues }),
        ),
      );
    head.append(
      heading,
      glyphButton("btn btn-ghost btn-square btn-sm", "close", m.accessibility_close(), m.accessibility_close(), () => setOpen(false)),
    );
    panel.appendChild(head);

    if (stops.length === 0) {
      panel.appendChild(el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.accessibility_empty()));
      return;
    }

    const list = el("ol", "list-none m-0 p-1.5 overflow-auto flex flex-col gap-0.75");
    list.append(...stops.map(stopButton));
    panel.appendChild(list);

    const currentIndex = (): number => stops.findIndex((stop) => editor.selection.has(stop.nodeId));
    const step = (delta: number): void => {
      const now = currentIndex();
      const next = now < 0 ? (delta > 0 ? 0 : stops.length - 1) : (now + delta + stops.length) % stops.length;
      goTo(stops[next]);
    };
    const nav = el("footer", "accessibility-nav flex justify-between gap-1.5 pt-2 pb-2.5 px-2.5 border-t border-t-base-300 [&_button]:flex-1");
    const prev = glyphButton("btn btn-outline btn-xs", "back", m.accessibility_prev(), m.accessibility_prev(), () => step(-1));
    const next = glyphButton("btn btn-outline btn-xs", "next", m.accessibility_next(), m.accessibility_next(), () => step(1));
    nav.append(prev, next);
    panel.appendChild(nav);
  };

  return {
    toggle(open) {
      setOpen(open ?? !editor.accessibilityPreview);
    },
    close: () => setOpen(false),
    isOpen: () => editor.accessibilityPreview,
    render,
  };
}
