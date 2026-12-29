// A dismissible getting-started checklist for the empty inspector.

import type { Editor } from "../core/state.ts";
import { safeLocalStorage, type StorageLike } from "../platform/design-storage.ts";
import { el } from "./dom.ts";

export const ONBOARDING_STORAGE_KEY = "slate.onboarding.v1";
export const TOUR_SEEN_KEY = "slate.tour.v1";

export type OnboardingStepId = "frame" | "preview" | "checks" | "share" | "tour";

export interface OnboardingState {
  dismissed: boolean;
  completed: OnboardingStepId[];
}

const STEP_IDS: readonly OnboardingStepId[] = ["frame", "preview", "checks", "share", "tour"];

export interface OnboardingStep {
  id: OnboardingStepId;
  label: string;
  hint: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  { id: "frame", label: "Add a screen", hint: "Start a screen with a frame" },
  { id: "preview", label: "Try the preview", hint: "Click through the design as a user would" },
  { id: "checks", label: "Run the design checks", hint: "Find contrast, text and size issues" },
  { id: "share", label: "Share a link", hint: "Copy a design or review link" },
  { id: "tour", label: "Take the welcome tour", hint: "A 20 second tour of the editor" },
];

/** Reads the checklist state from browser storage; broken values start fresh. */
export function loadOnboarding(storage: StorageLike | null = safeLocalStorage()): OnboardingState {
  try {
    const raw = storage?.getItem(ONBOARDING_STORAGE_KEY) ?? "null";
    const parsed = JSON.parse(raw) as Partial<OnboardingState> | null;
    if (!parsed || typeof parsed !== "object") return { dismissed: false, completed: [] };
    return {
      dismissed: parsed.dismissed === true,
      completed: Array.isArray(parsed.completed) ? STEP_IDS.filter((id) => parsed.completed!.includes(id)) : [],
    };
  } catch {
    return { dismissed: false, completed: [] };
  }
}

export function saveOnboarding(state: OnboardingState, storage: StorageLike | null = safeLocalStorage()): void {
  try {
    storage?.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be full or unavailable; the checklist still works this session.
  }
}

/** Marks a step as done; dispatches an update for any visible checklist. */
export function markOnboardingStep(id: OnboardingStepId, storage: StorageLike | null = safeLocalStorage()): boolean {
  const state = loadOnboarding(storage);
  if (state.completed.includes(id)) return false;
  saveOnboarding({ ...state, completed: [...state.completed, id] }, storage);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("editor:onboarding-changed"));
  return true;
}

export function dismissOnboarding(storage: StorageLike | null = safeLocalStorage()): void {
  const state = loadOnboarding(storage);
  saveOnboarding({ ...state, dismissed: true }, storage);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("editor:onboarding-changed"));
}

export function resetOnboarding(storage: StorageLike | null = safeLocalStorage()): void {
  saveOnboarding({ dismissed: false, completed: [] }, storage);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("editor:onboarding-changed"));
}

function tourSeen(storage: StorageLike | null): boolean {
  try {
    return storage?.getItem(TOUR_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

/** The checklist for the empty inspector; null once dismissed or unavailable. */
export function createOnboardingChecklist(editor: Editor, storage: StorageLike | null = safeLocalStorage()): HTMLElement | null {
  const state = loadOnboarding(storage);
  if (state.dismissed) return null;
  const section = el("section", "onboarding");
  section.setAttribute("aria-label", "Getting started");

  const draw = (): void => {
    const current = loadOnboarding(storage);
    if (current.dismissed) {
      section.remove();
      return;
    }
    const hasFrame = editor.doc.root.some((node) => node.type === "frame");
    const completed = new Set(current.completed);
    if (hasFrame) completed.add("frame");
    if (tourSeen(storage)) completed.add("tour");
    section.replaceChildren();

    const head = el("div", "onboarding-head");
    const title = el("strong");
    title.textContent = "Getting started";
    const count = el("span", "onboarding-count");
    count.textContent = `${completed.size} of ${ONBOARDING_STEPS.length}`;
    const dismiss = el("button", "onboarding-dismiss");
    dismiss.type = "button";
    dismiss.textContent = "×";
    dismiss.title = "Dismiss checklist";
    dismiss.setAttribute("aria-label", "Dismiss getting started checklist");
    dismiss.addEventListener("click", () => {
      dismissOnboarding(storage);
      draw();
    });
    head.append(title, count, dismiss);
    section.appendChild(head);

    const list = el("ul", "onboarding-list");
    const allDone = ONBOARDING_STEPS.every((step) => completed.has(step.id));
    if (allDone) {
      const done = el("li", "onboarding-done");
      done.textContent = "You are all set. Select a layer to start editing.";
      list.appendChild(done);
    }
    for (const step of ONBOARDING_STEPS) {
      const done = completed.has(step.id);
      const item = el("li", `onboarding-item${done ? " done" : ""}`);
      const button = el("button", "onboarding-step");
      button.type = "button";
      button.dataset.step = step.id;
      button.disabled = done;
      const mark = el("span", "onboarding-mark");
      mark.textContent = done ? "✓" : "○";
      const copy = el("span", "onboarding-copy");
      const label = el("span", "onboarding-label");
      label.textContent = step.label;
      const hint = el("small", "onboarding-hint");
      hint.textContent = step.hint;
      copy.append(label, hint);
      button.append(mark, copy);
      if (!done) {
        button.addEventListener("click", () => {
          markOnboardingStep(step.id, storage);
          if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("editor:onboarding-action", { detail: { step: step.id } }));
          draw();
        });
      }
      item.appendChild(button);
      list.appendChild(item);
    }
    section.appendChild(list);
  };

  const onChanged = (): void => {
    if (!section.isConnected) {
      window.removeEventListener("editor:onboarding-changed", onChanged);
      return;
    }
    draw();
  };
  if (typeof window !== "undefined") window.addEventListener("editor:onboarding-changed", onChanged);
  draw();
  return section;
}
