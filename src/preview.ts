// Preview mode: runs the design as an app. A screen fills one device-sized
// stage or several next to each other, links navigate, and the viewport and
// the screen's state can be switched from the preview bar or the settings.

import { textOfNode, type DesignDoc, type DesignNode, type NodeLink } from "./model.ts";
import { computeLayout, type LayoutEntry } from "./layout.ts";
import { renderCanvas, type CanvasRefs } from "./canvas.ts";
import type { Look } from "./looks.ts";
import { findScreenFrame, linkOf, readFlow, screenIdOf, screenStateOf } from "./flow.ts";
import { estimateTextWidth, wrapText } from "./text-metrics.ts";
import { brokenLayers, CUSTOM_WIDTH, customViewport, DEVICE_VIEWPORTS, fitScreen, VIEWPORTS, type CountLines, type Size, type ViewportId, type ViewportPreset } from "./viewport.ts";

// ------------------------------------------------------------ session

/** What the preview shows: a frame, how it got there, and the viewport. */
export class PreviewSession {
  viewportId: ViewportId = "design";
  customWidth = 600;
  private frameId: string | null = null;
  private history: string[] = [];

  /** The viewports on show, one unless all devices are compared. */
  get viewports(): readonly ViewportPreset[] {
    if (this.viewportId === "all") return DEVICE_VIEWPORTS;
    if (this.viewportId === "custom") return [customViewport(this.customWidth)];
    return VIEWPORTS.filter((preset) => preset.id === this.viewportId);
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
 * The link a click at a point triggers. A label drawn over a button is often
 * its sibling, so unlinked text and icons let the click through; other filled
 * layers cover what is below them.
 */
export function linkAt(doc: DesignDoc, layout: Map<string, LayoutEntry>, x: number, y: number): NodeLink | null {
  let found: NodeLink | null = null;
  const visit = (nodes: DesignNode[], inherited: NodeLink | null): void => {
    for (const node of nodes) {
      const entry = layout.get(node.id);
      if (!node.visible || !entry) continue;
      if (x < entry.x || x > entry.x + entry.w || y < entry.y || y > entry.y + entry.h) continue;
      const link = linkOf(node) ?? inherited;
      const covers = node.type !== "text" && node.type !== "icon" && node.fill !== "none";
      if (link || covers) found = link;
      visit(node.children, link);
    }
  };
  visit(doc.root, null);
  return found;
}

// ------------------------------------------------------------ controls

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function segment(label: string): HTMLElement {
  const group = el("div", "seg");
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

interface ControlHooks {
  pickViewport(id: ViewportId): void;
  pickWidth(width: number): void;
  pickScreen(screen: string, state?: string): void;
}

/** Viewport, screen and state pickers - shown in the preview bar and the settings panel. */
function createControls(container: HTMLElement, hooks: ControlHooks): (doc: DesignDoc, session: PreviewSession) => void {
  const viewports = segment("Viewport");
  const width = el("input", "preview-width");
  width.type = "range";
  width.min = String(CUSTOM_WIDTH.min);
  width.max = String(CUSTOM_WIDTH.max);
  width.setAttribute("aria-label", "Viewport width");
  width.title = "Drag to any width";
  width.addEventListener("input", () => hooks.pickWidth(Number(width.value)));
  const screens = el("select", "preview-screen");
  screens.setAttribute("aria-label", "Screen");
  screens.addEventListener("change", () => hooks.pickScreen(screens.value));
  const states = segment("Screen state");
  container.replaceChildren(viewports, width, screens, states);

  const refill = (group: HTMLElement, buttons: HTMLButtonElement[]): void => {
    const hadFocus = group.contains(document.activeElement);
    group.replaceChildren(...buttons);
    if (hadFocus) group.querySelector<HTMLButtonElement>(".active")?.focus();
  };

  return (doc, session) => {
    refill(
      viewports,
      [...VIEWPORTS, { id: "all" as const, label: "All", size: null }].map((preset) => {
        const button = segmentButton(preset.label, preset.id === session.viewportId, () => hooks.pickViewport(preset.id));
        if (preset.id === "all") button.title = "Phone, tablet and desktop next to each other";
        else button.title = preset.size ? `${preset.size.w} × ${preset.size.h}` : "The size the screen was drawn at";
        return button;
      }),
    );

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
}

export interface PreviewHooks {
  doc(): DesignDoc;
  look(): Look;
  toast(message: string): void;
  /** Called after the preview opened or closed. */
  toggled(open: boolean): void;
}

export interface Preview {
  /** Opens at a root frame, or where the preview was last. */
  open(frameId?: string): void;
  close(): void;
  isOpen(): boolean;
  /** Opens at a viewport. */
  pickViewport(id: ViewportId): void;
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
    wrapText(textOfNode(node), width, node.fontSize, node.fontWeight, (text, size, weight) => estimateTextWidth(text, size, weight, node.letterSpacing ?? 0)).length;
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
      count = wrapText(content, width, node.fontSize, node.fontWeight, (text) => context.measureText(text).width + Math.max(0, [...text].length - 1) * spacing).length;
      if (known.size > 5000) known.clear();
      known.set(key, count);
    }
    return count;
  };
}

function createDeviceView(follow: (link: NodeLink) => void, lines: CountLines, look: () => Look): DeviceView {
  const element = el("figure", "preview-figure");
  const caption = el("figcaption", "preview-caption");
  const device = el("div", "preview-device");
  const page = el("div", "preview-page");
  const world = el("div", "preview-world");
  page.appendChild(world);
  device.appendChild(page);
  element.append(caption, device);
  const refs: CanvasRefs = { viewport: page, world, overlay: el("div") };
  let shown: { doc: DesignDoc; layout: Map<string, LayoutEntry>; scale: number; frameId: string } | null = null;

  const linkUnder = (event: MouseEvent): NodeLink | null => {
    if (!shown) return null;
    const box = page.getBoundingClientRect();
    return linkAt(shown.doc, shown.layout, (event.clientX - box.left) / shown.scale, (event.clientY - box.top) / shown.scale);
  };
  page.addEventListener("click", (event) => {
    const link = linkUnder(event);
    if (link) follow(link);
  });
  page.addEventListener("pointermove", (event) => {
    page.style.cursor = linkUnder(event) ? "pointer" : "";
  });
  page.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const id = (event.target as HTMLElement).dataset.id;
    const node = id ? shown?.layout.get(id)?.node : undefined;
    const link = node && linkOf(node);
    if (link) follow(link);
  });

