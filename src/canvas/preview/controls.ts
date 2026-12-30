// Viewport, screen, state, language and theme pickers. The preview bar and the
// settings panel each have a set of them.

import { devices, sizeText } from "../../core/design/devices.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { readFlow } from "../../core/flow/flow.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";
import { CUSTOM_WIDTH, type ViewportId, type ViewportPreset, viewports } from "../../core/geometry/viewport.ts";
import { languageName, sourceLanguage, targetLanguages } from "../../core/texts/translations.ts";
import { m } from "../../paraglide/messages.js";
import { SEGMENTS } from "../../ui/classes.ts";
import { viewportName } from "../../ui/device-names.ts";
import { el } from "../../ui/dom.ts";
import type { PreviewSession } from "./session.ts";

export interface ControlHooks {
  pickViewport(id: ViewportId): void;
  pickWidth(width: number): void;
  pickScreen(screen: string, state?: string): void;
  /** Null for the language of the design. */
  pickLanguage(language: string | null): void;
  pickDark(dark: boolean): void;
}

/** One picker: its elements, and how they follow the design and the session. */
interface Control {
  elements: HTMLElement[];
  sync(doc: DesignDoc, session: PreviewSession): void;
}

/** With more sizes than this, a list takes less room than buttons. */
const MOST_BUTTONS = 6;
const LONG_LIST = "max-w-50 h-6.5 ps-2 border border-base-300 rounded-lg bg-base-100 text-sm [#theme-preview_&]:flex-[1_1_100%] [#theme-preview_&]:max-w-none";

function createSegments(label: string): HTMLElement {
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

/** Replaces the buttons of a group; the focus stays in it. */
function refill(group: HTMLElement, buttons: HTMLButtonElement[]): void {
  const hadFocus = group.contains(document.activeElement);
  group.replaceChildren(...buttons);
  if (hadFocus) group.querySelector<HTMLButtonElement>(".active")?.focus();
}

function createList(className: string, label: string, onPick: (value: string) => void): HTMLSelectElement {
  const list = el("select", className);
  list.setAttribute("aria-label", label);
  list.addEventListener("change", () => onPick(list.value));
  return list;
}

function option(label: string, value: string): HTMLOptionElement {
  const entry = el("option", "", label);
  entry.value = value;
  return entry;
}

function viewportTitle({ id, size }: ViewportPreset): string {
  if (id === "all") return m.preview_all_devices();
  return size ? sizeText(size) : m.preview_as_designed();
}

function createViewportControl(hooks: ControlHooks): Control {
  const buttons = createSegments(m.preview_viewport());
  const list = createList(LONG_LIST, m.preview_viewport(), hooks.pickViewport);

  const fillList = (known: ViewportPreset[], picked: ViewportId): void => {
    const options = known.map((preset) => option(preset.size ? `${viewportName(preset)}, ${sizeText(preset.size)}` : viewportName(preset), preset.id));
    if (picked === "custom") options.push(option(m.preview_custom(), "custom"));
    list.replaceChildren(...options);
    list.value = picked;
  };
  const viewportButton = (preset: ViewportPreset, picked: ViewportId): HTMLButtonElement => {
    const button = segmentButton(viewportName(preset), preset.id === picked, () => hooks.pickViewport(preset.id));
    button.title = viewportTitle(preset);
    return button;
  };

  return {
    elements: [buttons, list],
    sync(_, { viewportId }) {
      const known: ViewportPreset[] = [...viewports(devices()), { id: "all", label: m.preview_all(), size: null }];
      const isLong = known.length > MOST_BUTTONS;
      list.classList.toggle("hidden", !isLong);
      buttons.classList.toggle("hidden", isLong);
      if (isLong) fillList(known, viewportId);
      else
        refill(
          buttons,
          known.map((preset) => viewportButton(preset, viewportId)),
        );
    },
  };
}

function createWidthControl(hooks: ControlHooks): Control {
  const width = el("input", "preview-width w-30 self-center [#theme-preview_&]:flex-[1_1_100%]");
  width.type = "range";
  width.min = String(CUSTOM_WIDTH.min);
  width.max = String(CUSTOM_WIDTH.max);
  width.setAttribute("aria-label", m.preview_width());
  width.title = m.preview_width_title();
  width.addEventListener("input", () => hooks.pickWidth(Number(width.value)));
  return {
    elements: [width],
    sync(doc, session) {
      if (session.viewportId !== "all") width.value = String(session.viewports[0].size?.w ?? session.frame(doc)?.w ?? session.customWidth);
    },
  };
}

/** The screen, and the state it is in. */
function createScreenControl(hooks: ControlHooks): Control {
  const list = createList(LONG_LIST, m.preview_screen(), (screen) => hooks.pickScreen(screen));
  const states = createSegments(m.preview_state());
  return {
    elements: [list, states],
    sync(doc, session) {
      const frame = session.frame(doc);
      const { screens } = readFlow(doc);
      const current = frame && screens.find((screen) => screen.id === screenIdOf(frame));
      list.replaceChildren(...screens.map(({ id }) => option(id, id)));
      list.disabled = !current;
      if (!frame || !current) {
        refill(states, []);
        return;
      }
      list.value = current.id;
      const shown = screenStateOf(frame);
      refill(
        states,
        current.states.map(({ name }) => segmentButton(name, name === shown, () => hooks.pickScreen(current.id, name))),
      );
    },
  };
}

function createLanguageControl(hooks: ControlHooks): Control {
  const list = createList(
    "preview-language h-6.5 ps-2 border border-base-300 rounded-lg bg-base-100 text-sm [#theme-preview_&]:flex-[1_1_100%] [#theme-preview_&]:max-w-none max-w-32.5",
    m.preview_language(),
    (language) => hooks.pickLanguage(language || null),
  );
  return {
    elements: [list],
    sync(doc, session) {
      const targets = targetLanguages(doc);
      if (session.language !== null && !targets.includes(session.language)) session.language = null;
      list.classList.toggle("hidden", targets.length === 0);
      list.replaceChildren(option(languageName(sourceLanguage(doc)), ""), ...targets.map((language) => option(languageName(language), language)));
      list.value = session.language ?? "";
    },
  };
}

function createThemeControl(hooks: ControlHooks): Control {
  const buttons = createSegments(m.preview_theme());
  buttons.classList.add("preview-theme-switch");
  return {
    elements: [buttons],
    sync(_, { dark }) {
      refill(buttons, [
        segmentButton(m.preview_light(), !dark, () => hooks.pickDark(false)),
        segmentButton(m.preview_dark(), dark, () => hooks.pickDark(true)),
      ]);
    },
  };
}

/** Fills the container with pickers, and returns what brings them up to date. */
export function createControls(container: HTMLElement, hooks: ControlHooks): Control["sync"] {
  const controls = [createViewportControl, createWidthControl, createScreenControl, createLanguageControl, createThemeControl].map((create) => create(hooks));
  container.replaceChildren(...controls.flatMap(({ elements }) => elements));
  return (doc, session) => {
    for (const control of controls) control.sync(doc, session);
  };
}
