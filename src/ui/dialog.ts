// The one frame of all dialogs: a title with the X in the top right corner,
// a body that scrolls and a footer that only holds what can be done.

import { m } from "../paraglide/messages.js";
import { button, el } from "./dom.ts";
import { glyphButton } from "./glyphs.ts";
import { removeAfterExit } from "./leave.ts";

export interface DialogOptions {
  title: string;
  /** `small` for questions, `medium` for a few fields, `large` for lists, `full` for work areas. */
  size?: "small" | "medium" | "large" | "full";
  className?: string;
  /** Called once when the dialog is closed, however that happened. */
  onClose?(): void;
  /** What Enter in a field and the submit button do. */
  onSubmit?(): void;
}

export interface Dialog {
  element: HTMLDialogElement;
  head: HTMLElement;
  title: HTMLHeadingElement;
  body: HTMLElement;
  /** Left out of the page while it is empty. */
  foot: HTMLElement;
  /** Shows it, with the focus on the given element, else on the first field or the main action. */
  open(focus?: HTMLElement | null): void;
  close(): void;
  /** While locked, only the code that locked it can close the dialog. */
  setLocked(isLocked: boolean): void;
}

const FIELDS = "input:not([type=checkbox], [type=radio], :disabled), textarea, select";

let count = 0;

export function createDialog({ title: text, size = "small", className = "", onClose, onSubmit }: DialogOptions): Dialog {
  const element = el("dialog", `dialog dialog-${size}${className ? ` ${className}` : ""}`);
  const title = el("h2", "dialog-title", text);
  title.id = `dialog-title-${++count}`;
  element.setAttribute("aria-labelledby", title.id);
  const cross = glyphButton("btn btn-ghost btn-sm dialog-close", "close", m.close(), m.close(), () => close());
  const head = el("header", "dialog-head");
  head.append(title, cross);
  const body = el("div", "dialog-body");
  const foot = el("footer", "dialog-foot");
  const frame = el(onSubmit ? "form" : "div", "dialog-frame");
  frame.append(head, body, foot);
  element.append(frame);

  let isLocked = false;
  let isTouched = false;
  let isClosed = false;

  const finish = (): void => {
    if (isClosed) return;
    isClosed = true;
    removeAfterExit(element);
    onClose?.();
  };
  const close = (): void => {
    if (element.open) element.close?.();
    finish();
  };

  frame.addEventListener("submit", (event) => {
    event.preventDefault();
    onSubmit?.();
  });
  frame.addEventListener("input", () => (isTouched = true));

  // A press that starts in a field and ends outside of the dialog is no click on the backdrop.
  let isBackdropPress = false;
  element.addEventListener("pointerdown", (event) => (isBackdropPress = event.target === element));
  element.addEventListener("click", (event) => {
    if (event.target !== element || !isBackdropPress || isLocked) return;
    if (!isTouched) return close();
    // What was typed is not thrown away by a click beside the dialog; the X shows the way out.
    cross.classList.remove("nudge");
    void cross.offsetWidth;
    cross.classList.add("nudge");
  });
  element.addEventListener("cancel", (event) => {
    if (event.target !== element) return;
    event.preventDefault();
    if (!isLocked) close();
  });
  element.addEventListener("close", finish);
  // Shortcuts of the editor must not reach the design behind the dialog.
  element.addEventListener("keydown", (event) => event.stopPropagation());

  return {
    element,
    head,
    title,
    body,
    foot,
    open(focus) {
      isClosed = isTouched = false;
      document.body.append(element);
      if (typeof element.showModal === "function") element.showModal();
      else element.setAttribute("open", "");
      const target = focus ?? body.querySelector<HTMLElement>(FIELDS) ?? foot.querySelector<HTMLElement>(".btn-primary:not(:disabled)") ?? cross;
      target.focus();
    },
    close,
    setLocked(locked) {
      isLocked = locked;
      cross.disabled = locked;
    },
  };
}

export interface Answer<T extends string> {
  id: T;
  label: string;
  kind?: "primary" | "danger";
}

/** Asks a question; resolves to the chosen answer, or null when it was closed. */
export function ask<T extends string>(title: string, content: string | HTMLElement, answers: Answer<T>[]): Promise<T | null> {
  return new Promise((resolve) => {
    let chosen: T | null = null;
    const dialog = createDialog({ title, className: "ask", onClose: () => resolve(chosen) });
    dialog.body.append(typeof content === "string" ? el("p", "", content) : content);
    for (const { id, label, kind } of answers) {
      const look = kind === "primary" ? "btn-primary" : kind === "danger" ? "btn-outline btn-error" : "btn-outline";
      dialog.foot.append(
        button(`btn ${look} btn-sm`, label, () => {
          chosen = id;
          dialog.close();
        }),
      );
    }
    dialog.open();
  });
}

/** Asks for a name; resolves to null when it was closed. `check` returns what is wrong with a name, or null. */
export function askName(
  title: string,
  label: string,
  value: string,
  submit: string,
  check: (name: string) => string | null = () => null,
): Promise<string | null> {
  return new Promise((resolve) => {
    let chosen: string | null = null;
    const input = el("input", "input ask-name");
    Object.assign(input, { value, spellcheck: false });
    input.setAttribute("aria-label", label);
    input.addEventListener("input", () => input.setCustomValidity(""));
    const dialog = createDialog({
      title,
      className: "ask",
      onClose: () => resolve(chosen),
      onSubmit: () => {
        const name = input.value.trim();
        const problem = name ? check(name) : m.dialog_field_missing({ label });
        if (problem) {
          input.setCustomValidity(problem);
          input.reportValidity();
          return;
        }
        chosen = name;
        dialog.close();
      },
    });
    const confirm = el("button", "btn btn-primary btn-sm", submit);
    confirm.type = "submit";
    dialog.body.append(input);
    dialog.foot.append(confirm);
    dialog.open(input);
    input.select();
  });
}
