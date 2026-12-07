#!/usr/bin/env node
import * as path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runEditHook } from "./okf/edit-hook.js";

/**
 * The OKF edit check's entry point (v3.1.0), the file `okf hook install`
 * writes into a brain's `.claude/settings.local.json`. Claude Code runs it
 * after the Edit and Write tools with the hook event on stdin; see
 * src/okf/edit-hook.ts for what it checks and its exit codes.
 *
 * A file of its own, not a `cli.ts` command: it loads only what the check
 * needs, and an older engine checkout (which lacks this file) fails with a
 * plain non-blocking error instead of answering every edit with usage text.
 */
const engineDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function engineVersion(): string | undefined {
  try {
    return (JSON.parse(readFileSync(path.join(engineDir, "package.json"), "utf8")) as { version?: string }).version;
  } catch {
    return undefined;
  }
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  return Buffer.concat(chunks).toString("utf8");
}

readStdin()
  .then((text) =>
    runEditHook(text, { error: (s) => process.stderr.write(`${s}\n`) }, {
      engineVersion: engineVersion(),
      docsPath: path.join(engineDir, "docs", "okf-v0.3.md"),
    }),
  )
  .then(
    // exitCode, not exit(): the process ends once stderr has drained.
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      process.stderr.write(`anima-mesh OKF check failed: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    },
  );
