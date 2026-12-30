// Reads what stands beside the layers: data schemas, comments and user stories.

import { type Comment, type CommentReply, type DesignDoc, newCommentId, nextId, OWN_AUTHOR, type Story, type UiModuleMeta } from "../design/model.ts";
import { LANGUAGE } from "./i18n.ts";
import { braceDepth, parseNumber, readQuoted, readStoryLine } from "./text.ts";
import { fail } from "./words.ts";

/** Reads the data schema of the forms, inline or as a block of JSON lines; returns the line it ends on. */
export function parseDataSchema(doc: DesignDoc, lines: readonly string[], index: number): number {
  const lineNo = index + 1;
  const line = lines[index].trim();
  const rest = line.slice("jf-data".length).trim();
  if (rest === "{") {
    // The value runs until a lone `}` at the block's own depth, which is
    // the delimiter - braces inside the JSON keep the depth above one.
    const raw: string[] = [];
    let depth = 1;
    let end = index;
    let closed = false;
    while (end + 1 < lines.length) {
      end += 1;
      const chunk = lines[end];
      if (chunk.trim() === "}" && depth === 1) {
        closed = true;
        break;
      }
      raw.push(chunk);
      depth = braceDepth(chunk, depth);
    }
    if (!closed) fail(lineNo, 'unclosed jf-data block - missing "}"');
    try {
      doc.jsonforms = { ...doc.jsonforms, dataSchema: JSON.parse(raw.join("\n")) };
    } catch {
      fail(lineNo, "jf-data block is not valid JSON");
    }
    return end;
  }
  if (rest === "") fail(lineNo, "jf-data expects a JSON value");
  try {
    doc.jsonforms = { ...doc.jsonforms, dataSchema: JSON.parse(rest) };
  } catch {
    fail(lineNo, "jf-data expects valid JSON");
  }
  return index;
}

/** Reads what a server-driven module holds besides its data schema and pages. */
export function parseUiModule(json: string, lineNo: number): UiModuleMeta {
  let value: Partial<UiModuleMeta> | null = null;
  try {
    value = JSON.parse(json) as Partial<UiModuleMeta> | null;
  } catch {
    fail(lineNo, "jf-module expects valid JSON");
  }
  if (typeof value?.formatVersion !== "number" || typeof value.navigation?.type !== "string") {
    fail(lineNo, 'jf-module expects a formatVersion and the navigation, e.g. {"formatVersion":1,"navigation":{"type":"Categorization"}}');
  }
  return value as UiModuleMeta;
}

