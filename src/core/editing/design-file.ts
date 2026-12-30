// Designs from files of the computer: .slate text, or the JSON of a form or an app module.

import { importJsonForms } from "../jsonforms/nodes.ts";
import { readJsonFormsBundle } from "../jsonforms/bundle.ts";
import { parseWithLibraries } from "../format/library.ts";
import type { DesignDoc } from "../design/model.ts";

/** What a file input offers to choose. */
export const DESIGN_FILES = ".slate,.txt,.json";

export const isDesignFile = (name: string): boolean => /\.(slate|json)$/i.test(name);

export const isFormFile = (name: string): boolean => /\.json$/i.test(name);

/** The name of a file without its ending, for a design made from it. */
export const designNameOf = (file: string): string => file.replace(/(\.(ui|jsonforms|module))?\.(json|slate|txt)$/i, "");

export async function readDesignFile(name: string, text: string): Promise<DesignDoc> {
  if (!isFormFile(name)) return parseWithLibraries(text, null, async () => null);
  const bundle = readJsonFormsBundle(JSON.parse(text) as unknown);
  if (!bundle) throw new Error("no ui schema in that JSON - expected one, or a { uiSchema, dataSchema } bundle");
  return importJsonForms(bundle.uiSchema, bundle.dataSchema, designNameOf(name) || "JSONForms", bundle.messages, bundle.formatVersion, bundle.envelope);
}
