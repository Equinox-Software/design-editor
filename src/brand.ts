// The Slate mark for UI images. Single-file builds inline it as a data URL in
// the favicon link, so reading the link keeps the header, settings, projects
// and empty inspector working from one HTML file.

export function brandMarkSrc(): string {
  if (typeof document === "undefined") return "./favicon.svg";
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  return icon?.href || "./favicon.svg";
}
