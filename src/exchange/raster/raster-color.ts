// The colors of pictures drawn without a browser.

/** Red, green, blue and alpha, each 0 to 255. */
export type Rgba = [number, number, number, number];

const NAMED_COLORS: Record<string, Rgba> = {
  white: [255, 255, 255, 255],
  black: [0, 0, 0, 255],
  transparent: [0, 0, 0, 0],
  red: [239, 68, 68, 255],
  green: [34, 197, 94, 255],
  blue: [59, 130, 246, 255],
  yellow: [234, 179, 8, 255],
  orange: [249, 115, 22, 255],
  gray: [107, 114, 128, 255],
  grey: [107, 114, 128, 255],
};

const colorCache = new Map<string, Rgba>();

export function parseCssColor(value: string): Rgba {
  const key = value.trim().toLowerCase();
  const cached = colorCache.get(key);
  if (cached) return cached;
  let color: Rgba | null = null;
  if (key === "none" || key === "transparent") color = [0, 0, 0, 0];
  else if (NAMED_COLORS[key]) color = NAMED_COLORS[key];
  else if (/^#[0-9a-f]{3,8}$/.test(key)) {
    const hex = key.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const [r, g, b, a] = [...hex].map((ch) => Number.parseInt(ch + ch, 16));
      color = [r, g, b, hex.length === 4 ? a : 255];
    } else if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) : 255;
      color = [r, g, b, a];
    }
  } else {
    const match = key.match(/^rgba?\(\s*([\d.]+%?)[,\s]+([\d.]+%?)[,\s]+([\d.]+%?)(?:[,\s/]+([\d.]+%?))?\s*\)$/);
    if (match) {
      const channel = (part: string): number => {
        const number = Number.parseFloat(part);
        return part.endsWith("%") ? Math.round((number / 100) * 255) : Math.round(number);
      };
      const alphaPart = match[4];
      let alpha = 255;
      if (alphaPart !== undefined) {
        const number = Number.parseFloat(alphaPart);
        alpha = alphaPart.endsWith("%") ? Math.round((number / 100) * 255) : Math.round(number * 255);
      }
      color = [channel(match[1]), channel(match[2]), channel(match[3]), Math.max(0, Math.min(255, alpha))];
    }
  }
  const result = color ?? [26, 28, 34, 255];
  colorCache.set(key, result);
  return result;
}