/** Reads a comment, whose text is raw Markdown up to a lone `}`; returns the line it ends on. */
export function parseComment(doc: DesignDoc, lines: readonly string[], index: number): number {
  const lineNo = index + 1;
  const line = lines[index].trim();
  if (!line.endsWith("{")) fail(lineNo, 'expected "{" at the end of the comment header');
  const header = line.slice("comment".length, -1).trim();
  const first = header.match(/^(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/);
  if (!first) fail(lineNo, "comment expects a position, e.g. comment 120 80 {");
  const comment: Comment = {
    id: newCommentId(),
    x: parseNumber(first[1], lineNo),
    y: parseNumber(first[2], lineNo),
    text: "",
    author: OWN_AUTHOR,
    resolved: false,
  };
  let rest = first[3] ?? "";
  while (rest !== "") {
    if (rest === "resolved") {
      comment.resolved = true;
      rest = "";
      continue;
    }
    if (rest === "author" || rest.startsWith("author ")) {
      const author = readQuoted(rest.slice("author".length).trim(), 0, lineNo);
      comment.author = author.value;
      rest = rest.slice("author ".length + author.end).trim();
      continue;
    }
    fail(lineNo, `unexpected "${rest}" in the comment header`);
  }

  // The body is raw Markdown; a lone `}` at column 0 closes it. Fenced
  // code is skipped while looking for the closer, so diagrams with braces
  // stay intact. Replies are indented blocks inside the comment.
  const body: string[] = [];
  const replies: CommentReply[] = [];
  let fence: string | null = null;
  let end = index;
  let closed = false;
  const trimBlank = (entries: string[]): string => {
    while (entries.length > 0 && entries.at(-1)!.trim() === "") entries.pop();
    while (entries.length > 0 && entries[0].trim() === "") entries.shift();
    return entries.join("\n");
  };
  while (end + 1 < lines.length) {
    end += 1;
    const raw = lines[end];
    const trimmed = raw.trim();
    if (fence === null && raw.startsWith('  reply "') && trimmed.endsWith("{")) {
      const replyLineNo = end + 1;
      const replyHeader = trimmed.slice(0, -1).trim();
      const quoted = readQuoted(replyHeader.slice("reply".length).trim(), 0, replyLineNo);
      if (replyHeader.slice("reply".length).trim().slice(quoted.end).trim() !== "") fail(replyLineNo, "reply expects an author and a block");
      const replyBody: string[] = [];
      let replyEnd = end;
      let replyClosed = false;
      while (replyEnd + 1 < lines.length) {
        replyEnd += 1;
        const replyRaw = lines[replyEnd];
        if (replyRaw === "  }") {
          replyClosed = true;
          break;
        }
        replyBody.push(replyRaw.startsWith("    ") ? replyRaw.slice(4) : replyRaw.startsWith("  ") ? replyRaw.slice(2) : replyRaw);
      }
      if (!replyClosed) fail(replyLineNo, 'unclosed reply block - missing "  }"');
      replies.push({ id: newCommentId(), author: quoted.value, text: trimBlank(replyBody) });
      end = replyEnd;
      continue;
    }
    const marker = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (fence === null) fence = marker[1][0];
      else if (fence === marker[1][0] && marker[2].trim() === "") fence = null;
    }
    if (fence === null && raw === "}") {
      closed = true;
      break;
    }
    body.push(raw.startsWith("  ") ? raw.slice(2) : raw);
  }
  if (!closed) fail(lineNo, 'unclosed comment block - missing "}"');
  comment.text = trimBlank(body);
  if (replies.length > 0) comment.replies = replies;
  (doc.comments ??= []).push(comment);
  return end;
}

/** Reads a user story; returns the line it ends on. */
export function parseStory(doc: DesignDoc, lines: readonly string[], index: number): number {
  const lineNo = index + 1;
  const line = lines[index].trim();
  if (!line.endsWith("{")) fail(lineNo, 'expected "{" at the end of the story header');
  const story: Story = { id: nextId(), name: readQuoted(line.slice("story".length, -1).trim(), 0, lineNo).value, steps: [] };
  for (index += 1; index < lines.length && lines[index].trim() !== "}"; index += 1) {
    const inner = lines[index].trim();
    if (inner !== "") readStoryLine(story, inner, index + 1);
  }
  if (index >= lines.length) fail(lineNo, 'unclosed story block - missing "}"');
  (doc.stories ??= []).push(story);
  return index;
}

/** Reads the texts of one language, a key and a text on each line; returns the line it ends on. */
export function parseTranslations(doc: DesignDoc, lines: readonly string[], index: number): number {
  const lineNo = index + 1;
  const language = /^translations (\S+) \{$/.exec(lines[index].trim())?.[1];
  if (!language || !LANGUAGE.test(language)) fail(lineNo, "translations expects a language, e.g. translations de {");
  const texts: Record<string, string> = {};
  let end = index + 1;
  for (; lines[end]?.trim() !== "}"; end += 1) {
    if (end >= lines.length) fail(lineNo, 'unclosed translations - missing "}"');
    const entry = lines[end].trim();
    if (entry === "" || entry.startsWith("#")) continue;
    const key = readQuoted(entry, 0, end + 1);
    texts[key.value] = readQuoted(entry.slice(key.end).trim(), 0, end + 1).value;
  }
  doc.i18n = { language: doc.i18n?.language ?? "en", texts: { ...doc.i18n?.texts, [language]: texts } };
  return end;
}
