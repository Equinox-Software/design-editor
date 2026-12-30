// Reads and writes comments, whose text is raw Markdown.

import { type DesignDoc, type Comment, newCommentId, OWN_AUTHOR, type CommentReply } from "../design/model.ts";
import { fail } from "./words.ts";
import { escapeQuoted, formatNumber, parseNumber, readQuoted } from "./text.ts";

/** Reads "120 80 author "Ada" resolved", what a comment starts with. */
function readHeader(header: string, lineNo: number): Comment {
  const [, x, y, flags = ""] = header.match(/^(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/) ?? fail(lineNo, "comment expects a position, e.g. comment 120 80 {");
  const comment: Comment = { id: newCommentId(), x: parseNumber(x, lineNo), y: parseNumber(y, lineNo), text: "", author: OWN_AUTHOR, resolved: false };
  let rest = flags;
  while (rest !== "") {
    if (rest === "resolved") {
      comment.resolved = true;
      rest = "";
    } else if (rest === "author" || rest.startsWith("author ")) {
      const author = readQuoted(rest.slice("author".length).trim(), 0, lineNo);
      comment.author = author.value;
      rest = rest.slice("author ".length + author.end).trim();
    } else fail(lineNo, `unexpected "${rest}" in the comment header`);
  }
  return comment;
}

/** The text of some lines without the empty ones around it. */
function textOf(lines: string[]): string {
  const first = lines.findIndex((line) => line.trim() !== "");
  const last = lines.findLastIndex((line) => line.trim() !== "");
  return first < 0 ? "" : lines.slice(first, last + 1).join("\n");
}

/** Reads a reply, an indented block within a comment, and the line it ends on. */
function readReply(lines: readonly string[], start: number): { reply: CommentReply; end: number } {
  const lineNo = start + 1;
  const header = lines[start].trim().slice("reply".length, -1).trim();
  const author = readQuoted(header, 0, lineNo);
  if (header.slice(author.end).trim() !== "") fail(lineNo, "reply expects an author and a block");
  const end = lines.indexOf("  }", start + 1);
  if (end < 0) fail(lineNo, 'unclosed reply block - missing "  }"');
  const body = lines.slice(start + 1, end).map((line) => line.replace(/^ {4}|^ {2}/, ""));
  return { reply: { id: newCommentId(), author: author.value, text: textOf(body) }, end };
}

/**
 * Reads a comment, whose text is raw Markdown up to a `}` at the start of a line; returns
 * the line it ends on. Fenced code is skipped, so diagrams with braces stay intact.
 */
export function parseComment(doc: DesignDoc, lines: readonly string[], index: number): number {
  const line = lines[index].trim();
  if (!line.endsWith("{")) fail(index + 1, 'expected "{" at the end of the comment header');
  const comment = readHeader(line.slice("comment".length, -1).trim(), index + 1);
  const body: string[] = [];
  const replies: CommentReply[] = [];
  let fence: string | null = null;
  for (let at = index + 1; at < lines.length; at += 1) {
    const raw = lines[at];
    if (fence === null && raw === "}") {
      comment.text = textOf(body);
      if (replies.length > 0) comment.replies = replies;
      (doc.comments ??= []).push(comment);
      return at;
    }
    if (fence === null && raw.startsWith('  reply "') && raw.trimEnd().endsWith("{")) {
      const { reply, end } = readReply(lines, at);
      replies.push(reply);
      at = end;
      continue;
    }
    const [, marker, info] = raw.trim().match(/^(`{3,}|~{3,})(.*)$/) ?? [];
    if (marker && fence === null) fence = marker[0];
    else if (marker && fence === marker[0] && info.trim() === "") fence = null;
    body.push(raw.startsWith("  ") ? raw.slice(2) : raw);
  }
  return fail(index + 1, 'unclosed comment block - missing "}"');
}

const indented = (text: string, indent: string): string[] => (text === "" ? [] : text.split("\n").map((line) => (line === "" ? "" : indent + line)));

export function commentLines({ x, y, author, resolved, text, replies = [] }: Comment): string[] {
  const flags = `${author === OWN_AUTHOR ? "" : ` author "${escapeQuoted(author)}"`}${resolved ? " resolved" : ""}`;
  return [
    `comment ${formatNumber(x)} ${formatNumber(y)}${flags} {`,
    ...indented(text, "  "),
    ...(text !== "" && replies.length > 0 ? [""] : []),
    ...replies.flatMap((reply) => [`  reply "${escapeQuoted(reply.author)}" {`, ...indented(reply.text, "    "), "  }"]),
    "}",
  ];
}
