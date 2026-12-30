// Preview mode: runs the design as an app. A screen fills one device-sized
// stage or several next to each other, links navigate, and the viewport and
// the screen's state can be switched from the preview bar or the settings.

import { m } from "../paraglide/messages.js";
import { MENU, SEGMENTS } from "../ui/classes.ts";
import { el } from "../ui/dom.ts";
import { levelIcon, type Toast } from "../ui/alert.ts";
import { languageName, sourceLanguage, targetLanguages, translated } from "../core/texts/translations.ts";
import { textOfNode, type DesignDoc, type DesignNode, type Story } from "../core/design/model.ts";
import { computeLayout, type LayoutEntry } from "../core/geometry/layout.ts";
import { renderCanvas, type CanvasRefs } from "./canvas.ts";
import type { Look } from "../core/components/looks.ts";
import { devices, sizeText } from "../core/design/devices.ts";
import { readFlow } from "../core/flow/flow.ts";
import { glyphButton } from "../ui/glyphs.ts";
import { viewportName } from "../ui/device-names.ts";
import { createMenu } from "../ui/menu.ts";
import { findStory, stepAt, stepFrame, stepName, type StoryGap, storyGaps, wayThrough } from "../core/flow/stories.ts";
import { wrapText, wrapTextSpaced, type CountLines } from "../core/design/text-metrics.ts";
import { CUSTOM_WIDTH, customViewport, fitScreen, viewports, type Size, type ViewportId, type ViewportPreset } from "../core/geometry/viewport.ts";
import { brokenLayers } from "../core/geometry/width-fits.ts";
import { findScreenFrame, screenIdOf, screenStateOf } from "../core/flow/screens.ts";
import { linksOf, type Outcome } from "../core/flow/links.ts";

/** What the preview shows: a frame, how it got there, and the viewport. */
export class PreviewSession {
  viewportId: ViewportId = "design";
  customWidth = 600;
  /** Null while the design is shown in its own language. */
  language: string | null = null;
  /** Dark stage and preview chrome; the design keeps its own colors. */
  dark = false;
  private frameId: string | null = null;
  private history: string[] = [];

  /** The viewports on show, one unless all devices are compared. */
  get viewports(): readonly ViewportPreset[] {
    const known = viewports(devices());
    if (this.viewportId === "all") return known.slice(1);
    if (this.viewportId === "custom") return [customViewport(this.customWidth)];
    return [known.find((preset) => preset.id === this.viewportId) ?? known[0]];
  }

  /** The picked size; that of the first device when the preview shows none or several. */
  get deviceSize(): Size {
    const { viewports: shown } = this;
    return (shown.length === 1 && shown[0].size) || devices()[0];
  }

  /** The shown frame; the start screen when nothing (valid) is picked. */
  frame(doc: DesignDoc): DesignNode | null {
    const frames = doc.root.filter((node) => node.type === "frame");
    return frames.find((node) => node.id === this.frameId) ?? this.startFrame(doc) ?? frames[0] ?? null;
  }

  /** Opens a frame as a new entry point, forgetting the way back. */
  enter(frameId: string): void {
    this.frameId = frameId;
    this.history = [];
  }

  /** Navigates to a screen; false when it does not exist. */
  go(doc: DesignDoc, screen: string, state?: string): boolean {
    const target = findScreenFrame(doc, screen, state);
    const current = this.frame(doc);
    if (!target) return false;
    if (current && current.id !== target.id) this.history.push(current.id);
    this.frameId = target.id;
    return true;
  }

  canGoBack(): boolean {
    return this.history.length > 0;
  }

  back(): void {
    this.frameId = this.history.pop() ?? this.frameId;
  }

  restart(): void {
    this.frameId = null;
    this.history = [];
  }

  private startFrame(doc: DesignDoc): DesignNode | null {
    return doc.root.find((node) => node.type === "frame" && node.screen?.start) ?? null;
  }
}

