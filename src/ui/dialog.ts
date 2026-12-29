// Small modal questions with named answers.

import { m } from "../paraglide/messages.js";
import { removeAfterExit } from "./leave.ts";

export interface Answer<T extends string> {
  id: T;
  label: string;
  kind?: "primary" | "danger";
}

/** Asks a question; resolves to the chosen answer, or null when it was closed. */
export function ask<T extends string>(title: string, content: string | HTMLElement, answers: Answer<T>[]): Promise<T | null> {
  const dialog = document.createElement("dialog");
  dialog.className = "ask";
  dialog.setAttribute("aria-label", title);
  const heading = document.createElement("h2");
  heading.textContent = title;
  const body = typeof content === "string" ? document.createElement("p") : content;
  if (typeof content === "string") body.textContent = content;
  const foot = document.createElement("footer");
  dialog.append(heading, body, foot);
  return new Promise((resolve) => {
    let chosen: T | null = null;
    for (const answer of [{ id: null, label: m.dialog_cancel() }, ...answers] as Array<Partial<Answer<T>> & { label: string }>) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = answer.kind === "primary" ? "btn btn-primary btn-sm" : `btn btn-outline btn-sm${answer.kind === "danger" ? " danger" : ""}`;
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
      removeAfterExit(dialog);
      resolve(chosen);
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  });
}
