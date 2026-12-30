// The dialog that exports the design as a PDF document: what goes in, beside the
// pages as LaTeX on the editor's server typeset them.

import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { SEGMENTS, SETTINGS_LABEL, SETTINGS_ROW } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { say, type Toast } from "../../ui/alert.ts";
import { createDialog } from "../../ui/dialog.ts";
import type { Editor } from "../../core/editing/state.ts";
import { estimateTextWidth, type TextWidth } from "../../core/design/text-metrics.ts";
import { ownFont } from "../../core/design/fonts.ts";
import { downloadFile, rasterize } from "../../platform/rasterize.ts";
import { buildReport, reportSummary, type Report, type ReportOptions } from "../../exchange/documents/report.ts";
import { mapDiagram, navigationDiagram, placeDiagram } from "../../exchange/documents/report-diagram.ts";

import { serializeDesign } from "../../core/format/serialize.ts";
import type { MapArea } from "../../exchange/diagrams/screen-map-picture.ts";
import { FLOW_PICTURE, placePicture, stateFlowPicture, type PrintReport } from "../../exchange/documents/print-report.ts";

export type DocumentChoice = Omit<ReportOptions, "frames">;
type Choice = DocumentChoice;

const KEY = "slate.document";
const DEFAULT: Choice = { comments: "all", stories: true, flow: true, tasks: true, tokens: false };

export interface DocumentPreset {
  id: string;
  label: string;
  hint: string;
  options: Choice;
}

/** Starting points for the document export; every field stays editable afterwards. */
export const DOCUMENT_PRESETS: readonly DocumentPreset[] = [
  {
    id: "review",
    label: m.doc_preset_review(),
    hint: m.doc_preset_review_hint(),
    options: { comments: "all", stories: false, flow: false, tasks: true, tokens: false },
  },
  {
    id: "handoff",
    label: m.doc_preset_handoff(),
    hint: m.doc_preset_handoff_hint(),
    options: { comments: "open", stories: true, flow: true, tasks: true, tokens: true },
  },
  {
    id: "presentation",
    label: m.doc_preset_presentation(),
    hint: m.doc_preset_presentation_hint(),
    options: { comments: "none", stories: false, flow: false, tasks: false, tokens: false },
  },
  {
    id: "everything",
    label: m.doc_preset_everything(),
    hint: m.doc_preset_everything_hint(),
    options: { comments: "all", stories: true, flow: true, tasks: true, tokens: true },
  },
];

export function presetChoice(id: string): Choice | null {
  const preset = DOCUMENT_PRESETS.find((entry) => entry.id === id);
  return preset ? { ...preset.options } : null;
}

function sameChoice(a: Choice, b: Choice): boolean {
  return a.comments === b.comments && a.stories === b.stories && a.flow === b.flow && a.tasks === b.tasks && a.tokens === b.tokens;
}
const COMMENTS: ReadonlyArray<{ id: ReportOptions["comments"]; label: string }> = [
  { id: "all", label: m.doc_all() },
  { id: "open", label: m.doc_comments_open() },
  { id: "none", label: m.doc_comments_none() },
];
const PARTS: ReadonlyArray<{ key: "stories" | "flow" | "tasks" | "tokens"; label: string }> = [
  { key: "stories", label: m.doc_user_stories() },
  { key: "flow", label: m.doc_navigation() },
  { key: "tasks", label: m.doc_tasks() },
  { key: "tokens", label: m.doc_colors() },
];

function readChoice(): Choice {
  try {
    const given = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Choice>;
    return {
      comments: COMMENTS.some(({ id }) => id === given.comments) ? given.comments! : DEFAULT.comments,
      stories: given.stories ?? DEFAULT.stories,
      flow: given.flow ?? DEFAULT.flow,
      tasks: given.tasks ?? DEFAULT.tasks,
      tokens: given.tokens ?? DEFAULT.tokens,
    };
  } catch {
    return { ...DEFAULT };
  }
}

/** Measures text the way the page draws it. */
function browserTextWidth(): TextWidth {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return estimateTextWidth;
  const family = getComputedStyle(document.body).fontFamily;
  return (text, size, weight) => {
    context.font = `${weight} ${size}px ${family}`;
    return context.measureText(text).width;
  };
}

