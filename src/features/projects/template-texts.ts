// The names of the templates in the language of the interface; the server only knows them in English.

import type { ProjectTemplate } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";

const BUILT_IN: Record<string, [label: () => string, description: () => string]> = {
  blank: [m.project_template_blank, m.project_template_blank_text],
  moonbox: [m.project_template_moonbox, m.project_template_moonbox_text],
  "shop-flow": [m.project_template_shop, m.project_template_shop_text],
  reisetipps: [m.project_template_travel, m.project_template_travel_text],
  dashboard: [m.project_template_dashboard, m.project_template_dashboard_text],
  "settings-page": [m.project_template_settings, m.project_template_settings_text],
  "search-form": [m.project_template_form, m.project_template_form_text],
  "egui-app": [m.project_template_egui, m.project_template_egui_text],
  "icon-sheet": [m.project_template_icons, m.project_template_icons_text],
};

export function templateTexts({ id, label, description, category }: ProjectTemplate): { label: string; description?: string } {
  const texts = BUILT_IN[id];
  if (texts) return { label: texts[0](), description: texts[1]() };
  return { label, description: category === "custom" ? m.project_template_custom_text() : description };
}
