// What the design checks found, and what they looked at.

import type { CheckFinding, CheckKind } from "../../core/checks.ts";
import type { Editor } from "../../core/state.ts";
import { levelIcon } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { staleFor } from "../../ui/stale.ts";

type CheckIconName =
  | "contrast"
  | "text"
  | "layout"
  | "targets"
  | "viewports"
  | "tokens"
  | "flow"
  | "libraries"
  | "accessibility"
  | "translations"
  | "ok"
  | "warning"
  | "error"
  | "arrow";

const CHECK_ICON_PATHS: Record<CheckIconName, string[]> = {
  contrast: ["M8 2.3a5.7 5.7 0 1 0 0 11.4A5.7 5.7 0 0 0 8 2.3z", "M8 2.6v10.8", "M5 8h2.1", "M5.7 6.1h1.4", "M5.7 9.9h1.4"],
  accessibility: ["M8 4.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6z", "M3 6.2l5 .9 5-.9", "M8 7.1v3", "M5.8 14.2 8 10.1l2.2 4.1"],
  translations: ["M2 4h7", "M5.5 2.4V4", "M7.6 4C7 6.6 5 8.8 2.4 10", "M3.7 6.2c.9 1.6 2.2 2.8 3.8 3.6", "M8 14l3-7.2L14 14", "M9.1 11.4h3.8"],
  text: ["M3.6 4h8.8", "M8 4v8.4", "M6.2 12.4h3.6"],
  layout: ["M2.5 3.2h7.5v7.5H2.5z", "M6 5.8h7.5v7.5H6z"],
  targets: ["M8 4.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z", "M8 1.8v1.7", "M8 12.5v1.7", "M1.8 8h1.7", "M12.5 8h1.7"],
  viewports: ["M2.4 3.4h11.2v7H2.4z", "M6 12.6h4", "M8 10.4v2.2"],
  tokens: ["M8 2.2l4.6 5.8L8 13.8 3.4 8z", "M6 8l1.2 1.2L10 6.2"],
  flow: ["M3 5h9.2", "M9.6 2l3 3-3 3", "M13 11H3.8", "M6.4 8l-3 3 3 3"],
  libraries: ["M5 2.8h7.2v9.5H5z", "M3.2 4.6v9h6.8"],
  ok: ["M8 1.9a6.1 6.1 0 1 0 0 12.2A6.1 6.1 0 0 0 8 1.9z", "M5.3 8.3l1.9 1.9 3.6-3.9"],
  warning: ["M8 2.2 14.6 13.7H1.4z", "M8 6.4v3.3", "M8 11.6h.1"],
  error: ["M5.4 1.8h5.2l3.6 3.6v5.2l-3.6 3.6H5.4l-3.6-3.6V5.4z", "M8 4.9v3.9", "M8 11.1h.1"],
  arrow: ["M3.5 8h9", "M9 4.5L12.5 8 9 11.5"],
};

const CHECK_GROUPS: Record<CheckKind, { icon: CheckIconName; description: string }> = {
  Contrast: { icon: "contrast", description: "Texts and linked icons against the color behind them (WCAG 2.2 AA)." },
  Accessibility: { icon: "accessibility", description: "Names for links, pictures and fields that a screen reader can read out." },
  Translations: { icon: "translations", description: "Texts missing in a language, or too long for their box in it." },
  Text: { icon: "text", description: "Readable text sizes, and text that fits inside its box." },
  Layout: { icon: "layout", description: "Layers cut off by, or placed outside, their parent frame." },
  Targets: { icon: "targets", description: "Linked layers at least 24 × 24 so they are easy to tap." },
  Viewports: { icon: "viewports", description: "Screens that hold together at phone, tablet and desktop sizes." },
  Tokens: { icon: "tokens", description: "Missing design tokens referenced by fills, text or borders." },
  Flow: { icon: "flow", description: "Links, start screens and navigation between screens." },
  Libraries: { icon: "libraries", description: "Shared design libraries referenced by this document." },
};

