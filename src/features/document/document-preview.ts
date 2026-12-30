// The pages of the document as they were typeset, or what is going on instead.

import { m } from "../../paraglide/messages.js";
import { say } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";

const PREVIEW =
  "document-preview relative min-h-0 border-l border-l-base-300 bg-base-100 [&_iframe]:block [&_iframe]:size-full [&_iframe]:border-0 [&.busy]:[&_iframe]:opacity-25 max-sm:border-t max-sm:border-t-base-300 max-sm:border-l-0";
const MESSAGE =
  "absolute inset-0 grid place-content-center justify-items-center m-0 py-0 px-[15%] text-base-content text-base text-center text-balance [.document-preview:not(.busy)_&]:hidden [&.alert]:top-0 [&.alert]:bottom-auto [&.alert]:right-auto [&.alert]:left-1/2 [&.alert]:flex [&.alert]:w-max [&.alert]:max-w-[calc(100%_-_48px)] [&.alert]:mt-6 [&.alert]:py-2.5 [&.alert]:px-3.5 [&.alert]:-translate-x-1/2 [&.alert]:text-left";

export interface DocumentPreview {
  element: HTMLElement;
  /** Says something over the pages; an empty text shows them. */
  say(text: string, level?: "error" | "busy" | null, ...actions: HTMLElement[]): void;
  /** Shows a PDF, or that it is ready where the browser has no viewer. */
  show(url: string): void;
}

export function createDocumentPreview(): DocumentPreview {
  const element = el("div", PREVIEW);
  const frame = el("iframe");
  frame.title = m.doc_preview_title();
  const message = el("p", MESSAGE);
  message.setAttribute("role", "status");
  element.append(frame, message);

  const preview: DocumentPreview = {
    element,
    say(text, level = null, ...actions) {
      say(message, text, level);
      message.append(...actions);
      element.classList.toggle("busy", text !== "");
    },
    show(url) {
      if (navigator.pdfViewerEnabled === false) return preview.say(m.doc_ready());
      frame.src = `${url}#toolbar=0&view=FitH`;
      preview.say("");
    },
  };
  return preview;
}
