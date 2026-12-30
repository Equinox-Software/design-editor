// Ready-made layers for the components of the frameworks, built around plain
// frames, texts and icons, so a design stays editable down to the last part.

import type { DesignNode } from "../design/model.ts";
import type { ComponentId } from "./components.ts";
import { DISPLAY_LAYERS } from "./display-layers.ts";
import { INPUT_LAYERS } from "./input-layers.ts";
import { NAVIGATION_LAYERS } from "./navigation-layers.ts";
import { SURFACE_LAYERS } from "./surface-layers.ts";

const LAYERS: Record<ComponentId, () => DesignNode> = { ...INPUT_LAYERS, ...NAVIGATION_LAYERS, ...SURFACE_LAYERS, ...DISPLAY_LAYERS };

/** A ready-made layer for a framework component, placed at the origin. */
export const createComponentLayer = (component: ComponentId): DesignNode => LAYERS[component]();
