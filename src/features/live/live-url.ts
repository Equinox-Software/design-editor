// The address of the page in the Live tab.

import { safeLocalStorage } from "../../platform/design-storage.ts";

const LIVE_URL_KEY = "slate.live.url";

export function storedLiveUrl(): string | null {
  try {
    return safeLocalStorage()?.getItem(LIVE_URL_KEY) ?? null;
  } catch {
    return null;
  }
}

export function rememberLiveUrl(url: string): void {
  try {
    safeLocalStorage()?.setItem(LIVE_URL_KEY, url);
  } catch {
    // Storage may be full or unavailable; the Live tab still opens the URL.
  }
}

/** Accepts "localhost:5173" as well as full URLs; only http(s) makes sense. */
export function normalizeLiveUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : raw.startsWith("//") ? `http:${raw}` : `http://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}
