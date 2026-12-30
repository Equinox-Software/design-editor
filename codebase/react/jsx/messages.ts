// Calls that look up a translated text.

import { readStringLiteral, stripOuterComments, stripParens, unescapeString } from "./literals.ts";
import { readTexts } from "./objects.ts";
import { skipString } from "./scan.ts";

interface Message {
  key: string;
  defaultMessage?: string;
}

/** The key and the default text of `t("key", …)` or `intl.formatMessage({ id, … })`. */
export function readMessageCall(text: string): Message | null {
  const call = text.match(/^(?:\$?t|translate)\(\s*/);
  if (call) return readTranslateCall(text, call[0].length);
  const format = text.match(/^(?:intl\.)?formatMessage\(\s*([\s\S]*)\)$/);
  const options = format && readTexts(stripParens(format[1]));
  return options?.id === undefined ? null : message(options.id, options.defaultMessage);
}

const message = (key: string, defaultMessage: string | undefined): Message => (defaultMessage === undefined ? { key } : { key, defaultMessage });

function readTranslateCall(text: string, start: number): Message | null {
  if (text[start] !== '"' && text[start] !== "'") return null;
  const end = skipString(text, start);
  const key = readStringLiteral(text.slice(start, end));
  const rest = text.slice(end).trim();
  if (key === null || !/^(?:,\s*[\s\S]*)?\)$/.test(rest)) return null;
  return message(key, rest.startsWith(",") ? defaultTextOf(stripOuterComments(rest.slice(1)).trim()) : undefined);
}

/** The default text in the second argument, which is the text itself or an object with options. */
function defaultTextOf(argument: string): string | undefined {
  if (argument.startsWith("{")) {
    const match = argument.match(/(?:defaultValue|defaultMessage)\s*:\s*(['"])((?:\\.|(?!\1)[\s\S])*)\1/);
    return match ? unescapeString(match[2]) : undefined;
  }
  const literal = argument.match(/^"(?:\\[\s\S]|[^"\\])*"|^'(?:\\[\s\S]|[^'\\])*'/);
  return literal ? (readStringLiteral(literal[0]) ?? undefined) : undefined;
}
