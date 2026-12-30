// The values that the parameters of a component have when nothing is passed.

import { findOperator, matchingClose, splitTopLevel } from "./scan.ts";
import { classifyValue, type JsxValue } from "./tree.ts";

const NAME = /^[A-Za-z_$][\w$]*$/;

/** The default values in a destructured parameter such as `{ title = "Orders", size: width = 3 }`. */
export function parameterValues(params: string): Record<string, JsxValue> {
  const values: Record<string, JsxValue> = {};
  const open = params.indexOf("{");
  const close = open === -1 ? -1 : matchingClose(params, open);
  if (close === -1) return values;
  for (const entry of splitTopLevel(params.slice(open + 1, close), ",")) {
    const equals = findOperator(entry, ["="]);
    if (!equals) continue;
    const local = localName(entry.slice(0, equals.index).trim());
    const value = classifyValue(entry.slice(equals.index + 1));
    if (NAME.test(local) && value.kind !== "raw") values[local] = value;
  }
  return values;
}

/** The name a binding such as `size: width` has inside the component. */
function localName(binding: string): string {
  const colon = findOperator(binding, [":"]);
  if (!colon) return binding;
  const renamed = binding.slice(colon.index + 1).trim();
  return NAME.test(renamed) ? renamed : binding.slice(0, colon.index).replace("?", "").trim();
}