/** Sharp in print, without making a design of many screens a huge file. */
const pictureScale = (count: number): number => (count > 60 ? 1 : count > 20 ? 1.5 : 2);
const FLOW_SCALE = 3;

interface Picture {
  svg: string;
  w: number;
  h: number;
  scale: number;
  areas?: MapArea[];
}

function picturesOf(report: Report, textWidth: TextWidth): Map<string, Picture> {
  const states = report.screens.flatMap((screen) => screen.states);
  const scale = pictureScale(states.length);
  const found = new Map<string, Picture>(states.map(({ frameId, picture }) => [frameId, { svg: picture.svg, w: picture.width, h: picture.height, scale }]));
  const { map } = report;
  if (map && !report.isPartial) found.set(FLOW_PICTURE, { ...mapDiagram(map, textWidth), scale: FLOW_SCALE });
  for (const screen of report.screens) {
    const place = map && placeDiagram(map, screen.name, textWidth);
    if (place) found.set(placePicture(screen.states[0].frameId), { ...place, scale: FLOW_SCALE });
    const ways = screen.stateFlow && navigationDiagram(screen.stateFlow, textWidth);
    if (ways) found.set(stateFlowPicture(screen.states[0].frameId), { ...ways, scale: FLOW_SCALE });
  }
  return found;
}

/** Keeps the pixels of drawn pictures, for the next change of an option. */
function pictureMaker(): (picture: Picture) => Promise<Blob | null> {
  const made = new Map<string, Promise<Blob | null>>();
  return ({ svg, w, h, scale }) => {
    const known = made.get(svg) ?? rasterize(svg, w, h, scale).catch(() => null);
    made.set(svg, known);
    return known;
  };
}

/** Why no PDF can be made here; null when it can. */
async function obstacle(): Promise<string | null> {
  const response = await fetch("/api/document").catch(() => null);
  if (!response?.headers.get("content-type")?.includes("json")) return m.doc_no_server();
  const { engine, error } = (await response.json()) as { engine?: string | null; error?: string };
  return error ?? (engine ? null : m.doc_no_latex());
}

/** Options are often changed in a row. */
const TYPESET_DELAY = 350;
const SLOW = 15_000;

export interface DocumentHooks {
  toast: Toast;
  /** Offers to install LaTeX; tells whether it is there afterwards. */
  installLatex(): Promise<boolean>;
}

