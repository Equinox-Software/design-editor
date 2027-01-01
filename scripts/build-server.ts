import { rm } from "node:fs/promises";
import { prepareAssets } from "./package.ts";

const assets = await prepareAssets();
const outfile = "dist/slate-server";
const proc = Bun.spawn(
  [process.execPath, "build", "serve.ts", "--compile", "--aot", "--minify", `--asset=${assets}`, "--no-compile-autoload-dotenv", "--outfile", outfile],
  { stdout: "inherit", stderr: "inherit" },
);
const code = await proc.exited;
await rm(assets, { recursive: true, force: true });
process.exit(code);
