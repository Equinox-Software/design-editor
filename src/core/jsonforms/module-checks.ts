// Finds what keeps a server-driven module from working: routes without a page,
// texts and columns without a field, and data the service cannot deliver.

import type { JsonFormsElement } from "../design/model.ts";
import { readElements } from "./controls.ts";
import { optionsOf } from "./form-parts.ts";
import { isObject, resolveScope } from "./schema.ts";
import { pageAt, parametersOf } from "./ui-module.ts";

interface Issue {
  severity: "error" | "warning";
  message: string;
  path: string;
}

const ROUTE = /^([\w-]+|\{\w+\})(\/([\w-]+|\{\w+\}))*$/;
const HREF = /^(\/[\w{}-]+)+$/;

const resourceOf = (scope: unknown): string | undefined => (typeof scope === "string" ? /^#\/properties\/([^/]+)/.exec(scope)?.[1] : undefined);

export function moduleIssues(uiSchema: JsonFormsElement, dataSchema: unknown): Issue[] {
  const issues: Issue[] = [];
  const pages = readElements(uiSchema).map((element) => ({ element, id: optionsOf(element).id, route: String(optionsOf(element).route ?? "") }));

  const report = (severity: Issue["severity"], message: string, path: string): void => {
    issues.push({ severity, message, path });
  };

  const checkTarget = (route: unknown, path: string): void => {
    if (typeof route !== "string" || !ROUTE.test(route)) report("error", `${JSON.stringify(route) ?? "Nothing"} is not a route of the module`, path);
    else if (!pageAt(pages, route)) report("error", `No page has the route ${route}`, path);
  };

  const checkHref = (href: unknown, known: string[], path: string): void => {
    if (typeof href !== "string" || !HREF.test(href)) return report("error", `${JSON.stringify(href) ?? "Nothing"} is not a path of the service`, path);
    const missing = parametersOf(href).filter((name) => !known.includes(name));
    if (missing.length > 0) report("warning", `The route of the page has no {${missing.join("}, {")}} for ${href}`, path);
  };

  const checkTable = (element: JsonFormsElement, path: string): void => {
    const { columns, actions, singleResultRoute } = optionsOf(element);
    if (dataSchema !== undefined && resolveScope(dataSchema, element.scope)) {
      for (const column of (columns as unknown[]).filter(isObject)) {
        const accessor = String(column.accessor ?? "");
        if (!resolveScope(dataSchema, `${element.scope}/items/properties/${accessor.replaceAll(".", "/properties/")}`)) {
          report("error", `The rows have no field ${accessor || "for a column without accessor"}`, path);
        }
      }
    }
    if (singleResultRoute !== undefined) checkTarget(singleResultRoute, path);
    for (const action of Array.isArray(actions) ? actions.filter(isObject) : []) {
      checkTarget(isObject(action.options) ? action.options.route : undefined, `${path} / ${String(action.label ?? "Action")}`);
    }
  };

  const checkPage = (page: (typeof pages)[number], path: string): void => {
    const known = parametersOf(page.route);
    const loaded = new Set<string>();
    const visit = (element: JsonFormsElement, isSearch: boolean): void => {
      const options = optionsOf(element);
      const here = `${path} / ${element.label || element.type}`;
      if (element.type === "Button") checkTarget(options.route, here);
      if (element.type === "Image" && !element.scope) checkHref(options.href, known, here);
      if (Array.isArray(options.columns)) checkTable(element, here);
      if (element.type === "Label") {
        for (const field of parametersOf(String(element.text ?? ""))) {
          const [resource, ...names] = field.split(".");
          if (dataSchema !== undefined && !resolveScope(dataSchema, `#/properties/${resource}/properties/${names.join("/properties/")}`)) {
            report("error", `No resource has the field ${field}`, here);
          } else loaded.add(resource);
        }
      }
      const resource = resourceOf(element.scope);
      if (resource && !isSearch) loaded.add(resource);

      const isForm = options.variant === "search";
      if (isForm) {
        checkTarget(options.resultRoute, here);
        const criteria = new Set(scopesIn(element).flatMap((scope) => resourceOf(scope) ?? []));
        if (criteria.size > 1) report("error", "A search can only use the fields of one resource", here);
      }
      for (const child of readElements(element)) visit(child, isSearch || isForm);
    };
    for (const child of readElements(page.element)) visit(child, false);

    for (const name of loaded) {
      const schema = resolveScope(dataSchema, `#/properties/${name}`);
      if (!schema) continue;
      const link: unknown = Array.isArray(schema.links) ? schema.links[0] : undefined;
      if (isObject(link)) checkHref(link.href, known, `${path} / ${name}`);
      else report("error", `The resource ${name} has no link it is loaded from`, path);
    }
  };

  const seen = new Set<unknown>();
  for (const page of pages) {
    const path = String(page.element.label || page.route || "Page");
    if (typeof page.id !== "string" || !page.id) report("error", "The page has no id", path);
    if (!ROUTE.test(page.route)) report("error", page.route ? `${page.route} is not a route within the module` : "The page has no route", path);
    for (const [kind, value] of [
      ["id", page.id],
      ["route", page.route],
    ]) {
      const key = `${String(kind)} ${String(value)}`;
      if (value && seen.has(key)) report("error", `Two pages have the ${key}`, path);
      seen.add(key);
    }
    checkPage(page, path);
  }
  return issues;
}

function scopesIn(element: JsonFormsElement): string[] {
  return [...(typeof element.scope === "string" ? [element.scope] : []), ...readElements(element).flatMap(scopesIn)];
}
