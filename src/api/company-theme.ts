// The theme a company puts next to index.html. A local file cannot fetch it.

/** Null when there is none. */
export async function readCompanyTheme(): Promise<string | null> {
  if (location.protocol === "file:") return null;
  const response = await fetch("./company-theme.json").catch(() => null);
  return response?.ok ? response.text().catch(() => null) : null;
}
