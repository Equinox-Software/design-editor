// Requests to the server the editor was loaded from. Paths are relative to the
// page, so the editor also works behind a path prefix.

/** The file on the server is not the one a save was based on. */
export class SaveConflict extends Error {}

export async function apiRequest<T>(request: typeof fetch, path: string, init?: RequestInit): Promise<T> {
  return readResponse<T>(await request(path, init));
}

export const sendJson = (method: "POST" | "PUT", body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export async function readResponse<T>(response: Response): Promise<T> {
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`.trim();
    if (type.includes("application/json")) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (body?.error) message = body.error;
    }
    if (response.status === 409) throw new SaveConflict(message);
    throw new Error(message);
  }
  return (type.includes("application/json") ? await response.json() : await response.text()) as T;
}
