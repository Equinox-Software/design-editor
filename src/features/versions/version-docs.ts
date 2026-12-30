// The versions of designs that were read last.

import { readFileAt } from "../../api/projects.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { parseDesign } from "../../core/format/parse.ts";

export interface VersionDocs {
  /** The design as it was in a version; null when it did not exist or cannot be read. */
  at(project: string, path: string, hash: string): Promise<DesignDoc | null>;
  clear(): void;
}

/** Large designs add up; the last few are enough to go on comparing neighbours. */
const KEPT = 6;

export function createVersionDocs(request: typeof fetch): VersionDocs {
  const docs = new Map<string, Promise<DesignDoc | null>>();
  return {
    at(project, path, hash) {
      const key = `${project}\n${path}\n${hash}`;
      const known = docs.get(key);
      if (known) return known;
      const doc = readFileAt(project, hash, path, request)
        .then(parseDesign)
        .catch(() => null);
      docs.set(key, doc);
      if (docs.size > KEPT) docs.delete(docs.keys().next().value!);
      return doc;
    },
    clear: () => docs.clear(),
  };
}
