// The dialog that exports the design as a PDF document: what goes in, beside the
// pages as LaTeX on the editor's server typeset them.

import { errorMessage } from "../../shared/text.ts";
import { button, el } from "../../ui/dom.ts";
import { say, type Toast } from "../../ui/alert.ts";
import { removeAfterExit } from "../../ui/leave.ts";
import type { Editor } from "../../core/state.ts";
import { estimateTextWidth, type TextWidth } from "../../exchange/export-image.ts";
import { ownFont } from "../../core/fonts.ts";
import { downloadFile, rasterize } from "../../platform/rasterize.ts";
import { buildReport, reportSummary, type Report, type ReportOptions } from "../../exchange/report.ts";
import { mapDiagram, navigationDiagram, placeDiagram } from "../../exchange/report-diagram.ts";
import { FLOW_PICTURE, placePicture, stateFlowPicture, type PrintReport } from "../../exchange/report-tex.ts";
import type { MapArea } from "../../exchange/screen-map.ts";
import { serializeDesign } from "../../core/format/serialize.ts";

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
    label: "Review",
    hint: "Screens, open tasks and all comments for a design review.",
    options: { comments: "all", stories: false, flow: false, tasks: true, tokens: false },
  },
  {
    id: "handoff",
    label: "Handoff",
    hint: "Stories, flow and color tokens for developers.",
    options: { comments: "open", stories: true, flow: true, tasks: true, tokens: true },
  },
  {
    id: "presentation",
    label: "Presentation",
    hint: "Only the screens, without notes or metadata.",
    options: { comments: "none", stories: false, flow: false, tasks: false, tokens: false },
  },
  {
    id: "everything",
    label: "Everything",
    hint: "Every section and all comments.",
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
  { id: "all", label: "All" },
  { id: "open", label: "Open ones" },
  { id: "none", label: "None" },
];
const PARTS: ReadonlyArray<{ key: "stories" | "flow" | "tasks" | "tokens"; label: string }> = [
  { key: "stories", label: "User stories" },
  { key: "flow", label: "Navigation and state changes" },
  { key: "tasks", label: "Tasks" },
  { key: "tokens", label: "Colors" },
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

const NO_LATEX = "Slate typesets the PDF with the LaTeX of this machine, and found none.";
const NO_SERVER = "PDFs are typeset by the editor's own server. Run Slate on your machine to export one.";

/** Why no PDF can be made here; null when it can. */
async function obstacle(): Promise<string | null> {
  const response = await fetch("/api/document").catch(() => null);
  if (!response?.headers.get("content-type")?.includes("json")) return NO_SERVER;
  const { engine, error } = (await response.json()) as { engine?: string | null; error?: string };
  return error ?? (engine ? null : NO_LATEX);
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

  const dialog = el("dialog", "document-export");
  dialog.setAttribute("aria-label", "Export the design as a PDF document");
  const form = el("form");
  const preview = el("div", "document-preview");
  const frame = el("iframe");
  frame.title = "Preview of the document";
  const message = el("p", "document-message");
  message.setAttribute("role", "status");
  preview.append(frame, message);
  const summary = el("p", "track-note");
  const save = el("button", "btn btn-primary btn-sm", "Download PDF");
  save.disabled = true;
  const cancel = el("button", "btn btn-outline btn-sm", "Close");
  cancel.type = "button";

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
    if (report.screens.length === 0) return show("There are no screens to export yet.");
    show("Typesetting…", "busy");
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
    const slow = window.setTimeout(
      () => !signal.aborted && show("Typesetting… The first time takes a few minutes, while LaTeX fetches the packages it needs.", "busy"),
      SLOW,
    );
    const response = await fetch("/api/document", { method: "POST", body, signal }).finally(() => window.clearTimeout(slow));
    if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
    const data = await response.blob();
    if (signal.aborted) return;
    pdf = { data, url: URL.createObjectURL(data) };
    save.disabled = false;
    const missing = decodeURIComponent(response.headers.get("x-slate-missing") ?? "");
    if (missing) summary.textContent += `. No installed font has these characters, so they are left out: ${missing}`;
    if (canPreview) frame.src = `${pdf.url}#toolbar=0&view=FitH`;
    show(canPreview ? "" : "The PDF is ready. This browser cannot show it here.");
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
        if (!control.signal.aborted) show(`Could not typeset the document: ${errorMessage(cause)}`, "error");
      });
    }, TYPESET_DELAY);
  };

  const segment = <T extends string>(label: string, options: ReadonlyArray<{ id: T; label: string }>, value: () => T, change: (id: T) => void): HTMLElement => {
    const group = el("div", "document-option");
    const seg = el("div", "seg");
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

  const options = el("div", "document-options");
  options.append(el("h2", "", "Export document"));
  const switchInputs = new Map<"stories" | "flow" | "tasks" | "tokens", HTMLInputElement>();
  const presetButtons: HTMLButtonElement[] = [];
  const presetsBox = el("div", "document-option document-presets");
  presetsBox.append(el("span", "", "Preset"));
  const presetSeg = el("div", "seg");
  presetSeg.setAttribute("role", "group");
  presetSeg.setAttribute("aria-label", "Export preset");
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
        "Screens",
        [
          { id: "all", label: "All" },
          { id: "selected", label: `Selected (${selected.size})` },
        ],
        () => (onlySelected ? "selected" : "all"),
        (id) => (onlySelected = id === "selected"),
      ),
    );
  const commentsControl = segment(
    "Comments",
    COMMENTS,
    () => choice.comments,
    (id) => (choice.comments = id),
  );
  options.append(commentsControl);
  for (const { key, label } of PARTS) {
    const row = el("label", "settings-row");
    const input = el("input", "toggle toggle-sm");
    Object.assign(input, { type: "checkbox", checked: choice[key] });
    input.setAttribute("role", "switch");
    input.addEventListener("change", () => {
      choice[key] = input.checked;
      draw();
    });
    switchInputs.set(key, input);
    row.append(el("span", "settings-label", label), input);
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
  const foot = el("footer");
  foot.append(cancel, save);
  options.append(summary, foot);
  form.append(options, preview);
  dialog.append(form);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!pdf) return;
    const name = `${(doc.name || "design").replace(/[\\/:*?"<>|]+/g, "-").trim() || "design"}.pdf`;
    downloadFile(name, pdf.data);
    toast(`Exported ${name}`, "success");
    dialog.close();
  });
  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => {
    running?.abort();
    window.clearTimeout(timer);
    forget();
    removeAfterExit(dialog);
  });
  document.body.append(dialog);
  dialog.showModal();
  const offerLatex = async (): Promise<void> => {
    const isThere = await installLatex();
    if (!dialog.isConnected) return;
    if (isThere) return start();
    show(NO_LATEX, "error");
    message.append(button("btn btn-outline btn-xs", "Install LaTeX…", () => void offerLatex()));
  };
  const start = async (): Promise<void> => {
    show("Looking for LaTeX…", "busy");
    const reason = await obstacle();
    if (!dialog.isConnected) return;
    canTypeset = reason === null;
    if (canTypeset) draw();
    else if (reason === NO_LATEX) await offerLatex();
    else show(reason!, "error");
  };
  void start();
}
