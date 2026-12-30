// What a new project can start with.

import { basename, join, resolve, sep } from "node:path";
import type { Look } from "../../src/core/components/looks.ts";
import { embeddedText } from "../assets.ts";

export interface ProjectTemplate {
  id: string;
  label: string;
  description: string;
  /** Use case grouping in the template gallery. */
  category: string;
  /** Absolute .slate file to start from, or null for the blank starter. */
  source: string | null;
  /** The look a project made from it starts with. */
  look?: Look;
}

const SAMPLES_DIR = resolve(import.meta.dir, "../../samples");

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: "blank", label: "Blank design", description: "An empty Home screen to start from.", category: "starter", source: null },
  {
    id: "moonbox",
    label: "Moonbox player",
    description: "A music player with cover art and a progress bar.",
    category: "mobile",
    source: join(SAMPLES_DIR, "moonbox.slate"),
  },
  {
    id: "shop-flow",
    label: "Shop flow",
    description: "Login, catalog and cart as linked screens.",
    category: "mobile",
    source: join(SAMPLES_DIR, "shop-flow.slate"),
  },
  {
    id: "reisetipps",
    label: "Reisetipps guide",
    description: "A travel guide layout with cards and images.",
    category: "mobile",
    source: join(SAMPLES_DIR, "reisetipps.slate"),
  },
  {
    id: "dashboard",
    label: "Operations dashboard",
    description: "Sidebar, summary cards, a chart and recent orders.",
    category: "dashboard",
    source: join(SAMPLES_DIR, "dashboard.slate"),
  },
  {
    id: "settings-page",
    label: "Account settings",
    description: "Profile fields, notification switches and a settings nav.",
    category: "settings",
    source: join(SAMPLES_DIR, "settings-page.slate"),
  },
  {
    id: "search-form",
    label: "MUI search form",
    description: "A JSONForms search form with MUI controls.",
    category: "form",
    source: join(SAMPLES_DIR, "search-form.slate"),
  },
  {
    id: "egui-app",
    label: "Rust egui app",
    description: "A desktop app window: top bar, sidebar and a page - ready for the Rust tab.",
    category: "desktop",
    source: join(SAMPLES_DIR, "egui-app.slate"),
    look: "egui",
  },
  {
    id: "icon-sheet",
    label: "Icon sheet",
    description: "A sheet of icon layers to browse the catalogs.",
    category: "reference",
    source: join(SAMPLES_DIR, "icons.slate"),
  },
  {
    id: "checks",
    label: "Checks to try out",
    description: "Mistakes on purpose, one of each kind, to see what the design checks find.",
    category: "reference",
    source: join(SAMPLES_DIR, "checks.slate"),
  },
];

/** The blank starter: one empty screen named after the project. */
export function starterDesign(name: string): string {
  return `name "${name}"

frame "Home" 80 80 640 420 {
  fill #FFFFFF
  radius 16

  text "Start designing" 32 32 320 30 {
    size 20 600
    color #1b1b1a
  }
}
`;
}

/** Built-in templates plus every .slate in <root>/.templates - your own. */
export async function listTemplates(root: string): Promise<ProjectTemplate[]> {
  const templates = [...PROJECT_TEMPLATES];
  const dir = join(resolve(root), ".templates");
  const glob = new Bun.Glob("**/*.slate");
  try {
    for await (const found of glob.scan({ cwd: dir, onlyFiles: true })) {
      const rel = found.replaceAll(sep, "/");
      const words = basename(rel, ".slate").replace(/[-_]+/g, " ").trim();
      templates.push({
        id: `custom:${rel.slice(0, -".slate".length)}`,
        label: words ? words[0].toUpperCase() + words.slice(1) : rel,
        description: "Your own template from .templates",
        category: "custom",
        source: join(dir, rel),
      });
    }
  } catch {
    // no .templates folder - the built-ins are enough
  }
  return templates;
}

/** Text of a template: built-in samples come from the executable's assets when packaged. */
export async function templateText(template: ProjectTemplate | null): Promise<string | null> {
  if (!template?.source) return null;
  if (template.source.startsWith(SAMPLES_DIR + sep)) {
    const relative = template.source.slice(SAMPLES_DIR.length + 1).replaceAll("\\", "/");
    const embedded = await embeddedText(`samples/${relative}`);
    if (embedded !== null) return embedded;
  }
  try {
    const sample = Bun.file(template.source);
    if (await sample.exists()) return await sample.text();
  } catch {
    // A missing template falls back to the blank starter.
  }
  return null;
}

/** Writes a template's design (the blank starter when it has none) as `file`. */
export async function writeDesign(dir: string, file: string, template: ProjectTemplate | null, name: string): Promise<void> {
  await Bun.write(join(dir, file), (await templateText(template)) ?? starterDesign(name));
}
