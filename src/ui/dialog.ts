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

const SIZES: Record<NonNullable<DialogOptions["size"]>, string> = {
  small: "[--dialog-width:400px]",
  medium: "[--dialog-width:520px]",
  large: "[--dialog-width:640px]",
  full: "[--dialog-width:1600px] h-[calc(100dvh_-_24px)] max-h-none",
};

let count = 0;

export function createDialog({ title: text, size = "small", className = "", onClose, onSubmit }: DialogOptions): Dialog {
  const element = el(
    "dialog",
    `dialog w-[min(var(--dialog-width),calc(100vw_-_24px))] max-w-none max-h-[min(720px,calc(100dvh_-_24px))] p-0 overflow-hidden border border-base-300 rounded-xl bg-base-100 text-base-content shadow-island backdrop:bg-[color:rgba(20,20,18,0.34)] backdrop:backdrop-blur-[2px] ${SIZES[size]}${className ? ` ${className}` : ""}`,
  );
  const title = el("h2", "dialog-title m-0 font-display text-xl font-bold tracking-[-0.015em] leading-[1.3] wrap-anywhere", text);
  title.id = `dialog-title-${++count}`;
  element.setAttribute("aria-labelledby", title.id);
  const cross = glyphButton(
    "btn btn-ghost btn-sm dialog-close absolute top-3 right-3 motion-safe:[&.nudge]:animate-[nudge_0.36s_var(--ease-out)]",
    "close",
    m.close(),
    m.close(),
    () => close(),
  );
  const head = el("header", "dialog-head flex flex-none flex-wrap items-center gap-y-1 gap-x-2.5 pt-3.5 pb-2.5 pr-13.5 pl-5 max-sm:pl-4");
  head.append(title, cross);
  const body = el(
    "div",
    "dialog-body flex-auto min-h-0 pt-0.5 pb-4.5 px-5 overflow-auto overscroll-contain outline-none text-base leading-[1.5] [:where(&)>p]:m-0 [:where(&)>p]:wrap-anywhere max-sm:px-4",
  );
  const foot = el(
    "footer",
    `dialog-foot flex flex-none flex-wrap items-center justify-end gap-2 px-5 empty:hidden max-sm:px-4 ${size === "small" ? "pb-4.5" : "py-3 border-t border-t-base-300"}`,
  );
  const frame = el(onSubmit ? "form" : "div", "flex flex-col h-full max-h-[inherit]");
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
    const dialog = createDialog({ title, className: "ask has-[.framework-switch]:[--dialog-width:520px]", onClose: () => resolve(chosen) });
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
    const input = el("input", "input w-full");
    Object.assign(input, { value, spellcheck: false });
    input.setAttribute("aria-label", label);
    input.addEventListener("input", () => input.setCustomValidity(""));
    const dialog = createDialog({
      title,
      className: "ask has-[.framework-switch]:[--dialog-width:520px]",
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
