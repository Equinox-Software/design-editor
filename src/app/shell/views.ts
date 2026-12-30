// The views of the window: which tab leads where, and which view is open. A view
// is one entry added in main.ts; nothing else has to know the list.

import type { Look } from "../../core/components/looks.ts";
import { $ } from "../base/page.ts";

type Tab =
  | "canvas"
  | "code"
  | "tokens"
  | "overview"
  | "checks"
  | "screens"
  | "requirements"
  | "history"
  | "live"
  | "jsonforms"
  | "rust"
  | "icons"
  | "texts"
  | "components"
  | "settings"
  | "docs";

export interface View {
  id: Tab;
  panel: HTMLElement;
  /** Called when the view opens; `render` when left out. */
  show?(): void;
  /** Called after changes of the design while the view is open. */
  render?(): void;
}

export interface Views {
  add(...added: View[]): void;
  open(tab: Tab): void;
  /** Opens a view, or goes back to the canvas when it is open. */
  toggle(tab: Tab): void;
  isOpen(tab: Tab): boolean;
  render(): void;
  /** Some views only make sense for one look. */
  lookChanged(): void;
  /** Every view a tab leads to at the moment. */
  links(): Array<{ label: string; open(): void }>;
}

/** Tab strips move the selection with the arrow keys, Home and End. */
function nextInStrip(key: string, index: number, count: number): number | null {
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  return key === "End" ? count - 1 : null;
}

export function createViews(stage: HTMLElement, look: () => Look, leaveCanvas: () => void, onOpen?: (tab: Tab) => void): Views {
  const views = new Map<Tab, View>();
  const mainTabs = [...document.querySelectorAll<HTMLButtonElement>("#tabs .tab")];
  const subtabs = $("#subtabs");
  const groupedTabs = [...subtabs.querySelectorAll<HTMLButtonElement>(".tab")];
  const codeButton = $<HTMLButtonElement>("#code-open");
  const checksButton = $<HTMLButtonElement>("#checks-open");
  const settingsButton = $<HTMLButtonElement>("#settings-open");
  /** The view each group was last left at. */
  const lastInGroup = new Map<string, Tab>();

  /** Some code is only of use for one look, such as Rust for egui. */
  const fitsLook = (button: HTMLButtonElement): boolean => !button.dataset.look || button.dataset.look === look();
  const isTabShown = (button: HTMLButtonElement): boolean => button.dataset.group === stage.dataset.group && fitsLook(button);

  const isOpen = (tab: Tab): boolean => stage.dataset.view === tab;

  /** The tabs of a group stand in the header of the open view, in place of its title. */
  const placeSubtabs = (tab: Tab): void => {
    const head = views.get(tab)?.panel.querySelector(".code-head");
    if (!head || head.firstElementChild === subtabs) return;
    const focused = subtabs.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    head.prepend(subtabs);
    focused?.focus();
  };

  const markTabs = (tab: Tab, group: string | undefined): void => {
    let isReachable = false;
    for (const button of [...mainTabs, ...groupedTabs]) {
      const isGrouped = groupedTabs.includes(button);
      button.classList.toggle("hidden", isGrouped && !isTabShown(button));
      const isActive = button.dataset.tab === tab || (!isGrouped && group !== undefined && button.dataset.group === group);
      button.setAttribute("aria-selected", String(isActive));
      button.tabIndex = isActive ? 0 : -1;
      if (!isActive) continue;
      isReachable = true;
      // Keyboard navigation can reach a tab the strip scrolled out of view.
      button.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    // Views without a tab leave the strip reachable through its first one.
    if (!isReachable) mainTabs[0].tabIndex = 0;
  };

  const markButton = (button: HTMLButtonElement, isActive: boolean): void => {
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  };

  const open = (tab: Tab): void => {
    if (tab !== "canvas") leaveCanvas();
    stage.dataset.view = tab;
    const group = groupedTabs.find((button) => button.dataset.tab === tab)?.dataset.group;
    markButton(codeButton, group === "source");
    markButton(checksButton, tab === "checks");
    settingsButton.setAttribute("aria-expanded", String(tab === "settings"));
    if (group) {
      lastInGroup.set(group, tab);
      stage.dataset.group = group;
    } else {
      delete stage.dataset.group;
    }
    subtabs.classList.toggle("hidden", !group);
    for (const view of views.values()) view.panel.classList.toggle("hidden", view.id !== tab);
    if (group) placeSubtabs(tab);
    markTabs(tab, group);
    const view = views.get(tab);
    if (view?.show) view.show();
    else view?.render?.();
    onOpen?.(tab);
  };

  const toggle = (tab: Tab): void => open(isOpen(tab) ? "canvas" : tab);

  const follow = (button: HTMLButtonElement): void => {
    const { tab, group } = button.dataset;
    if (group && lastInGroup.get(group) === "rust" && look() !== "egui") lastInGroup.delete(group);
    open((tab ?? lastInGroup.get(group!) ?? groupedTabs.find((entry) => entry.dataset.group === group)!.dataset.tab) as Tab);
  };

  for (const strip of [mainTabs, groupedTabs]) {
    for (const button of strip) {
      button.addEventListener("click", () => follow(button));
      button.addEventListener("keydown", (event) => {
        const shown = strip.filter((entry) => !entry.classList.contains("hidden"));
        const next = nextInStrip(event.key, shown.indexOf(button), shown.length);
        if (next === null) return;
        event.preventDefault();
        follow(shown[next]);
        shown[next].focus();
      });
    }
  }

  codeButton.addEventListener("click", () => open(stage.dataset.group === "source" ? "canvas" : (lastInGroup.get("source") ?? "code")));
  checksButton.addEventListener("click", () => toggle("checks"));
  settingsButton.addEventListener("click", () => toggle("settings"));

  return {
    add(...added) {
      for (const view of added) views.set(view.id, view);
    },
    open,
    toggle,
    isOpen,
    render: () => views.get(stage.dataset.view as Tab)?.render?.(),
    lookChanged() {
      for (const button of groupedTabs) button.classList.toggle("hidden", !isTabShown(button));
      if (isOpen("rust") && look() !== "egui") open("code");
    },
    links: () =>
      [...mainTabs, ...groupedTabs]
        .filter((button) => button.dataset.tab && fitsLook(button))
        .map((button) => ({ label: button.textContent ?? "", open: () => follow(button) })),
  };
}
