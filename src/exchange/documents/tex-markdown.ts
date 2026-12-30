// Writes the Markdown of comments as LaTeX.

import { tex, link } from "./tex-text.ts";

const INLINE = /\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|(?<![*\w])\*([^*\s][^*]*)\*|!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g;

/** Bold, italic, code and links of a line of Markdown. */
function inline(text: string): string {
  let out = "";
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    out += tex(text.slice(at, match.index));
    const [whole, strong, alsoStrong, code, emphasis, label, target] = match;
    if (strong ?? alsoStrong) out += `\\textbf{${inline(strong ?? alsoStrong)}}`;
    else if (code) out += `\\texttt{${tex(code)}}`;
    else if (emphasis) out += `\\emph{${inline(emphasis)}}`;
    else out += link(target, tex(label || target));
    at = match.index + whole.length;
  }
  return out + tex(text.slice(at));
}

const codeBlock = (lines: string[]): string =>
  `\\begin{quote}\\ttfamily\\small\\raggedright ${lines.map((line) => line.replace(/\t/g, "  ").split(" ").map(tex).join("~") || "~").join("\\\\*\n")}\\end{quote}`;

/** LaTeX has room for four levels, and a comment is already in one. */
const MAX_LEVEL = 3;

/** The Markdown of a comment: paragraphs, headings, lists, tasks and code. */
export function markdownToTex(source: string): string {
  const out: string[] = [];
  const lists: Array<{ indent: number; kind: "itemize" | "enumerate" }> = [];
  let code: string[] | null = null;
  const closeLists = (indent: number): void => {
    while (lists.length > 0 && lists.at(-1)!.indent > indent) out.push(`\\end{${lists.pop()!.kind}}`);
  };
  for (const line of source.replace(/\r/g, "").split("\n")) {
    if (/^\s*(?:```|~~~)/.test(line)) {
      if (code?.length) out.push(codeBlock(code));
      code = code ? null : [];
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(?:\[([ x])\]\s+)?(.*)$/i.exec(line);
    if (item) {
      const [, space, mark, box, text] = item;
      const kind = /\d/.test(mark) ? "enumerate" : "itemize";
      const indent = space.length;
      closeLists(indent);
      const last = lists.at(-1);
      if (last && last.indent === indent && last.kind !== kind) out.push(`\\end{${lists.pop()!.kind}}`);
      if ((!lists.length || lists.at(-1)!.indent < indent) && lists.length < MAX_LEVEL) {
        lists.push({ indent, kind });
        out.push(`\\begin{${kind}}`);
      }
      out.push(`\\item${box === undefined ? "" : box === " " ? "[$\\square$]" : "[$\\boxtimes$]"} ${inline(text) || "~"}`);
      continue;
    }
    if (!line.trim()) {
      out.push("");
      continue;
    }
    if (!/^\s/.test(line)) closeLists(-1);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    out.push(heading ? `\\textbf{${inline(heading[1])}}\\par` : inline(line.trim()));
  }
  if (code?.length) out.push(codeBlock(code));
  closeLists(-1);
  return out.join("\n");
}