/**
 * The layer whose link a click at a point triggers. A label drawn over a button is often
 * its sibling, so unlinked text and icons let the click through; other filled
 * layers cover what is below them.
 */
export function linkAt(doc: DesignDoc, layout: Map<string, LayoutEntry>, x: number, y: number): DesignNode | null {
  let found: DesignNode | null = null;
  const visit = (nodes: DesignNode[], inherited: DesignNode | null): void => {
    for (const node of nodes) {
      const entry = layout.get(node.id);
      if (!node.visible || !entry) continue;
      if (x < entry.x || x > entry.x + entry.w || y < entry.y || y > entry.y + entry.h) continue;
      const link = linksOf(node).length > 0 ? node : inherited;
      const covers = node.type !== "text" && node.type !== "icon" && node.fill !== "none";
      if (link || covers) found = link;
      visit(node.children, link);
    }
  };
  visit(doc.root, null);
  return found;
}

// ------------------------------------------------------------ controls

function segment(label: string): HTMLElement {
  const group = el("div", SEGMENTS);
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  return group;
}

function segmentButton(label: string, active: boolean, onPick: () => void): HTMLButtonElement {
  const button = el("button", active ? "active" : "", label);
  button.type = "button";
  button.setAttribute("aria-pressed", String(active));
  button.addEventListener("click", onPick);
  return button;
}

const option = (label: string, value: string): HTMLOptionElement => {
  const entry = document.createElement("option");
  entry.textContent = label;
  entry.value = value;
  return entry;
};

/** With more sizes than this, a list takes less room than buttons. */
const MOST_BUTTONS = 6;

interface ControlHooks {
  pickViewport(id: ViewportId): void;
  pickWidth(width: number): void;
  pickScreen(screen: string, state?: string): void;
  /** Null for the language of the design. */
  pickLanguage(language: string | null): void;
  pickDark(dark: boolean): void;
}

