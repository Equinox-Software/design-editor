// Which programs Slate needs are missing on this machine, and how their installation goes.

import { errorMessage } from "../../src/shared/text.ts";
import type { ToolId, ToolInfo } from "../../src/shared/tools.ts";
import { findTool } from "./find.ts";
import { byHand, installTool, recipeFor } from "./install.ts";

export interface ToolBox {
  find(id: ToolId): string | null;
  offer(id: ToolId): string | null;
  install(id: ToolId): Promise<void>;
}

export const machineTools: ToolBox = { find: (id) => findTool(id), offer: (id) => recipeFor(id)?.offer ?? null, install: (id) => installTool(id) };

export class Installer {
  private readonly running = new Set<ToolId>();
  private readonly errors = new Map<ToolId, string>();

  constructor(private readonly box: ToolBox) {}

  list(): ToolInfo[] {
    return [this.info("git"), this.info("latex")];
  }

  /** Begins what is not there yet and does not wait for it; `list` tells how it goes. */
  start(id: ToolId): void {
    if (!this.running.has(id) && !this.box.find(id)) void this.install(id);
  }

  private info(id: ToolId): ToolInfo {
    return {
      id,
      state: this.running.has(id) ? "installing" : this.box.find(id) ? "ready" : "missing",
      offer: this.box.offer(id),
      byHand: byHand(id),
      error: this.errors.get(id),
    };
  }

  private async install(id: ToolId): Promise<void> {
    this.running.add(id);
    this.errors.delete(id);
    try {
      await this.box.install(id);
    } catch (error) {
      this.errors.set(id, errorMessage(error));
    } finally {
      this.running.delete(id);
    }
  }
}