function checkIcon(name: CheckIconName, className = "checks-icon"): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  for (const d of CHECK_ICON_PATHS[name]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
}

function renderCheckOverview(status: "ok" | "warnings" | "errors", errors: number, warnings: number, areas: number): HTMLElement {
  const card = el("section", "checks-overview");
  card.dataset.status = status;
  const mark = el("span", "checks-overview-mark");
  mark.appendChild(checkIcon(status === "errors" ? "error" : status === "warnings" ? "warning" : "ok", "checks-icon checks-overview-icon"));
  const body = el("div", "checks-overview-body");
  const eyebrow = el("span", "checks-eyebrow");
  eyebrow.textContent = "Accessibility audit";
  const title = document.createElement("h2");
  title.className = "checks-overview-title";
  title.textContent = status === "errors" ? "Needs attention" : status === "warnings" ? "Worth a look" : "All clear";
  const copy = el("p", "checks-overview-copy");
  if (status === "ok") {
    copy.textContent = "No findings - contrast, text, sizes, links and viewports look fine.";
  } else {
    const parts: string[] = [];
    if (errors > 0) parts.push(`${errors} ${errors === 1 ? "error" : "errors"}`);
    if (warnings > 0) parts.push(`${warnings} ${warnings === 1 ? "warning" : "warnings"}`);
    copy.textContent = `${parts.join(", ")} across ${areas} ${areas === 1 ? "area" : "areas"}. Click a finding to jump to its layer.`;
  }
  const stats = el("div", "checks-stats");
  const addStat = (count: number, one: string, many: string, tone: string): void => {
    const chip = el("span", `checks-stat ${tone}${count === 0 ? " is-zero" : ""}`);
    const value = document.createElement("strong");
    value.textContent = String(count);
    chip.append(value, document.createTextNode(` ${count === 1 ? one : many}`));
    stats.appendChild(chip);
  };
  addStat(errors, "error", "errors", "error");
  addStat(warnings, "warning", "warnings", "warning");
  addStat(areas, "area", "areas", "neutral");
  body.append(eyebrow, title, copy, stats);
  card.append(mark, body);
  return card;
}

function renderCheckedAreas(): HTMLElement {
  const box = el("section", "checks-covered");
  box.setAttribute("aria-labelledby", "checks-covered-title");
  const head = el("header", "checks-covered-head");
  const title = document.createElement("h3");
  title.className = "checks-covered-title";
  title.id = "checks-covered-title";
  title.textContent = "Checked areas";
  const copy = el("span", "checks-covered-copy");
  copy.textContent = "Slate runs these checks on every change.";
  head.append(title, copy);
  const grid = el("div", "checks-covered-grid");
  for (const kind of Object.keys(CHECK_GROUPS) as CheckKind[]) {
    const info = CHECK_GROUPS[kind];
    const item = el("div", "checks-covered-item");
    const icon = el("span", "checks-covered-icon");
    icon.appendChild(checkIcon(info.icon));
    const text = el("span", "checks-covered-text");
    const name = document.createElement("strong");
    name.textContent = kind;
    const description = document.createElement("small");
    description.textContent = info.description;
    text.append(name, description);
    item.append(icon, text);
    grid.appendChild(item);
  }
  box.append(head, grid);
  return box;
}

const checkHandlers = new WeakMap<HTMLElement, (id: string) => void>();
const checkFixHandlers = new WeakMap<HTMLElement, (finding: CheckFinding) => void>();
const checkContent = new WeakMap<HTMLElement, { editor: Editor; key: string }>();