/** Viewport, screen and state pickers - shown in the preview bar and the settings panel. */
function createControls(container: HTMLElement, hooks: ControlHooks): (doc: DesignDoc, session: PreviewSession) => void {
  const segments = segment(m.preview_viewport());
  const sizes = el(
    "select",
    "max-w-50 h-6.5 ps-2 border border-base-300 rounded-lg bg-base-100 text-sm [#theme-preview_&]:flex-[1_1_100%] [#theme-preview_&]:max-w-none",
  );
  sizes.setAttribute("aria-label", m.preview_viewport());
  sizes.addEventListener("change", () => hooks.pickViewport(sizes.value));
  const width = el("input", "preview-width w-30 self-center [#theme-preview_&]:flex-[1_1_100%]");
  width.type = "range";
  width.min = String(CUSTOM_WIDTH.min);
  width.max = String(CUSTOM_WIDTH.max);
  width.setAttribute("aria-label", m.preview_width());
  width.title = m.preview_width_title();
  width.addEventListener("input", () => hooks.pickWidth(Number(width.value)));
  const screens = el(
    "select",
    "max-w-50 h-6.5 ps-2 border border-base-300 rounded-lg bg-base-100 text-sm [#theme-preview_&]:flex-[1_1_100%] [#theme-preview_&]:max-w-none",
  );
  screens.setAttribute("aria-label", m.preview_screen());
  screens.addEventListener("change", () => hooks.pickScreen(screens.value));
  const states = segment(m.preview_state());
  const languages = el(
    "select",
    "preview-language h-6.5 ps-2 border border-base-300 rounded-lg bg-base-100 text-sm [#theme-preview_&]:flex-[1_1_100%] [#theme-preview_&]:max-w-none max-w-32.5",
  );
  languages.setAttribute("aria-label", m.preview_language());
  languages.addEventListener("change", () => hooks.pickLanguage(languages.value || null));
  const previewTheme = segment(m.preview_theme());
  previewTheme.classList.add("preview-theme-switch");
  container.replaceChildren(segments, sizes, width, screens, states, languages, previewTheme);

  const refill = (group: HTMLElement, buttons: HTMLButtonElement[]): void => {
    const hadFocus = group.contains(document.activeElement);
    group.replaceChildren(...buttons);
    if (hadFocus) group.querySelector<HTMLButtonElement>(".active")?.focus();
  };

  return (doc, session) => {
    const known: ViewportPreset[] = [...viewports(devices()), { id: "all", label: m.preview_all(), size: null }];
    const isLong = known.length > MOST_BUTTONS;
    sizes.classList.toggle("hidden", !isLong);
    segments.classList.toggle("hidden", isLong);
    if (isLong) {
      const options = known.map((preset) => option(preset.size ? `${viewportName(preset)}, ${sizeText(preset.size)}` : viewportName(preset), preset.id));
      if (session.viewportId === "custom") options.push(option(m.preview_custom(), "custom"));
      sizes.replaceChildren(...options);
      sizes.value = session.viewportId;
    } else {
      refill(
        segments,
        known.map((preset) => {
          const button = segmentButton(viewportName(preset), preset.id === session.viewportId, () => hooks.pickViewport(preset.id));
          if (preset.id === "all") button.title = m.preview_all_devices();
          else button.title = preset.size ? sizeText(preset.size) : m.preview_as_designed();
          return button;
        }),
      );
    }

    const targets = targetLanguages(doc);
    if (session.language !== null && !targets.includes(session.language)) session.language = null;
    languages.classList.toggle("hidden", targets.length === 0);
    languages.replaceChildren(option(languageName(sourceLanguage(doc)), ""), ...targets.map((language) => option(languageName(language), language)));
    languages.value = session.language ?? "";

    refill(previewTheme, [
      segmentButton(m.preview_light(), !session.dark, () => hooks.pickDark(false)),
      segmentButton(m.preview_dark(), session.dark, () => hooks.pickDark(true)),
    ]);

    const frame = session.frame(doc);
    if (session.viewportId !== "all") width.value = String(session.viewports[0].size?.w ?? frame?.w ?? session.customWidth);
    const flow = readFlow(doc).screens;
    const current = frame && flow.find((screen) => screen.id === screenIdOf(frame));
    screens.replaceChildren(
      ...flow.map((screen) => {
        const option = el("option", "", screen.id);
        option.value = screen.id;
        return option;
      }),
    );
    screens.disabled = !current;
    if (!frame || !current) {
      refill(states, []);
      return;
    }
    screens.value = current.id;
    const shown = screenStateOf(frame);
    refill(
      states,
      current.states.map((state) => segmentButton(state.name, state.name === shown, () => hooks.pickScreen(current.id, state.name))),
    );
  };
}

// ------------------------------------------------------------ view

export interface PreviewElements {
  root: HTMLElement;
  stage: HTMLElement;
  controls: HTMLElement;
  /** The same controls inside the settings panel; using them opens the preview. */
  themeControls: HTMLElement;
  info: HTMLElement;
  back: HTMLButtonElement;
  restart: HTMLButtonElement;
  close: HTMLButtonElement;
  /** Where the user story that is walked through or recorded is told. */
  story: HTMLElement;
}

export interface PreviewHooks {
  doc(): DesignDoc;
  /** Another number after every change of the design. */
  revision(): number;
  look(): Look;
  toast: Toast;
  update(change: (doc: DesignDoc) => void): void;
  /** Called after the preview opened or closed. */
  toggled(open: boolean): void;
}

export interface Preview {
  /** Opens at a root frame, or where the preview was last. */
  open(frameId?: string): void;
  close(): void;
  /** Opens in a language of the design. */
  openIn(language: string | null): void;
  isOpen(): boolean;
  /** Opens at a viewport. */
  pickViewport(id: ViewportId): void;
  /** Picks a viewport without opening. */
  setViewport(id: ViewportId): void;
  /** What screens from code are drawn for. */
  device(): ViewportId;
  deviceSize(): { width: number; height: number };
  /** Walks through a user story step by step. */
  playStory(id: string): void;
  /** Adds every screen that is visited from now on to a user story. */
  recordStory(id: string): void;
  /** Brings the controls and, while open, the stage up to date. */
  render(): void;
}

