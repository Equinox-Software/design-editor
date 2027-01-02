// The pages of the documentation.

export interface DocEntry {
  slug: string;
  title: string;
}

/**
 * Resolves a path against the page base. The editor can be served behind a
 * path prefix (e.g. https://host/factory/editor/), where root-absolute URLs
 * would escape the prefix; relative ones follow wherever the page was opened.
 */
export function docsUrl(path: string, base: string = document.baseURI): URL {
  return new URL(path, base);
}

async function readDocs(path: string): Promise<Response> {
  const response = await fetch(docsUrl(path));
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response;
}

export const listDocs = async (): Promise<DocEntry[]> => (await readDocs("api/docs")).json();
export const readDoc = async (slug: string): Promise<string> => (await readDocs(`api/docs/${encodeURIComponent(slug)}`)).text();