/** Renders the design checks as an audit overview, grouped by kind; a click jumps to the layer. */
export function renderChecks(
  editor: Editor,
  container: HTMLElement,
  summary: HTMLElement,
  check: () => CheckFinding[],
  onJump: (id: string) => void,
  onFix?: (finding: CheckFinding) => void,
): void {
  checkHandlers.set(container, onJump);
  if (onFix) checkFixHandlers.set(container, onFix);
  else checkFixHandlers.delete(container);
  if (!staleFor(container, editor, String(editor.docRevision))) return;
  const findings = check();
  let errors = 0;
  for (const finding of findings) if (finding.severity === "error") errors += 1;
  const warnings = findings.length - errors;
  summary.textContent = `${errors} ${errors === 1 ? "error" : "errors"}, ${warnings} ${warnings === 1 ? "warning" : "warnings"}`;
  const contentKey = JSON.stringify(findings);
  const previous = checkContent.get(container);
  if (previous?.editor === editor && previous.key === contentKey) return;
  checkContent.set(container, { editor, key: contentKey });
  container.replaceChildren();
  const kinds = new Map<CheckKind, CheckFinding[]>();
  for (const finding of findings) {
    const list = kinds.get(finding.kind);
    if (list) list.push(finding);
    else kinds.set(finding.kind, [finding]);
  }
  const status = errors > 0 ? "errors" : warnings > 0 ? "warnings" : "ok";
  const areas = findings.length === 0 ? Object.keys(CHECK_GROUPS).length : kinds.size;
  const page = el("div", "checks-page");
  page.appendChild(renderCheckOverview(status, errors, warnings, areas));
  if (findings.length === 0) {
    page.appendChild(renderCheckedAreas());
  } else {
    const groups = el("div", "check-groups");
    for (const [kind, group] of kinds) {
      const info = CHECK_GROUPS[kind];
      const box = el("section", "check-group");
      box.dataset.kind = kind;
      const titleId = `check-group-${kind.toLowerCase()}`;
      box.setAttribute("aria-labelledby", titleId);
      const head = el("header", "check-group-head");
      const icon = el("span", "check-group-icon");
      icon.appendChild(checkIcon(info.icon));
      const heading = el("div", "check-group-heading");
      const title = document.createElement("h3");
      title.className = "check-group-title";
      title.id = titleId;
      const name = el("span", "check-group-name");
      name.textContent = kind;
      const count = el("span", "check-group-count");
      count.textContent = String(group.length);
      count.setAttribute("aria-label", `${group.length} ${group.length === 1 ? "finding" : "findings"}`);
      title.append(name, document.createTextNode(" "), count);
      const description = el("p", "check-group-copy");
      description.textContent = info.description;
      heading.append(title, description);
      head.append(icon, heading);
      box.appendChild(head);
      const list = el("ul", "check-list");
      for (const finding of group) {
        const row = el("button", `check-row ${finding.severity}`);
        row.type = "button";
        const badge = el("span", `check-severity ${finding.severity}`);
        badge.append(levelIcon(finding.severity), finding.severity === "error" ? "Error" : "Warning");
        const message = el("span", "check-message");
        message.textContent = finding.message;
        row.append(badge, message);
        const { nodeId } = finding;
        if (nodeId) {
          row.title = "Jump to layer";
          const jump = el("span", "check-jump");
          jump.appendChild(checkIcon("arrow"));
          row.appendChild(jump);
          row.addEventListener("click", () => checkHandlers.get(container)?.(nodeId));
        } else {
          row.disabled = true;
        }
        const item = el("li", "check-item");
        item.appendChild(row);
        const fix = finding.fix && finding.nodeId ? checkFixHandlers.get(container) : undefined;
        if (finding.fix && finding.nodeId && fix) {
          const button = el("button", "check-fix", "Fix");
          button.type = "button";
          button.title = finding.fix.label;
          button.setAttribute("aria-label", `Fix: ${finding.fix.label}`);
          button.addEventListener("click", () => checkFixHandlers.get(container)?.(finding));
          item.appendChild(button);
        }
        list.appendChild(item);
      }
      box.appendChild(list);
      groups.appendChild(box);
    }
    page.appendChild(groups);
  }
  container.appendChild(page);
}