export function openDocumentDialog(editor: Editor, { toast, installLatex }: DocumentHooks): void {
  const choice = readChoice();
  const { doc } = editor;
  const selected = new Set(doc.root.filter((frame) => frame.type === "frame" && editor.selection.has(frame.id)).map((frame) => frame.id));
  let onlySelected = false;
  let pdf: { data: Blob; url: string } | null = null;
  let running: AbortController | null = null;
  let timer = 0;
  let canTypeset = false;
  const textWidth = browserTextWidth();
  const makePicture = pictureMaker();
  const canPreview = navigator.pdfViewerEnabled !== false;

  const preview = el(
    "div",
    "document-preview relative min-h-0 border-l border-l-base-300 bg-base-100 [&_iframe]:block [&_iframe]:size-full [&_iframe]:border-0 [&.busy]:[&_iframe]:opacity-25 max-sm:border-t max-sm:border-t-base-300 max-sm:border-l-0",
  );
  const frame = el("iframe");
  frame.title = m.doc_preview_title();
  const message = el(
    "p",
    "absolute inset-0 grid place-content-center justify-items-center m-0 py-0 px-[15%] text-base-content text-base text-center text-balance [.document-preview:not(.busy)_&]:hidden [&.alert]:top-0 [&.alert]:bottom-auto [&.alert]:right-auto [&.alert]:left-1/2 [&.alert]:flex [&.alert]:w-max [&.alert]:max-w-[calc(100%_-_48px)] [&.alert]:mt-6 [&.alert]:py-2.5 [&.alert]:px-3.5 [&.alert]:-translate-x-1/2 [&.alert]:text-left",
  );
  message.setAttribute("role", "status");
  preview.append(frame, message);
  const summary = el("p", "track-note m-0 text-muted text-sm leading-[1.5] [&_a]:text-primary");
  const save = el("button", "btn btn-primary btn-sm", m.doc_download());
  save.disabled = true;

  const show = (text: string, level: "error" | "busy" | null = null): void => {
    say(message, text, level);
    preview.classList.toggle("busy", text !== "");
  };
  const forget = (): void => {
    if (pdf) URL.revokeObjectURL(pdf.url);
    pdf = null;
    save.disabled = true;
  };

  const typeset = async (signal: AbortSignal): Promise<void> => {
    const report = buildReport(
      doc,
      { ...choice, ...(onlySelected ? { frames: [...selected] } : {}) },
      { file: editor.file?.path ?? null, look: editor.look, textWidth, tracked: editor.tracked },
    );
    summary.textContent = reportSummary(report);
    if (report.screens.length === 0) return show(m.doc_no_screens());
    show(m.doc_typesetting(), "busy");
    const drawn = picturesOf(report, textWidth);
    const body = new FormData();
    for (const [key, picture] of drawn) {
      const png = await makePicture(picture);
      if (signal.aborted) return;
      if (png) body.append(key, png);
    }
    const printed: PrintReport = {
      ...report,
      screens: report.screens.map((screen) => ({ ...screen, states: screen.states.map(({ picture: _, ...state }) => state) })),
    };
    for (const { role, data } of ownFont()) body.append(`font-${role}`, new Blob([data]));
    const source = editor.file && { project: editor.file.project, path: editor.file.path };
    body.append(
      "report",
      JSON.stringify({
        report: { ...printed, map: undefined },
        source,
        text: serializeDesign(doc),
        pictures: Object.fromEntries([...drawn].map(([key, { w, h, areas }]) => [key, { w, h, areas }])),
      }),
    );
    const slow = window.setTimeout(() => !signal.aborted && show(m.doc_typesetting_slow(), "busy"), SLOW);
    const response = await fetch("/api/document", { method: "POST", body, signal }).finally(() => window.clearTimeout(slow));
    if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
    const data = await response.blob();
    if (signal.aborted) return;
    pdf = { data, url: URL.createObjectURL(data) };
    save.disabled = false;
    const missing = decodeURIComponent(response.headers.get("x-slate-missing") ?? "");
    if (missing) summary.textContent += `. ${m.doc_missing_characters({ characters: missing })}`;
    if (canPreview) frame.src = `${pdf.url}#toolbar=0&view=FitH`;
    show(canPreview ? "" : m.doc_ready());
  };

  const draw = (): void => {
    localStorage.setItem(KEY, JSON.stringify(choice));
    if (presetButtons.length > 0) syncControls();
    if (!canTypeset) return;
    running?.abort();
    forget();
    window.clearTimeout(timer);
    const control = (running = new AbortController());
    timer = window.setTimeout(() => {
      typeset(control.signal).catch((cause: unknown) => {
        if (!control.signal.aborted) show(m.doc_failed({ error: errorMessage(cause) }), "error");
      });
    }, TYPESET_DELAY);
  };

  const segment = <T extends string>(label: string, options: ReadonlyArray<{ id: T; label: string }>, value: () => T, change: (id: T) => void): HTMLElement => {
    const group = el("div", "flex flex-col gap-1 text-muted text-sm");
    const seg = el("div", SEGMENTS);
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", label);
    for (const option of options) {
      const button = el("button", option.id === value() ? "active" : "", option.label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(option.id === value()));
      button.addEventListener("click", () => {
        change(option.id);
        for (const [index, other] of [...seg.children].entries()) {
          other.classList.toggle("active", options[index].id === value());
          other.setAttribute("aria-pressed", String(options[index].id === value()));
        }
        draw();
      });
      seg.append(button);
    }
    group.append(el("span", "", label), seg);
    return group;
  };

  const options = el("div", "flex flex-col gap-2.5 py-3.5 px-5 overflow-auto [&_.settings-row]:min-h-7 [&_.settings-row]:p-0 [&_.settings-row]:text-base");
  const switchInputs = new Map<"stories" | "flow" | "tasks" | "tokens", HTMLInputElement>();
  const presetButtons: HTMLButtonElement[] = [];
  const presetsBox = el("div", "flex flex-col gap-1 text-muted text-sm [&_.seg]:grid [&_.seg]:grid-cols-[1fr_1fr]");
  presetsBox.append(el("span", "", m.doc_preset()));
  const presetSeg = el("div", SEGMENTS);
  presetSeg.setAttribute("role", "group");
  presetSeg.setAttribute("aria-label", m.doc_preset_label());
  for (const preset of DOCUMENT_PRESETS) {
    const button = el("button", "", preset.label);
    button.type = "button";
    button.title = preset.hint;
    button.dataset.preset = preset.id;
    button.addEventListener("click", () => {
      Object.assign(choice, preset.options);
      syncControls();
      draw();
    });
    presetButtons.push(button);
    presetSeg.append(button);
  }
  presetsBox.append(presetSeg);
  options.append(presetsBox);
  if (selected.size > 0)
    options.append(
      segment(
        m.doc_screens(),
        [
          { id: "all", label: m.doc_all() },
          { id: "selected", label: m.doc_selected({ count: selected.size }) },
        ],
        () => (onlySelected ? "selected" : "all"),
        (id) => (onlySelected = id === "selected"),
      ),
    );
  const commentsControl = segment(
    m.doc_comments(),
    COMMENTS,
    () => choice.comments,
    (id) => (choice.comments = id),
  );
  options.append(commentsControl);
  for (const { key, label } of PARTS) {
    const row = el("label", SETTINGS_ROW);
    const input = el("input", "toggle toggle-sm");
    Object.assign(input, { type: "checkbox", checked: choice[key] });
    input.setAttribute("role", "switch");
    input.addEventListener("change", () => {
      choice[key] = input.checked;
      draw();
    });
    switchInputs.set(key, input);
    row.append(el("span", SETTINGS_LABEL, label), input);
    options.append(row);
  }
  const syncControls = (): void => {
    for (const [key, input] of switchInputs) input.checked = choice[key];
    const buttons = [...commentsControl.querySelectorAll<HTMLButtonElement>(".seg button")];
    for (const [index, button] of buttons.entries()) {
      const active = COMMENTS[index].id === choice.comments;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    for (const button of presetButtons) {
      const preset = DOCUMENT_PRESETS.find((entry) => entry.id === button.dataset.preset);
      const active = preset ? sameChoice(preset.options, choice) : false;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  };
  syncControls();
  const dialog = createDialog({
    title: m.doc_export_title(),
    size: "full",
    className:
      "[--dialog-width:1080px] h-[min(760px,calc(100dvh_-_24px))] [&_.dialog-body]:grid [&_.dialog-body]:grid-cols-[290px_1fr] [&_.dialog-body]:p-0 [&_.dialog-body]:border-t [&_.dialog-body]:border-t-base-300 [&_.dialog-body]:overflow-hidden [&_.track-note]:flex-1 [&_.track-note]:m-0 max-sm:[&_.dialog-body]:grid-cols-[1fr] max-sm:[&_.dialog-body]:grid-rows-[auto_1fr]",
    onSubmit: () => {
      if (!pdf) return;
      const name = `${(doc.name || "design").replace(/[\\/:*?"<>|]+/g, "-").trim() || "design"}.pdf`;
      downloadFile(name, pdf.data);
      toast(m.doc_exported({ name }), "success");
      dialog.close();
    },
    onClose: () => {
      running?.abort();
      window.clearTimeout(timer);
      forget();
    },
  });
  dialog.body.append(options, preview);
  dialog.foot.append(summary, save);
  dialog.open(presetButtons.find((button) => button.classList.contains("active")) ?? presetButtons[0]);
  const offerLatex = async (): Promise<void> => {
    const isThere = await installLatex();
    if (!dialog.element.isConnected) return;
    if (isThere) return start();
    show(m.doc_no_latex(), "error");
    message.append(button("btn btn-outline btn-xs", m.doc_install_latex(), () => void offerLatex()));
  };
  const start = async (): Promise<void> => {
    show(m.doc_looking(), "busy");
    const reason = await obstacle();
    if (!dialog.element.isConnected) return;
    canTypeset = reason === null;
    if (canTypeset) draw();
    else if (reason === m.doc_no_latex()) await offerLatex();
    else show(reason!, "error");
  };
  void start();
}
