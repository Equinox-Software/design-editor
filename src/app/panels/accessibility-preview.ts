// The accessibility preview panel: keyboard focus order with roles, labels and
// issues, paired with numbered rings drawn on the canvas by the main view.

import { type FocusProblem, focusStops, type FocusRole, type FocusStop } from "../../core/checks/accessibility-preview.ts";
import type { Editor } from "../../core/editing/state.ts";
import { button, el } from "../../ui/dom.ts";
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

interface RoleLook {
  label(): string;
  number: string;
  badge: string;
}

const CONTROL_LOOK = { number: "bg-base-200 text-muted", badge: "bg-primary-soft text-primary" };
const ROLES: Record<FocusRole, RoleLook> = {
  link: { label: m.role_link, number: "bg-base-200 border border-dashed border-primary text-primary", badge: CONTROL_LOOK.badge },
  button: { label: m.role_button, ...CONTROL_LOOK },
  field: {
    label: m.role_field,
    number: "bg-brand-sun text-brand-ink",
    badge: "bg-[color:color-mix(in_srgb,var(--brand-sun)_24%,var(--surface))] text-brand-ink",
  },
  control: { label: m.role_control, ...CONTROL_LOOK },
};

const PANEL =
  "island accessibility-preview hidden bg-base-100 border border-field-line rounded-xl shadow-island absolute top-16 right-72 w-70 max-h-[calc(100%_-_148px)] p-0 flex flex-col overflow-hidden z-9 [#stage:not([data-view=canvas])_&]:hidden";
const STOP =
  "accessibility-stop w-full flex items-start gap-1.75 p-1.5 border border-transparent rounded-lg bg-transparent text-base-content text-left text-sm leading-[1.35] hover:border-[color:color-mix(in_srgb,var(--accent)_30%,var(--border))] hover:bg-base-200 focus-visible:border-[color:color-mix(in_srgb,var(--accent)_30%,var(--border))] focus-visible:bg-base-200";
const NUMBER = "flex-none grid place-items-center size-4.5 rounded-xl font-mono text-xs font-bold";
const BADGE = "py-px px-1.25 rounded-sm text-xs font-bold tracking-[0.04em] uppercase";

function stopButton({ index, nodeId, role, label, screen, name, problem }: FocusStop, run: () => void): HTMLButtonElement {
  const look = ROLES[role];
  const head = el("span", "flex items-center gap-1.25 flex-wrap");
  head.append(el("span", `${BADGE} ${look.badge}`, look.label()), el("strong", "wrap-anywhere", label));
  const copy = el("span", "flex flex-col gap-0.5 min-w-0");
  copy.append(head, el("small", "text-muted text-xs wrap-anywhere", `${screen} · ${name}`));
  if (problem) copy.append(el("small", "text-warning text-xs leading-[1.35]", PROBLEMS[problem]()));
  const row = button(problem ? `${STOP} has-issue` : STOP, "", run);
  row.dataset.stop = String(index);
  row.dataset.node = nodeId;
  row.append(el("span", `${NUMBER} ${look.number}`, String(index)), copy);
  return row;
}

function panelHead(issues: number, close: () => void): HTMLElement {
  const heading = el("div", "flex flex-col gap-0.5 min-w-0");
  heading.append(el("strong", "font-display text-lg font-bold", m.accessibility_preview()));
  if (issues > 0) {
    const text = issues === 1 ? m.app_focus_issues_one() : m.app_focus_issues_many({ count: issues });
    heading.append(el("span", "accessibility-summary text-muted text-xs tabular-nums", text));
  }
  const head = el("header", "flex items-start justify-between gap-2 pt-2.5 pb-2 pr-2.5 pl-3 border-b border-b-base-300");
  head.append(heading, glyphButton("btn btn-ghost btn-square btn-sm", "close", m.accessibility_close(), m.accessibility_close(), close));
  return head;
}

function stepButtons(step: (delta: number) => void): HTMLElement {
  const nav = el("footer", "accessibility-nav flex justify-between gap-1.5 pt-2 pb-2.5 px-2.5 border-t border-t-base-300");
  nav.append(
    glyphButton("btn btn-outline btn-xs flex-1", "back", m.accessibility_prev(), m.accessibility_prev(), () => step(-1)),
    glyphButton("btn btn-outline btn-xs flex-1", "next", m.accessibility_next(), m.accessibility_next(), () => step(1)),
  );
  return nav;
}

export function createAccessibilityPreview(editor: Editor, host: HTMLElement, jump: (id: string) => void): AccessibilityPreview {
  const panel = el("aside", PANEL);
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

  /** Goes to the next or the previous stop from the selected one. */
  const step = (stops: FocusStop[], delta: number): void => {
    const now = stops.findIndex((stop) => editor.selection.has(stop.nodeId));
    const fromNowhere = delta > 0 ? 0 : stops.length - 1;
    goTo(stops[now < 0 ? fromNowhere : (now + delta + stops.length) % stops.length]);
  };

  const render = (): void => {
    if (!editor.accessibilityPreview) {
      panel.classList.add("hidden");
      shownKey = "";
      return;
    }
    panel.classList.remove("hidden");
    const stops = focusStops(editor.doc, editor.layout());
    const key = JSON.stringify(stops);
    if (key === shownKey) return;
    shownKey = key;
    const head = panelHead(stops.filter((stop) => stop.problem).length, () => setOpen(false));
    if (stops.length === 0) {
      panel.replaceChildren(head, el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.accessibility_empty()));
      return;
    }
    const list = el("ol", "list-none m-0 p-1.5 overflow-auto flex flex-col gap-0.75");
    list.append(...stops.map((stop) => stopButton(stop, () => goTo(stop))));
    panel.replaceChildren(
      head,
      list,
      stepButtons((delta) => step(stops, delta)),
    );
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
