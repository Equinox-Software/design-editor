// One-click requests offered above the agent input.

import { m } from "../../paraglide/messages.js";
import { button } from "../../ui/dom.ts";

interface StarterPrompt {
  id: string;
  label(): string;
  title(): string;
  prompt: string;
}

export const STARTER_PROMPTS: readonly StarterPrompt[] = [
  { id: "responsive", label: m.agent_starter_responsive, title: m.agent_starter_responsive_title, prompt: "make this screen responsive" },
  { id: "contrast", label: m.agent_starter_contrast, title: m.agent_starter_contrast_title, prompt: "fix contrast issues" },
  { id: "rename", label: m.agent_starter_rename, title: m.agent_starter_rename_title, prompt: "rename layers meaningfully" },
  { id: "empty", label: m.agent_starter_empty, title: m.agent_starter_empty_title, prompt: "create a matching empty state" },
];

const STARTER =
  "starter-prompt border border-base-300 rounded-xl bg-base-100 text-muted py-0.5 px-1.75 text-xs leading-[1.4] whitespace-nowrap hover:border-[color:color-mix(in_srgb,var(--accent)_40%,var(--border))] hover:bg-primary-soft hover:text-primary focus-visible:border-[color:color-mix(in_srgb,var(--accent)_40%,var(--border))] focus-visible:bg-primary-soft focus-visible:text-primary";

export const starterButtons = (run: (prompt: string) => void): HTMLElement[] =>
  STARTER_PROMPTS.map(({ id, label, title, prompt }) => {
    const chip = button(STARTER, label(), () => run(prompt), title());
    chip.dataset.prompt = id;
    chip.setAttribute("aria-label", m.agent_starter_aria({ label: label() }));
    return chip;
  });
