// The files of a codebase, and which of them have been read.

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export class SourceFiles {
  constructor(
    private readonly root: string,
    /** Relative to the codebase. */
    readonly paths: string[],
  ) {}

  /** When each file that was read had last changed. */
  private readonly seen = new Map<string, number>();

  fullPath(path: string): string {
    return join(this.root, path);
  }

  bytes(path: string): Buffer {
    const file = this.fullPath(path);
    this.seen.set(path, statSync(file).mtimeMs);
    return readFileSync(file);
  }

  text(path: string): string {
    return this.bytes(path)
      .toString("utf8")
      .replace(/^\uFEFF/, "");
  }

  async textLater(path: string): Promise<string> {
    const file = this.fullPath(path);
    this.seen.set(path, statSync(file).mtimeMs);
    return Bun.file(file).text();
  }

  /** Whether a file that was read has changed since. */
  isStale(): boolean {
    for (const [path, time] of this.seen) if (statSync(this.fullPath(path), { throwIfNoEntry: false })?.mtimeMs !== time) return true;
    return false;
  }
}