/** One screen drawn at one viewport, with its own links and scroll position. */
interface DeviceView {
  element: HTMLElement;
  /** Draws the screen and returns the layers that do not fit. */
  draw(doc: DesignDoc, frame: DesignNode, viewport: ViewportPreset, scale: number, titled: boolean): string[];
}

function sizeIn(frame: DesignNode, viewport: ViewportPreset): Size {
  return viewport.size ?? { w: frame.w, h: frame.h };
}

/** Counts lines with the browser's own text metrics, so text wraps as it is drawn. */
export function browserLineCounter(): CountLines {
  const context = document.createElement("canvas").getContext("2d");
  const fallback = (node: DesignNode, width: number): number =>
    wrapTextSpaced(textOfNode(node), width, node.fontSize, node.fontWeight, node.letterSpacing ?? 0).length;
  if (!context) return fallback;
  const defaultFamily = getComputedStyle(document.body).fontFamily;
  const known = new Map<string, number>();
  return (node, width) => {
    const content = textOfNode(node);
    const family = node.fontFamily || defaultFamily;
    const spacing = node.letterSpacing ?? 0;
    const key = `${width}|${node.fontSize}|${node.fontWeight}|${family}|${spacing}|${content}`;
    let count = known.get(key);
    if (count === undefined) {
      context.font = `${node.fontWeight} ${node.fontSize}px ${family}`;
      count = wrapText(
        content,
        width,
        node.fontSize,
        node.fontWeight,
        (text) => context.measureText(text).width + Math.max(0, [...text].length - 1) * spacing,
      ).length;
      if (known.size > 5000) known.clear();
      known.set(key, count);
    }
    return count;
  };
}

function createDeviceView(follow: (node: DesignNode, at: { x: number; y: number }) => void, lines: CountLines, look: () => Look): DeviceView {
  const element = el("figure", "flex-none self-center-safe m-0");
  const caption = el("figcaption", "h-6 text-sm text-muted whitespace-nowrap");
  const device = el(
    "div",
    "preview-device overflow-x-hidden overflow-y-auto [scrollbar-width:none] bg-base-100 shadow-[0_0_0_1px_var(--border),var(--shadow-island)] [#preview.preview-dark_&]:bg-[color:#111216]",
  );
  const page = el("div", "relative overflow-hidden");
  const world = el("div", "preview-world absolute inset-0 origin-top-left [&_.node[data-jf]]:after:hidden!");
  page.appendChild(world);
  device.appendChild(page);
  element.append(caption, device);
  const refs: CanvasRefs = { viewport: page, world, overlay: el("div") };
  let shown: { doc: DesignDoc; layout: Map<string, LayoutEntry>; scale: number; frameId: string } | null = null;

  const linkUnder = (event: MouseEvent): DesignNode | null => {
    if (!shown) return null;
    const box = page.getBoundingClientRect();
    return linkAt(shown.doc, shown.layout, (event.clientX - box.left) / shown.scale, (event.clientY - box.top) / shown.scale);
  };
  page.addEventListener("click", (event) => {
    const link = linkUnder(event);
    if (link) follow(link, { x: event.clientX, y: event.clientY });
  });
  page.addEventListener("pointermove", (event) => {
    page.style.cursor = linkUnder(event) ? "pointer" : "";
  });
  page.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const id = (event.target as HTMLElement).dataset.id;
    const node = id ? shown?.layout.get(id)?.node : undefined;
    if (!node || linksOf(node).length === 0) return;
    const box = (event.target as HTMLElement).getBoundingClientRect();
    follow(node, { x: box.left, y: box.bottom });
  });

  const draw: DeviceView["draw"] = (doc, frame, viewport, scale, titled) => {
    const size = sizeIn(frame, viewport);
    const screen = fitScreen(frame, viewport, lines);
    const broken = brokenLayers(frame, screen);
    caption.textContent = `${m.preview_caption({ label: viewportName(viewport), w: size.w, h: size.h })}${broken.length > 0 ? ` · ${m.preview_cut_off({ count: broken.length })}` : ""}`;
    caption.classList.toggle("hidden", !titled);

    device.style.width = `${size.w * scale}px`;
    device.style.height = `${size.h * scale}px`;
    device.style.borderRadius = `${screen.radius * scale}px`;
    page.style.width = `${screen.w * scale}px`;
    page.style.height = `${screen.h * scale}px`;

    const pageDoc: DesignDoc = { ...doc, root: [screen] };
    const layout = computeLayout(pageDoc);
    renderCanvas(
      refs,
      pageDoc,
      layout,
      { zoom: scale, panX: 0, panY: 0 },
      {
        selection: [],
        hoverId: null,
        marquee: null,
        editingId: null,
        comments: [],
        showComments: false,
        look: look(),
      },
    );
    for (const layer of world.querySelectorAll<HTMLElement>("[data-link]")) {
      layer.tabIndex = 0;
      layer.setAttribute("role", "link");
    }
    if (shown?.frameId !== frame.id) device.scrollTop = 0;
    shown = { doc: pageDoc, layout, scale, frameId: frame.id };
    return broken;
  };
  return { element, draw };
}

