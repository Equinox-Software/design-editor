// Preview mode: runs the design as an app. A screen fills one device-sized
// stage or several next to each other, links navigate, and the viewport and
// the screen's state can be switched from the preview bar or the settings.

import type { Look } from "../../core/components/looks.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { linksOf, type Outcome } from "../../core/flow/links.ts";
import { stepName } from "../../core/flow/stories.ts";
import type { ViewportId } from "../../core/geometry/viewport.ts";
import { translated } from "../../core/texts/translations.ts";
import { m } from "../../paraglide/messages.js";
import type { Toast } from "../../ui/alert.ts";
import { MENU } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { createMenu } from "../../ui/menu.ts";
import { type ControlHooks, createControls } from "./controls.ts";
import type { Follow } from "./device-view.ts";
import { PreviewSession } from "./session.ts";
import { createStage } from "./stage.ts";
import { createStoryGuide } from "./story-guide.ts";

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

/** The design in the language of the session, translated again only after a change. */
function translatedDesign({ doc, revision }: PreviewHooks, session: PreviewSession): () => DesignDoc {
  let last: { from: DesignDoc; revision: number; language: string; doc: DesignDoc } | null = null;
  return () => {
    const from = doc();
    const { language } = session;
    if (language === null) return from;
    const now = revision();
    if (last?.from !== from || last.revision !== now || last.language !== language) last = { from, revision: now, language, doc: translated(from, language) };
    return last.doc;
  };
}

/** Asks which way to go where a layer leads to several screens. */
function createChoice(root: HTMLElement): { ask(outcomes: Outcome[], at: { x: number; y: number }, go: (outcome: Outcome) => void): void; close(): void } {
  const choices = el("div", MENU);
  root.append(choices);
  const menu = createMenu(choices);
  root.addEventListener("pointerdown", (event) => {
    if (!choices.contains(event.target as Node)) menu.close();
  });
  return {
    ask: (outcomes, { x, y }, go) =>
      menu.open(
        outcomes.map((outcome) => ({
          label: outcome.when ? m.preview_when({ condition: outcome.when }) : m.preview_otherwise(),
          hint: stepName(outcome),
          run: () => go(outcome),
        })),
        x,
        y,
      ),
    close: () => menu.close(),
  };
}

export function createPreview(elements: PreviewElements, hooks: PreviewHooks): Preview {
  const { root } = elements;
  const session = new PreviewSession();
  const design = translatedDesign(hooks, session);

  const isOpen = (): boolean => !root.classList.contains("hidden");

  const renderStage = (): void => {
    const doc = design();
    elements.back.disabled = !session.canGoBack();
    stage.render(doc, session.frame(doc), session.viewports);
  };

  const render = (): void => {
    root.classList.toggle("preview-dark", session.dark && isOpen());
    for (const sync of controls) sync(design(), session);
    if (!isOpen()) return;
    story.render();
    renderStage();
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
    choice.close();
    story.leave();
    root.classList.add("hidden");
    root.classList.remove("preview-dark");
    hooks.toggled(false);
  };

  const go = (by: DesignNode, { screen, state, when }: Outcome): void => {
    const from = session.frame(design());
    if (!session.go(design(), screen, state)) {
      hooks.toast(m.preview_no_frame({ name: screen }), "warning");
      return;
    }
    story.advance(from, by, when);
    render();
  };

  const follow: Follow = (node, at) => {
    const outcomes = linksOf(node);
    if (outcomes.length === 1) go(node, outcomes[0]);
    else choice.ask(outcomes, at, (outcome) => go(node, outcome));
  };

  const picking: ControlHooks = {
    pickViewport: (id) => {
      session.viewportId = id;
      open();
    },
    pickWidth: (width) => {
      session.customWidth = width;
      picking.pickViewport("custom");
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

  const stage = createStage(elements.stage, elements.info, follow, hooks.look);
  const story = createStoryGuide(elements.story, { session, design, update: hooks.update, open, render });
  const choice = createChoice(root);
  const controls = [elements.controls, elements.themeControls].map((container) => createControls(container, picking));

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
  }).observe(elements.stage);

  return {
    open,
    close,
    isOpen,
    render,
    pickViewport: picking.pickViewport,
    setViewport: (id) => {
      session.viewportId = id;
      render();
    },
    openIn: picking.pickLanguage,
    device: () => session.viewportId,
    deviceSize: () => ({ width: session.deviceSize.w, height: session.deviceSize.h }),
    playStory: story.play,
    recordStory: story.record,
  };
}
