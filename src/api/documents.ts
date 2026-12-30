// PDF documents, which LaTeX on the editor's server typesets.

/** Whether this server can typeset: `engine` names its LaTeX, `error` says why it cannot be asked. */
export interface Typesetter {
  isServer: boolean;
  engine?: string | null;
  error?: string;
}

export async function findTypesetter(): Promise<Typesetter> {
  const response = await fetch("/api/document").catch(() => null);
  if (!response?.headers.get("content-type")?.includes("json")) return { isServer: false };
  return { isServer: true, ...((await response.json()) as Omit<Typesetter, "isServer">) };
}

export interface TypesetDocument {
  data: Blob;
  /** Characters that none of the fonts has. */
  missing: string;
}

export async function typesetDocument(body: FormData, signal: AbortSignal): Promise<TypesetDocument> {
  const response = await fetch("/api/document", { method: "POST", body, signal });
  if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
  return { data: await response.blob(), missing: decodeURIComponent(response.headers.get("x-slate-missing") ?? "") };
}
