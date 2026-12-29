#!/usr/bin/env bun
import { runCli } from "./cli/cli.ts";

process.exitCode = await runCli(process.argv.slice(2));