  const draw: DeviceView["draw"] = (doc, frame, viewport, scale, titled) => {
    const size = sizeIn(frame, viewport);
    const screen = fitScreen(frame, viewport, lines);
    const broken = brokenLayers(frame, screen);
    caption.textContent = `${viewport.label} · ${size.w} × ${size.h}${broken.length > 0 ? ` · ${broken.length} cut off` : ""}`;
    caption.classList.toggle("hidden", !titled);

    device.style.width = `${size.w * scale}px`;
    device.style.height = `${size.h * scale}px`;
    device.style.borderRadius = `${screen.radius * scale}px`;
    page.style.width = `${screen.w * scale}px`;
    page.style.height = `${screen.h * scale}px`;

    const pageDoc: DesignDoc = { ...doc, root: [screen] };
    const layout = computeLayout(pageDoc);
    renderCanvas(refs, pageDoc, layout, { zoom: scale, panX: 0, panY: 0 }, {
      selection: [],
      hoverId: null,
      marquee: null,
      editingId: null,
      comments: [],
      showComments: false,
      look: look(),
    });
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
  const empty = el("div", "empty-note", "No screens yet. Add one in the Screens tab.");

  const isOpen = (): boolean => !root.classList.contains("hidden");

  const renderStage = (): void => {
    const doc = hooks.doc();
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
    const availableW = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - DEVICE_GAP * (viewports.length - 1);
    const availableH = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - (titled ? CAPTION_HEIGHT : 0);
    const sizes = viewports.map((viewport) => sizeIn(frame, viewport));
    const totalW = sizes.reduce((total, size) => total + size.w, 0);
    const scale = Math.max(0.05, Math.min(1, availableW / totalW, availableH / Math.max(...sizes.map((size) => size.h))));

    const broken = new Set(viewports.flatMap((viewport, index) => views[index].draw(doc, frame, viewport, scale, titled)));
    info.textContent = `${titled ? "" : `${sizes[0].w} × ${sizes[0].h} · `}${Math.round(scale * 100)}%${broken.size > 0 ? ` · ${broken.size} cut off` : ""}`;
    info.classList.toggle("warning", broken.size > 0);
    info.title = broken.size > 0 ? `Does not fit this viewport: ${[...broken].join(", ")}` : "";
  };

  const render = (): void => {
    syncBar(hooks.doc(), session);
    syncTheme(hooks.doc(), session);
    if (isOpen()) renderStage();
  };

  const follow = (link: NodeLink): void => {
    if (!session.go(hooks.doc(), link.screen, link.state)) {
      hooks.toast(`No frame for screen ${link.screen}`);
      return;
    }
    render();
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
    root.classList.add("hidden");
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
      session.go(hooks.doc(), screen, state);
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

  return { open, close, isOpen, render, pickViewport };
}
