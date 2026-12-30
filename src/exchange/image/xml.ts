// Reads SVG markup into a tree of elements.

export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: Array<XmlNode | string>;
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1].toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    const map: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
    return map[name.toLowerCase()] ?? whole;
  });
}

export function parseAttributes(text: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([A-Za-z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  for (const match of text.matchAll(pattern)) {
    attrs[match[1]] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

/** A forgiving XML reader for SVG markup. */
export function parseXml(source: string): XmlNode | null {
  const cleaned = source
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_all, text: string) => text.replace(/</g, "&lt;").replace(/>/g, "&gt;"));
  const root: XmlNode = { tag: "#root", attrs: {}, children: [] };
  const stack: XmlNode[] = [root];
  const tagPattern = /<(\/?)([A-Za-z_][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  let consumed = 0;
  for (const match of cleaned.matchAll(tagPattern)) {
    consumed = match.index + match[0].length;
    const [, closing, tag, attrText, selfClosing, text] = match;
    if (text !== undefined) {
      if (text.trim()) stack.at(-1)!.children.push(decodeEntities(text));
      continue;
    }
    if (!tag) continue;
    if (closing) {
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tag === tag) {
          stack.length = index;
          break;
        }
      }
      continue;
    }
    const node: XmlNode = { tag, attrs: parseAttributes(attrText ?? ""), children: [] };
    stack.at(-1)!.children.push(node);
    if (!selfClosing) stack.push(node);
  }
  if (consumed < cleaned.trimEnd().length && root.children.length === 0) return null;
  const svg = root.children.find((child): child is XmlNode => typeof child !== "string" && child.tag.toLowerCase() === "svg");
  return svg ?? null;
}

export function styleMap(attrs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const declaration of (attrs.style ?? "").split(";")) {
    const colon = declaration.indexOf(":");
    if (colon < 0) continue;
    out[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim();
  }
  return out;
}

export function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]!);
}
