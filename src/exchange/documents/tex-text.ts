// Text, lengths and links for LaTeX. Everything that comes from a design goes through `tex`,
// so that no text of it can act as a command.

const SPECIAL: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  "%": "\\%",
  _: "\\_",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
};

export const tex = (text: string): string =>
  String(text)
    // eslint-disable-next-line no-control-regex -- TeX stops at control characters.
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufffe\uffff]/g, "")
    .replace(/[\\{}$&#%_^~]/g, (char) => SPECIAL[char])
    .replace(/\s+/g, " ");

export const texLines = (text: string): string =>
  text
    .split("\n")
    .map((line) => tex(line).trim())
    .filter(Boolean)
    .join("\\newline ");

export const mm = (value: number): string => `${Math.round(value * 100) / 100}mm`;

/** A link when the address is one for a browser, else only its text. */
export function link(address: string, text: string): string {
  if (!/^(?:https?:\/\/|mailto:)/i.test(address)) return text;
  const safe = address.replace(/[\s\\{}^`"<>|]/g, (char) => encodeURIComponent(char)).replace(/[%#&_~$]/g, (char) => `\\${char}`);
  return `\\href{${safe.replace(/\\~/g, "\\string~").replace(/\\\$/g, "\\string$")}}{${text}}`;
}