const DEVICE_GAP = 28;
const CAPTION_HEIGHT = 24;

export function createPreview(elements: PreviewElements, hooks: PreviewHooks): Preview {
  const { root, stage, info } = elements;
  const session = new PreviewSession();
  const lines = browserLineCounter();
  const views: DeviceView[] = [];
  const empty = el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.preview_empty());

  let inLanguage: { from: DesignDoc; revision: number; language: string; doc: DesignDoc } | null = null;
  /** The design in the language that was picked. */
  const design = (): DesignDoc => {
    const from = hooks.doc();
    const { language } = session;
    if (language === null) return from;
    const revision = hooks.revision();
    if (inLanguage?.from !== from || inLanguage.revision !== revision || inLanguage.language !== language)
      inLanguage = { from, revision, language, doc: translated(from, language) };
    return inLanguage.doc;
  };

  const isOpen = (): boolean => !root.classList.contains("hidden");

  const renderStage = (): void => {
    const doc = design();
    const frame = session.frame(doc);
    elements.back.disabled = !session.canGoBack();
    if (!frame) {
      stage.replaceChildren(empty);
      info.textContent = "";
      return;
    }

    const { viewports } = session;
    const titled = viewports.length > 1;
    while (views.length < viewports.length) views.push(createDeviceView(follow, lines, hooks.look));
    const wanted = views.slice(0, viewports.length).map((view) => view.element);
    if (stage.children.length !== wanted.length || wanted.some((element, index) => stage.children[index] !== element)) stage.replaceChildren(...wanted);

    const style = getComputedStyle(stage);
    const availableW = stage.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight) - DEVICE_GAP * (viewports.length - 1);
    const availableH = stage.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom) - (titled ? CAPTION_HEIGHT : 0);
    const sizes = viewports.map((viewport) => sizeIn(frame, viewport));
    const totalW = sizes.reduce((total, size) => total + size.w, 0);
    const scale = Math.max(0.05, Math.min(1, availableW / totalW, availableH / Math.max(...sizes.map((size) => size.h))));

    const broken = new Set(viewports.flatMap((viewport, index) => views[index].draw(doc, frame, viewport, scale, titled)));
    info.textContent = `${titled ? "" : `${sizes[0].w} × ${sizes[0].h} · `}${Math.round(scale * 100)}%${broken.size > 0 ? ` · ${m.preview_cut_off({ count: broken.size })}` : ""}`;
    info.classList.toggle("warning", broken.size > 0);
    if (broken.size > 0) info.prepend(levelIcon("warning"));
    info.title = broken.size > 0 ? m.preview_size_title({ names: [...broken].join(", ") }) : "";
  };

  let story: { id: string; step: number; mode: "play" | "record" } | null = null;

  const shownFrame = (): DesignNode | null => session.frame(design());

  const toStep = (step: number): void => {
    const told = story && findStory(design(), story.id);
    if (!story || !told) return;
    story.step = Math.min(Math.max(0, step), told.steps.length - 1);
    const frame = told.steps.length > 0 ? stepFrame(design(), told.steps[story.step]) : null;
    if (frame) session.go(design(), screenIdOf(frame), screenStateOf(frame));
    open();
  };

  const gapText = (told: Story, { kind, step }: StoryGap): string => {
    const name = stepName(told.steps[step]);
    return kind === "missing" ? m.preview_story_no_screen({ name }) : m.preview_story_no_way({ from: name, to: stepName(told.steps[step + 1]) });
  };

  const renderStory = (): void => {
    const box = elements.story;
    const doc = design();
    const told = story && findStory(doc, story.id);
    box.classList.toggle("hidden", !told);
    if (!story || !told) {
      story = null;
      return;
    }
    const text = el("div", "flex flex-wrap items-baseline gap-y-1 gap-x-3 min-w-0");
    const actions = el("div", "flex flex-none gap-1.5");
    const leave = (label: string): HTMLButtonElement => {
      const button = el("button", "btn btn-outline btn-xs", label);
      button.type = "button";
      button.addEventListener("click", () => {
        story = null;
        render();
      });
      return button;
    };
    if (story.mode === "record") {
      text.append(
        el("strong", "text-error", m.preview_recording()),
        el("span", "", `${told.name} · ${told.steps.length === 1 ? m.story_step() : m.story_steps({ count: told.steps.length })}`),
        el("span", "text-muted", m.preview_record_hint()),
      );
      actions.append(leave(m.ui_done()));
      box.replaceChildren(text, actions);
      return;
    }
    const at = Math.min(story.step, told.steps.length - 1);
    const step = told.steps[at];
    if (!step) {
      text.append(el("strong", "", told.name), el("span", "text-muted", m.preview_story_empty()));
      actions.append(leave(m.close()));
      box.replaceChildren(text, actions);
      return;
    }
    text.append(el("strong", "", told.name), el("span", "text-muted", m.preview_story_place({ step: at + 1, count: told.steps.length })));
    if (stepFrame(doc, step) !== shownFrame()) text.append(el("span", "text-muted", m.preview_story_elsewhere({ name: stepName(step) })));
    else {
      if (step.expect) text.append(el("span", "story-expect before:content-['✓_'] before:text-primary", step.expect));
      if (step.action) text.append(el("span", "story-action before:content-['→_'] before:text-primary", step.action));
    }
    const gap = storyGaps(doc, told).find((entry) => entry.step === at);
    if (gap) text.append(el("span", "", gapText(told, gap)));
    const previous = glyphButton("btn btn-outline btn-sm", "back", m.preview_step_before(), m.preview_step_before(), () => toStep(at - 1));
    previous.disabled = at === 0;
    const next = glyphButton("btn btn-outline btn-sm", "next", m.preview_step_next(), m.preview_step_next(), () => toStep(at + 1));
    next.disabled = at === told.steps.length - 1;
    actions.append(previous, next, leave(m.preview_story_end()));
    box.replaceChildren(text, actions);
  };

  /** Keeps up with what was clicked: the story goes on, or gets another step. */
  const advance = (from: DesignNode | null, by: DesignNode, when: string | undefined): void => {
    const told = story && findStory(design(), story.id);
    const frame = shownFrame();
    if (!story || !told || !frame) return;
    if (story.mode === "play") {
      const next = told.steps[story.step + 1];
      if (next && stepFrame(design(), next) === frame) story.step += 1;
      return;
    }
    const { id } = story;
    hooks.update((doc) => {
      const steps = findStory(doc, id)?.steps;
      if (!steps) return;
      const last = steps.at(-1);
      if (last && from && stepFrame(doc, last)?.id === from.id) last.action ??= wayThrough(by.id === from.id ? null : by, when);
      steps.push(stepAt(frame));
    });
  };

  const render = (): void => {
    root.classList.toggle("preview-dark", session.dark && isOpen());
    syncBar(design(), session);
    syncTheme(design(), session);
    if (!isOpen()) return;
    renderStory();
    renderStage();
  };

  const go = (by: DesignNode, { screen, state, when }: Outcome): void => {
    const from = shownFrame();
    if (!session.go(design(), screen, state)) {
      hooks.toast(m.preview_no_frame({ name: screen }), "warning");
      return;
    }
    advance(from, by, when);
    render();
  };

  const choices = el("div", MENU);
  root.append(choices);
  const menu = createMenu(choices);
  root.addEventListener("pointerdown", (event) => {
    if (!choices.contains(event.target as Node)) menu.close();
  });

  const follow = (node: DesignNode, { x, y }: { x: number; y: number }): void => {
    const outcomes = linksOf(node);
    if (outcomes.length === 1) return go(node, outcomes[0]);
    menu.open(
      outcomes.map((outcome) => ({
        label: outcome.when ? m.preview_when({ condition: outcome.when }) : m.preview_otherwise(),
        hint: stepName(outcome),
        run: () => go(node, outcome),
      })),
      x,
      y,
    );
  };

  const open = (frameId?: string): void => {
    if (frameId) session.enter(frameId);
    const wasOpen = isOpen();
    root.classList.remove("hidden");
    if (!wasOpen) hooks.toggled(true);
    render();
  };

  const close = (): void => {
    if (!isOpen()) return;
    menu.close();
    story = null;
    root.classList.add("hidden");
    root.classList.remove("preview-dark");
    hooks.toggled(false);
  };

  const pickViewport = (id: ViewportId): void => {
    session.viewportId = id;
    open();
  };
  const controlHooks: ControlHooks = {
    pickViewport,
    pickWidth: (width) => {
      session.customWidth = width;
      pickViewport("custom");
    },
    pickScreen: (screen, state) => {
      session.go(design(), screen, state);
      open();
    },
    pickLanguage: (language) => {
      session.language = language;
      open();
    },
    pickDark: (dark) => {
      session.dark = dark;
      open();
    },
  };
  const syncBar = createControls(elements.controls, controlHooks);
  const syncTheme = createControls(elements.themeControls, controlHooks);

  elements.back.addEventListener("click", () => {
    session.back();
    render();
  });
  elements.restart.addEventListener("click", () => {
    session.restart();
    render();
  });
  elements.close.addEventListener("click", close);
  new ResizeObserver(() => {
    if (isOpen()) renderStage();
  }).observe(stage);

  const beginStory = (id: string, mode: "play" | "record"): void => {
    const told = findStory(design(), id);
    if (!told) return;
    story = { id, step: 0, mode };
    session.restart();
    if (mode === "play") return told.steps.length > 0 ? toStep(0) : open();
    const last = told.steps.at(-1);
    const frame = last ? stepFrame(design(), last) : shownFrame();
    if (frame) session.enter(frame.id);
    if (!last && frame) hooks.update((doc) => void findStory(doc, id)?.steps.push(stepAt(frame)));
    open();
  };

  return {
    open,
    close,
    isOpen,
    render,
    pickViewport,
    setViewport: (id) => {
      session.viewportId = id;
      render();
    },
    openIn: controlHooks.pickLanguage,
    device: () => session.viewportId,
    deviceSize: () => ({ width: session.deviceSize.w, height: session.deviceSize.h }),
    playStory: (id) => beginStory(id, "play"),
    recordStory: (id) => beginStory(id, "record"),
  };
}
