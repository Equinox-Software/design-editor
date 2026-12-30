// Goes into the head of the single file. `scripts/build-static.ts` puts the version in.

import type { Version } from "../core/product/updates.ts";
import { openKeptPage } from "../platform/kept-page.ts";

declare const OWN_VERSION: Version;

if (location.protocol === "file:") openKeptPage(OWN_VERSION);
