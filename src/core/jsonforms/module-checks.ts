// Finds what keeps a server-driven module from working: routes without a page,
// texts and columns without a field, and data the service cannot deliver.

import type { JsonFormsElement } from "../design/model.ts";
import { readElements } from "./controls.ts";
import type { JsonFormsIssue } from "./form-issue.ts";
import { optionsOf } from "./form-parts.ts";
import { isObject, resolveScope } from "./schema.ts";
import { pageAt, parametersOf } from "./ui-module.ts";

const ROUTE = /^([\w-]+|\{\w+\})(\/([\w-]+|\{\w+\}))*$/;
const HREF = /^(\/[\w{}-]+)+$/;

const resourceOf = (scope: unknown): string | undefined => (typeof scope === "string" ? /^#\/properties\/([^/]+)/.exec(scope)?.[1] : undefined);

interface Page {
  element: JsonFormsElement;
  id: unknown;
  route: string;
}

class ModuleChecks {
  readonly issues: JsonFormsIssue[] = [];

  constructor(
    private readonly pages: Page[],
    private readonly dataSchema: unknown,
  ) {}

  checkAll(): void {
    const seen = new Set<string>();
    for (const page of this.pages) {
      const path = String(page.element.label || page.route || "Page");
      this.checkAddress(page, seen, path);
      this.checkContent(page, path);
    }
  }

  private report(severity: JsonFormsIssue["severity"], message: string, path: string): void {
    this.issues.push({ severity, message, path });
  }

  /** The id and the route of a page, which no other page may have. */
  private checkAddress({ id, route }: Page, seen: Set<string>, path: string): void {
    if (typeof id !== "string" || !id) this.report("error", "The page has no id", path);
    if (!ROUTE.test(route)) this.report("error", route ? `${route} is not a route within the module` : "The page has no route", path);
    for (const [kind, value] of Object.entries({ id, route })) {
      const key = `${kind} ${String(value)}`;
      if (value && seen.has(key)) this.report("error", `Two pages have the ${key}`, path);
      seen.add(key);
    }
  }

  private checkContent(page: Page, path: string): void {
    const parameters = parametersOf(page.route);
    /** The resources the page has to load to show what is on it. */
    const loaded = new Set<string>();
    const visit = (element: JsonFormsElement, isInSearch: boolean): void => {
      const here = `${path} / ${element.label || element.type}`;
      const isSearch = optionsOf(element).variant === "search";
      this.checkElement(element, parameters, here);
      if (element.type === "Label") for (const resource of this.checkText(String(element.text ?? ""), here)) loaded.add(resource);
      const resource = resourceOf(element.scope);
      if (resource && !isInSearch) loaded.add(resource);
      if (isSearch) this.checkSearch(element, here);
      for (const child of readElements(element)) visit(child, isInSearch || isSearch);
    };
    for (const child of readElements(page.element)) visit(child, false);
    for (const name of loaded) this.checkResource(name, parameters, path);
  }

  private checkElement(element: JsonFormsElement, parameters: string[], path: string): void {
    const options = optionsOf(element);
    if (element.type === "Button") this.checkTarget(options.route, path);
    if (element.type === "Image" && !element.scope) this.checkHref(options.href, parameters, path);
    if (Array.isArray(options.columns)) this.checkTable(element, path);
  }

  private checkSearch(element: JsonFormsElement, path: string): void {
    this.checkTarget(optionsOf(element).resultRoute, path);
    const resources = new Set(scopesIn(element).flatMap((scope) => resourceOf(scope) ?? []));
    if (resources.size > 1) this.report("error", "A search can only use the fields of one resource", path);
  }

  private checkTarget(route: unknown, path: string): void {
    if (typeof route !== "string" || !ROUTE.test(route)) this.report("error", `${JSON.stringify(route) ?? "Nothing"} is not a route of the module`, path);
    else if (!pageAt(this.pages, route)) this.report("error", `No page has the route ${route}`, path);
  }

  private checkHref(href: unknown, parameters: string[], path: string): void {
    if (typeof href !== "string" || !HREF.test(href)) {
      this.report("error", `${JSON.stringify(href) ?? "Nothing"} is not a path of the service`, path);
      return;
    }
    const missing = parametersOf(href).filter((name) => !parameters.includes(name));
    if (missing.length > 0) this.report("warning", `The route of the page has no {${missing.join("}, {")}} for ${href}`, path);
  }

  private checkTable(element: JsonFormsElement, path: string): void {
    const { columns, actions, singleResultRoute } = optionsOf(element);
    if (this.dataSchema !== undefined && resolveScope(this.dataSchema, element.scope)) {
      for (const column of (columns as unknown[]).filter(isObject)) {
        const accessor = String(column.accessor ?? "");
        const field = `${element.scope}/items/properties/${accessor.replaceAll(".", "/properties/")}`;
        if (!resolveScope(this.dataSchema, field)) this.report("error", `The rows have no field ${accessor || "for a column without accessor"}`, path);
      }
    }
    if (singleResultRoute !== undefined) this.checkTarget(singleResultRoute, path);
    for (const action of Array.isArray(actions) ? actions.filter(isObject) : [])
      this.checkTarget(isObject(action.options) ? action.options.route : undefined, `${path} / ${String(action.label ?? "Action")}`);
  }

  /** Checks the fields a text shows, and returns the resources they are from. */
  private checkText(text: string, path: string): string[] {
    return parametersOf(text).flatMap((field) => {
      const [resource, ...names] = field.split(".");
      if (this.dataSchema === undefined || resolveScope(this.dataSchema, `#/properties/${resource}/properties/${names.join("/properties/")}`))
        return [resource];
      this.report("error", `No resource has the field ${field}`, path);
      return [];
    });
  }

  private checkResource(name: string, parameters: string[], path: string): void {
    const schema = resolveScope(this.dataSchema, `#/properties/${name}`);
    if (!schema) return;
    const link: unknown = Array.isArray(schema.links) ? schema.links[0] : undefined;
    if (isObject(link)) this.checkHref(link.href, parameters, `${path} / ${name}`);
    else this.report("error", `The resource ${name} has no link it is loaded from`, path);
  }
}

export function moduleIssues(uiSchema: JsonFormsElement, dataSchema: unknown): JsonFormsIssue[] {
  const pages = readElements(uiSchema).map((element) => ({ element, id: optionsOf(element).id, route: String(optionsOf(element).route ?? "") }));
  const checks = new ModuleChecks(pages, dataSchema);
  checks.checkAll();
  return checks.issues;
}

function scopesIn(element: JsonFormsElement): string[] {
  return [...(typeof element.scope === "string" ? [element.scope] : []), ...readElements(element).flatMap(scopesIn)];
}
