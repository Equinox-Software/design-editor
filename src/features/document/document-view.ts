// The dialog that exports the design as a PDF document: what goes in, beside the
// pages as LaTeX on the editor's server typeset them.

import { findTypesetter, typesetDocument } from "../../api/documents.ts";
import type { Editor } from "../../core/editing/state.ts";
import { reportSummary } from "../../exchange/documents/report.ts";
import { m } from "../../paraglide/messages.js";
import { downloadFile } from "../../platform/rasterize.ts";
import { errorMessage } from "../../shared/text.ts";
import type { Toast } from "../../ui/alert.ts";
import { createDialog } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { readChoice, rememberChoice } from "./document-choice.ts";
import { createDocumentContent } from "./document-content.ts";
import { documentOptions } from "./document-options.ts";
import { createDocumentPreview } from "./document-preview.ts";

/** Options are often changed in a row. */
const TYPESET_DELAY = 350;
const SLOW = 15_000;
const DIALOG =
  "[--dialog-width:1080px] h-[min(760px,calc(100dvh_-_24px))] [&_.dialog-body]:grid [&_.dialog-body]:grid-cols-[290px_1fr] [&_.dialog-body]:p-0 [&_.dialog-body]:border-t [&_.dialog-body]:border-t-base-300 [&_.dialog-body]:overflow-hidden [&_.track-note]:flex-1 [&_.track-note]:m-0 max-sm:[&_.dialog-body]:grid-cols-[1fr] max-sm:[&_.dialog-body]:grid-rows-[auto_1fr]";

export interface DocumentHooks {
  toast: Toast;
  /** Offers to install LaTeX; tells whether it is there afterwards. */
  installLatex(): Promise<boolean>;
}

const fileName = (design: string): string => `${(design || "design").replace(/[\\/:*?"<>|]+/g, "-").trim() || "design"}.pdf`;

export function openDocumentDialog(editor: Editor, { toast, installLatex }: DocumentHooks): void {
  const { doc } = editor;
  const choice = readChoice();
  const content = createDocumentContent(editor);
  const selected = doc.root.filter(({ id, type }) => type === "frame" && editor.selection.has(id)).map(({ id }) => id);
  let onlySelected = false;
  let pdf: { data: Blob; url: string } | null = null;
  let running: AbortController | null = null;
  let timer = 0;
  let canTypeset = false;

  const preview = createDocumentPreview();
  const summary = el("p", "track-note m-0 text-muted text-sm leading-[1.5]");
  const save = el("button", "btn btn-primary btn-sm", m.doc_download());
  save.disabled = true;

  const forget = (): void => {
    if (pdf) URL.revokeObjectURL(pdf.url);
    pdf = null;
    save.disabled = true;
  };

  const typeset = async (signal: AbortSignal): Promise<void> => {
    const report = content.reportOf(choice, onlySelected ? selected : undefined);
    summary.textContent = reportSummary(report);
    if (report.screens.length === 0) return preview.say(m.doc_no_screens());
    preview.say(m.doc_typesetting(), "busy");
    const body = await content.bodyOf(report, signal);
    if (!body) return;
    const slow = window.setTimeout(() => !signal.aborted && preview.say(m.doc_typesetting_slow(), "busy"), SLOW);
    const { data, missing } = await typesetDocument(body, signal).finally(() => window.clearTimeout(slow));
    if (signal.aborted) return;
    pdf = { data, url: URL.createObjectURL(data) };
    save.disabled = false;
    if (missing) summary.textContent += `. ${m.doc_missing_characters({ characters: missing })}`;
    preview.show(pdf.url);
  };

  const stop = (): void => {
    running?.abort();
    window.clearTimeout(timer);
    forget();
  };

  const update = (): void => {
    rememberChoice(choice);
    if (!canTypeset) return;
    stop();
    const { signal } = (running = new AbortController());
    timer = window.setTimeout(() => {
      typeset(signal).catch((cause: unknown) => {
        if (!signal.aborted) preview.say(m.doc_failed({ error: errorMessage(cause) }), "error");
      });
    }, TYPESET_DELAY);
  };

  const options = documentOptions(choice, selected.length, update, (isOnly) => {
    onlySelected = isOnly;
    update();
  });
  const dialog = createDialog({
    title: m.doc_export_title(),
    size: "full",
    className: DIALOG,
    onSubmit: () => {
      if (!pdf) return;
      const name = fileName(doc.name);
      downloadFile(name, pdf.data);
      toast(m.doc_exported({ name }), "success");
      dialog.close();
    },
    onClose: stop,
  });
  dialog.body.append(options.element, preview.element);
  dialog.foot.append(summary, save);
  dialog.open(options.first);

  const offerLatex = async (): Promise<void> => {
    const isThere = await installLatex();
    if (!dialog.element.isConnected) return;
    if (isThere) return start();
    preview.say(
      m.doc_no_latex(),
      "error",
      button("btn btn-outline btn-xs", m.doc_install_latex(), () => void offerLatex()),
    );
  };

  /** Typesets the first pages, or tells why there can be none. */
  const start = async (): Promise<void> => {
    preview.say(m.doc_looking(), "busy");
    const { isServer, engine, error } = await findTypesetter();
    if (!dialog.element.isConnected) return;
    canTypeset = isServer && !error && Boolean(engine);
    if (canTypeset) update();
    else if (isServer && !error) await offerLatex();
    else preview.say(error ?? m.doc_no_server(), "error");
  };
  void start();
}
