// Small modal questions with named answers.

import { m } from "../paraglide/messages.js";

export interface Answer<T extends string> {
  id: T;
  label: string;
  kind?: "primary" | "danger";
}

/** Asks a question; resolves to the chosen answer, or null when it was closed. */
export function ask<T extends string>(title: string, content: string | HTMLElement, answers: Answer<T>[]): Promise<T | null> {
  const dialog = document.createElement("dialog");
  dialog.className = "ask m-auto w-[min(400px,calc(100vw-32px))] rounded-xl border border-slate-border bg-slate-surface p-5 text-slate-text shadow-island";
  dialog.setAttribute("aria-label", title);
  const heading = document.createElement("h2");
  heading.textContent = title;
  heading.className = "m-0 mb-1.5 font-display text-[17px] font-bold tracking-[-0.015em]";
  const body = typeof content === "string" ? document.createElement("p") : content;
  if (typeof content === "string") {
    body.textContent = content;
    body.className = "m-0 mb-4 text-[13px] leading-relaxed [overflow-wrap:anywhere]";
  }
  const foot = document.createElement("footer");
  foot.className = "flex flex-wrap justify-end gap-2";
  dialog.append(heading, body, foot);
  return new Promise((resolve) => {
    let chosen: T | null = null;
    for (const answer of [{ id: null, label: m.dialog_cancel() }, ...answers] as Array<Partial<Answer<T>> & { label: string }>) {
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        answer.kind === "primary"
          ? "primary-btn btn btn-primary btn-sm"
          : `ghost-btn btn btn-ghost btn-sm${answer.kind === "danger" ? " danger text-error" : ""}`;
      button.textContent = answer.label;
      button.addEventListener("click", () => {
        chosen = answer.id ?? null;
        dialog.close();
      });
      foot.appendChild(button);
      if (answer.kind === "primary") button.autofocus = true;
    }
    dialog.addEventListener("keydown", (event) => event.stopPropagation());
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(chosen);
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  });
}
