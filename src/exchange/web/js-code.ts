// Writes values as JavaScript, laid out the way Prettier does it.

export const LINE_WIDTH = 100;
export const INDENT = "  ";

/** JavaScript that is written as it is, such as the name of a variable. */
export class Code {
  constructor(readonly text: string) {}
}

export type JsValue = string | number | boolean | Code | JsValue[] | { [key: string]: JsValue | undefined };

const keyText = (key: string): string => (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key));

function entriesOf(value: Exclude<JsValue, string | number | boolean | Code>, write: (inner: JsValue) => string): string[] {
  if (Array.isArray(value)) return value.map(write);
  return Object.entries(value).flatMap(([key, inner]) => (inner === undefined ? [] : [`${keyText(key)}: ${write(inner)}`]));
}

function inlineJs(value: JsValue): string {
  if (value instanceof Code) return value.text;
  if (typeof value !== "object") return JSON.stringify(value);
  const entries = entriesOf(value, inlineJs).join(", ");
  if (Array.isArray(value)) return `[${entries}]`;
  return entries ? `{ ${entries} }` : "{}";
}

/** The value as code. `indent` is that of its last line, `used` what stands before it on the first one and after it on the last. */
export function jsCode(value: JsValue, indent = "", used = indent.length): string {
  const inline = inlineJs(value);
  if (value instanceof Code || typeof value !== "object" || used + inline.length <= LINE_WIDTH) return inline;
  const inner = indent + INDENT;
  const entries = Array.isArray(value)
    ? value.map((entry) => jsCode(entry, inner, inner.length + 1))
    : Object.entries(value).flatMap(([key, entry]) =>
        entry === undefined ? [] : [`${keyText(key)}: ${jsCode(entry, inner, inner.length + keyText(key).length + 3)}`],
      );
  const [open, close] = Array.isArray(value) ? "[]" : "{}";
  return [open, ...entries.map((entry) => `${inner}${entry},`), indent + close].join("\n");
}
