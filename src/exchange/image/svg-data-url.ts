// SVG sources as data URLs and back.

function svgBase64(source: string): string {
  const bytes = new TextEncoder().encode(source);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
}

export function svgDataUrl(source: string): string {
  return `data:image/svg+xml;base64,${svgBase64(source)}`;
}

/** Reads an embedded SVG data URL back into its source. */
export function decodeSvgDataUrl(url: string): string | null {
  const match = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!match) return null;
  try {
    const binary = globalThis.atob(match[1]);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}
