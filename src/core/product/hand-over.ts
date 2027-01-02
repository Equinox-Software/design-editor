// Files that hand something over to a page from disk: small pages that send
// their content to the page around them. Pure data.

/** The zero byte makes git hosts treat the file as binary, so that browsers save it instead of showing it. */
const HEAD =
  '<!doctype html><meta charset="utf-8"><!--\0--><title>Slate update</title><p>Slate takes this file by itself. You can delete it afterwards.</p><script>parent.postMessage(';
const TAIL = ', "*")</script>\n';

export const handOver = (content: object): string => `${HEAD}${JSON.stringify(content).replaceAll("<", "\\u003c")}${TAIL}`;

/** The content of the file; undefined when it has another form. */
export function handedOver(text: string): unknown {
  if (!text.startsWith(HEAD) || !text.endsWith(TAIL)) return undefined;
  try {
    return JSON.parse(text.slice(HEAD.length, -TAIL.length));
  } catch {
    return undefined;
  }
}
