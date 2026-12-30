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
  const panel = el("aside", "island accessibility-preview hidden");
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
    const row = el("button", `accessibility-stop ${stop.role}${stop.problem ? " has-issue" : ""}`);
    row.type = "button";
    row.dataset.stop = String(stop.index);
    row.dataset.node = stop.nodeId;
    const number = el("span", "accessibility-stop-number");
    number.textContent = String(stop.index);
    const copy = el("span", "accessibility-stop-copy");
    const head = el("span", "accessibility-stop-head");
    const badge = el("span", `accessibility-role ${stop.role}`);
    badge.textContent = roleLabel(stop.role);
    const label = el("strong", "accessibility-stop-label");
    label.textContent = stop.label;
    head.append(badge, label);
    const meta = el("small", "accessibility-stop-meta");
    meta.textContent = `${stop.screen} · ${stop.name}`;
    copy.append(head, meta);
    if (stop.problem) {
      const issue = el("small", "accessibility-stop-issue");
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
    const head = el("header", "accessibility-head");
    const heading = el("div", "accessibility-heading");
    const title = el("strong", "", m.accessibility_preview());
    heading.append(title);
    if (issues > 0) heading.append(el("span", "accessibility-summary", issues === 1 ? m.app_focus_issues_one() : m.app_focus_issues_many({ count: issues })));
    head.append(
      heading,
      glyphButton("btn btn-ghost btn-square btn-sm", "close", m.accessibility_close(), m.accessibility_close(), () => setOpen(false)),
    );
    panel.appendChild(head);

    if (stops.length === 0) {
      panel.appendChild(el("div", "empty-note", m.accessibility_empty()));
      return;
    }

    const list = el("ol", "accessibility-stops");
    list.append(...stops.map(stopButton));
    panel.appendChild(list);

    const currentIndex = (): number => stops.findIndex((stop) => editor.selection.has(stop.nodeId));
    const step = (delta: number): void => {
      const now = currentIndex();
      const next = now < 0 ? (delta > 0 ? 0 : stops.length - 1) : (now + delta + stops.length) % stops.length;
      goTo(stops[next]);
    };
    const nav = el("footer", "accessibility-nav");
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
