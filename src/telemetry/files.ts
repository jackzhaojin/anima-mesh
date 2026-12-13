import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import * as path from "node:path";
import type { InstanceConfig } from "../instance/config-core.js";
import { writeFileAtomic } from "../instance/atomic.js";
import { FsInstanceStore } from "../instance/store-fs.js";
import { loadInstance } from "../instance/config.js";
import { engineVersion } from "../local/skills.js";
import { editSpan, parseTraceLines, runTrace, TRACE_SUFFIX, traceFileName, type TraceKind, type TraceSpan } from "./otlp-core.js";

/**
 * The disk half of telemetry (v3.2.0, docs/telemetry.md). Node only. Trace
 * files live in `traces/` next to the ledger (`<ledger folder>/traces/`),
 * one file per run and one per Claude Code session, each OTLP JSON Lines
 * and only ever appended to (a run's file is written once). Nothing is
 * sent anywhere.
 */

export function telemetryOn(config: InstanceConfig): boolean {
  return config.telemetry?.traces === "files";
}

export function tracesDir(instanceRoot: string, config: InstanceConfig): string {
  return path.join(instanceRoot, path.dirname(config.ledger), "traces");
}

/** After a run: its spans from the ledger, to `traces/run-<id>.otlp.jsonl`. Off unless the config says files. */
export async function writeRunTraces(
  store: unknown,
  runs: ReadonlyArray<{ runId: string; harness?: string; model?: string; ok?: boolean }>,
): Promise<string[]> {
  if (!(store instanceof FsInstanceStore) || !runs.length) return [];
  const instance = loadInstance(store.root);
  if (!telemetryOn(instance.config)) return [];
  const entries = await store.readLedger();
  const dir = tracesDir(store.root, instance.config);
  const written: string[] = [];
  for (const r of runs) {
    const req = runTrace(entries, r.runId, { engineVersion: engineVersion(), ...(r.harness ? { harness: r.harness } : {}), ...(r.model ? { model: r.model } : {}), ...(r.ok !== undefined ? { ok: r.ok } : {}) });
    if (!req) continue;
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, traceFileName("run", r.runId));
    writeFileAtomic(file, `${JSON.stringify(req)}\n`);
    written.push(file);
  }
  return written;
}

/** The edit hook's span: one line appended to the session's file. Throws on failure; the hook swallows it. */
export function appendEditSpan(
  instanceRoot: string,
  config: InstanceConfig,
  input: { sessionId: string; tool: string; fileAbs: string; toolUseId?: string; at?: string },
): string | null {
  if (!telemetryOn(config)) return null;
  const dir = tracesDir(instanceRoot, config);
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, traceFileName("session", input.sessionId));
  const rel = path.relative(instanceRoot, input.fileAbs).split(path.sep).join("/");
  const req = editSpan({
    sessionId: input.sessionId,
    tool: input.tool,
    file: rel,
    at: input.at ?? new Date().toISOString(),
    ...(input.toolUseId ? { toolUseId: input.toolUseId } : {}),
    engineVersion: engineVersion(),
  });
  appendFileSync(file, `${JSON.stringify(req)}\n`, "utf8");
  return file;
}

export interface TraceFile {
  kind: TraceKind;
  /** The id as written in the file name. */
  id: string;
  file: string;
}

export function listTraceFiles(instanceRoot: string, config: InstanceConfig): TraceFile[] {
  const dir = tracesDir(instanceRoot, config);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(TRACE_SUFFIX) && /^(run|session)-/.test(f))
    .map((f) => ({ kind: f.startsWith("run-") ? ("run" as const) : ("session" as const), id: f.slice(f.indexOf("-") + 1, -TRACE_SUFFIX.length), file: path.join(dir, f) }));
}

export function readTraceFile(file: string): TraceSpan[] {
  return parseTraceLines(readFileSync(file, "utf8"));
}

/** Every span in every trace file of the brain (for `okf lineage`). */
export function readAllSpans(instanceRoot: string, config: InstanceConfig): TraceSpan[] {
  return listTraceFiles(instanceRoot, config).flatMap((t) => {
    try {
      return readTraceFile(t.file);
    } catch {
      return [];
    }
  });
}
