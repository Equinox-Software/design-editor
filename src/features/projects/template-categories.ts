// What the templates for new projects are for.

import type { ProjectTemplate } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";

export interface TemplateCategory {
  id: string;
  label(): string;
  /** The path of a drawing in a box of 16. */
  icon: string;
}

const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  { id: "starter", label: m.project_wizard_from_scratch, icon: "M8 3v10M3 8h10" },
  { id: "mobile", label: m.project_wizard_mobile, icon: "M5 2.5h6v11H5zM7 11.5h2" },
  { id: "dashboard", label: m.project_wizard_dashboard, icon: "M3 12.5V8M8 12.5V4M13 12.5V6" },
  { id: "settings", label: m.project_wizard_settings_page, icon: "M3 5h10M3 11h10M6 3v4M10 9v4" },
  { id: "form", label: m.project_wizard_form, icon: "M3 4h10M3 8h10M3 12h6" },
  { id: "desktop", label: m.project_wizard_desktop, icon: "M2.5 3.5h11v7h-11zM6 13h4M8 10.5V13" },
  { id: "reference", label: m.project_wizard_reference, icon: "M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" },
  { id: "custom", label: m.project_wizard_custom, icon: "M2.5 5V3.5h4l1.2 1.5h5.8V12h-11z" },
  { id: "other", label: m.project_wizard_other, icon: "M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" },
];

const CATEGORY = new Map(TEMPLATE_CATEGORIES.map((category) => [category.id, category]));
/** Categories of the templates that name none themselves. */
const KNOWN_CATEGORIES: Record<string, string> = {
  blank: "starter",
  moonbox: "mobile",
  "shop-flow": "mobile",
  reisetipps: "mobile",
  dashboard: "dashboard",
  "settings-page": "settings",
  "search-form": "form",
  "egui-app": "desktop",
  "icon-sheet": "reference",
};

function categoryOf(template: ProjectTemplate): TemplateCategory {
  const id = template.category ?? KNOWN_CATEGORIES[template.id] ?? "other";
  return CATEGORY.get(id) ?? CATEGORY.get("other")!;
}

/** The templates by category, in the order of the categories. */
export function groupTemplates(templates: ProjectTemplate[]): Array<{ category: TemplateCategory; items: ProjectTemplate[] }> {
  const grouped = Map.groupBy(templates, categoryOf);
  return TEMPLATE_CATEGORIES.flatMap((category) => {
    const items = grouped.get(category);
    return items ? [{ category, items }] : [];
  });
}
