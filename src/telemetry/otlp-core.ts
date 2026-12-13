import type { LedgerEntry } from "../ledger/ledger.js";

/**
 * OpenTelemetry as files (v3.2.0, docs/telemetry.md). Opt-in, off by
 * default: `telemetry: { traces: "files" }` in the brain's config. No SDK,
 * no network, no new dependency: OTLP/JSON built by hand. Pure and
 * Workers-safe; the Node half (src/telemetry/files.ts) does the disk.
 *
 * A trace file is OTLP JSON Lines: each line is one complete
 * `ExportTraceServiceRequest`, the shape the OpenTelemetry Collector's
 * file exporter writes and its `otlpjsonfile` receiver reads. Lines are
 * only ever appended, so a file follows the ledger's rule.
 *
 * Span and attribute names follow the OpenTelemetry GenAI semantic
 * conventions as checked on 2026-12-12 (now in
 * open-telemetry/semantic-conventions-genai, development status): a run is
 * `invoke_agent <agent>` (`gen_ai.operation.name`, `gen_ai.agent.name`,
 * `gen_ai.request.model`); a session's edit is `execute_tool <tool>`
 * (`gen_ai.tool.name`, `gen_ai.tool.call.id`, `gen_ai.conversation.id`
 * for the session). What the conventions do not name lives under
 * `anima_mesh.*`. A span never records a prompt or file text.
 */

export const TRACE_SUFFIX = ".otlp.jsonl";
const SCOPE = "anima-mesh";
/** OTLP enums, written as integers in OTLP/JSON. */
const SPAN_KIND_INTERNAL = 1;
const STATUS_OK = 1;
const STATUS_ERROR = 2;

export type TraceKind = "run" | "session";

export interface OtlpAttribute {
  key: string;
  value: { stringValue: string } | { intValue: string } | { boolValue: boolean };
}

export interface OtlpSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: OtlpAttribute[];
  status?: { code: number; message?: string };
}

export interface OtlpRequest {
  resourceSpans: Array<{
    resource: { attributes: OtlpAttribute[] };
    scopeSpans: Array<{ scope: { name: string; version?: string }; spans: OtlpSpan[] }>;
  }>;
}

/** A trace file's name: the kind and a portable id (letters, digits, `.`, `_`, `-`). */
export function traceFileName(kind: TraceKind, id: string): string {
  return `${kind}-${portableId(id)}${TRACE_SUFFIX}`;
}

export function portableId(id: string): string {
  return id.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "unnamed";
}

// ── ids: deterministic, so a session's edits share one trace ──────────────

/** FNV-1a 64-bit over the UTF-16 code units of `s`, from `seed`. */
function fnv64(s: string, seed: bigint): bigint {
  let h = seed;
  for (let i = 0; i < s.length; i++) {
    h ^= BigInt(s.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h;
}

const hex64 = (n: bigint) => n.toString(16).padStart(16, "0");

/** A 16-byte trace id (32 hex), never all zeros. */
export function traceIdFor(seed: string): string {
  const id = hex64(fnv64(seed, 0xcbf29ce484222325n)) + hex64(fnv64(seed, 0x84222325cbf29ce4n));
  return /^0+$/.test(id) ? "00000000000000000000000000000001" : id;
}

/** An 8-byte span id (16 hex), never all zeros. */
export function spanIdFor(seed: string): string {
  const id = hex64(fnv64(seed, 0x9e3779b97f4a7c15n));
  return /^0+$/.test(id) ? "0000000000000001" : id;
}

const nanos = (iso: string): string => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "0" : `${BigInt(ms) * 1_000_000n}`;
};

const str = (key: string, v: string): OtlpAttribute => ({ key, value: { stringValue: v } });
const int = (key: string, v: number): OtlpAttribute => ({ key, value: { intValue: String(Math.trunc(v)) } });
const bool = (key: string, v: boolean): OtlpAttribute => ({ key, value: { boolValue: v } });

function request(kind: TraceKind, spans: OtlpSpan[], engineVersion?: string): OtlpRequest {
  return {
    resourceSpans: [
      {
        resource: { attributes: [str("service.name", "anima-mesh"), ...(engineVersion ? [str("service.version", engineVersion)] : []), str("anima_mesh.trace.kind", kind)] },
        scopeSpans: [{ scope: { name: SCOPE, ...(engineVersion ? { version: engineVersion } : {}) }, spans }],
      },
    ],
  };
}

/** The instance-relative file a ledger entry wrote, when it names one. */
function entryPath(e: LedgerEntry): string | null {
  const d = e.detail;
  if (typeof d !== "object" || d === null) return null;
  const p = (d as Record<string, unknown>).path;
  return typeof p === "string" && p.trim() ? p.trim() : null;
}

/**
 * One run's trace, built from its ledger entries: an `invoke_agent <agent>`
 * root span from `run-started` to the last entry, and a zero-length child
 * span per entry in between (the ledger records instants, not durations).
 */
export function runTrace(
  entries: readonly LedgerEntry[],
  runId: string,
  meta: { engineVersion?: string; harness?: string; model?: string; ok?: boolean } = {},
): OtlpRequest | null {
  const mine = entries.filter((e) => e.runId === runId).sort((a, b) => a.ts.localeCompare(b.ts));
  if (!mine.length) return null;
  const traceId = traceIdFor(`run:${runId}`);
  const rootId = spanIdFor(`run:${runId}:root`);
  const agent = mine[0]!.agent;
  const start = mine[0]!.ts;
  const end = mine[mine.length - 1]!.ts;
  const root: OtlpSpan = {
    traceId,
    spanId: rootId,
    name: `invoke_agent ${agent}`,
    kind: SPAN_KIND_INTERNAL,
    startTimeUnixNano: nanos(start),
    endTimeUnixNano: nanos(end),
    attributes: [
      str("gen_ai.operation.name", "invoke_agent"),
      str("gen_ai.agent.name", agent),
      ...(meta.model ? [str("gen_ai.request.model", meta.model)] : []),
      ...(meta.harness ? [str("anima_mesh.harness", meta.harness)] : []),
      str("anima_mesh.run.id", runId),
    ],
    status: { code: meta.ok === false ? STATUS_ERROR : STATUS_OK },
  };
  const children = mine
    .filter((e) => e.action !== "run-started" && e.action !== "run-completed")
    .map((e, i): OtlpSpan => {
      const p = entryPath(e);
      return {
        traceId,
        spanId: spanIdFor(`run:${runId}:${i}:${e.action}:${e.ts}`),
        parentSpanId: rootId,
        name: e.action,
        kind: SPAN_KIND_INTERNAL,
        startTimeUnixNano: nanos(e.ts),
        endTimeUnixNano: nanos(e.ts),
        attributes: [
          str("anima_mesh.ledger.action", e.action),
          str("anima_mesh.ledger.type", e.type),
          ...(e.gated ? [bool("anima_mesh.gated", true)] : []),
          ...(e.approvalId ? [str("anima_mesh.approval.id", e.approvalId)] : []),
          ...(p ? [str("anima_mesh.file.path", p)] : []),
        ],
      };
    });
  const tokens = mine.find((e) => e.action === "run-completed")?.detail;
  const t = typeof tokens === "object" && tokens !== null ? (tokens as Record<string, unknown>).tokens : undefined;
  if (typeof t === "object" && t !== null) {
    const tk = t as Record<string, unknown>;
    if (typeof tk.input === "number") root.attributes.push(int("gen_ai.usage.input_tokens", tk.input));
    if (typeof tk.output === "number") root.attributes.push(int("gen_ai.usage.output_tokens", tk.output));
  }
  return request("run", [root, ...children], meta.engineVersion);
}

/** One session edit as one `execute_tool <tool>` span: session id, tool, file and time, never content. */
export function editSpan(input: {
  sessionId: string;
  tool: string;
  /** Instance-relative path of the file written. */
  file: string;
  at: string;
  toolUseId?: string;
  engineVersion?: string;
}): OtlpRequest {
  const span: OtlpSpan = {
    traceId: traceIdFor(`session:${input.sessionId}`),
    spanId: spanIdFor(`session:${input.sessionId}:${input.toolUseId ?? ""}:${input.file}:${input.at}`),
    name: `execute_tool ${input.tool}`,
    kind: SPAN_KIND_INTERNAL,
    startTimeUnixNano: nanos(input.at),
    endTimeUnixNano: nanos(input.at),
    attributes: [
      str("gen_ai.operation.name", "execute_tool"),
      str("gen_ai.tool.name", input.tool),
      ...(input.toolUseId ? [str("gen_ai.tool.call.id", input.toolUseId)] : []),
      str("gen_ai.conversation.id", input.sessionId),
      str("anima_mesh.file.path", input.file),
    ],
  };
  return request("session", [span], input.engineVersion);
}

// ── reading ────────────────────────────────────────────────────────────────

export interface TraceSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  start: string;
  end: string;
  attributes: Record<string, string | number | boolean>;
  status?: number;
}

const iso = (n: string): string => {
  try {
    return new Date(Number(BigInt(n) / 1_000_000n)).toISOString();
  } catch {
    return "";
  }
};

/** Every span in an OTLP JSON Lines text; unreadable lines are skipped. */
export function parseTraceLines(text: string): TraceSpan[] {
  const out: TraceSpan[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let req: unknown;
    try {
      req = JSON.parse(line);
    } catch {
      continue;
    }
    // Skip anything that is not the shape we write: a bad line or entry
    // costs that line or entry, never the file.
    const obj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
    const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
    if (!obj(req)) continue;
    for (const rs of list(req.resourceSpans)) {
      if (!obj(rs)) continue;
      for (const ss of list(rs.scopeSpans)) {
        if (!obj(ss)) continue;
        for (const s0 of list(ss.spans)) {
          if (!obj(s0) || typeof s0.traceId !== "string" || typeof s0.spanId !== "string" || typeof s0.name !== "string") continue;
          const s = s0 as unknown as OtlpSpan;
          const attributes: TraceSpan["attributes"] = {};
          for (const a of list(s0.attributes)) {
            if (!obj(a) || typeof a.key !== "string" || !obj(a.value)) continue;
            const v = a.value;
            attributes[a.key] = "stringValue" in v ? String(v.stringValue) : "intValue" in v ? Number(v.intValue) : Boolean(v.boolValue);
          }
          out.push({
            traceId: s.traceId,
            spanId: s.spanId,
            ...(s.parentSpanId ? { parentSpanId: s.parentSpanId } : {}),
            name: s.name,
            start: iso(String(s.startTimeUnixNano ?? "0")),
            end: iso(String(s.endTimeUnixNano ?? "0")),
            attributes,
            ...(s.status ? { status: s.status.code } : {}),
          });
        }
      }
    }
  }
  return out;
}

/** `okf trace <id>`: a trace in the terminal, oldest first, children under their parent. */
export function formatTrace(label: string, spans: TraceSpan[]): string {
  if (!spans.length) return `${label}: no spans`;
  const byParent = new Map<string, TraceSpan[]>();
  const ids = new Set(spans.map((s) => s.spanId));
  for (const s of spans) {
    const k = s.parentSpanId && ids.has(s.parentSpanId) ? s.parentSpanId : "";
    byParent.set(k, [...(byParent.get(k) ?? []), s]);
  }
  for (const list of byParent.values()) list.sort((a, b) => a.start.localeCompare(b.start));
  const lines = [`${label}: ${spans.length} span(s), trace ${spans[0]!.traceId}`];
  const walk = (parent: string, depth: number) => {
    for (const s of byParent.get(parent) ?? []) {
      const file = s.attributes["anima_mesh.file.path"];
      const ms = Date.parse(s.end) - Date.parse(s.start);
      lines.push(`${"  ".repeat(depth + 1)}${s.start.slice(0, 19).replace("T", " ")}  ${s.name}${file ? `  ${file}` : ""}${ms > 0 ? `  (${Math.round(ms / 1000)} s)` : ""}`);
      walk(s.spanId, depth + 1);
    }
  };
  walk("", 0);
  return lines.join("\n");
}

export interface WrittenIn {
  kind: TraceKind;
  /** The run id or the session id. */
  id: string;
  at: string;
  /** The tool (session) or the ledger action (run). */
  what: string;
}

/** Which runs and sessions wrote `file` (instance-relative), newest first. */
export function writtenIn(spans: readonly TraceSpan[], file: string): WrittenIn[] {
  const latest = new Map<string, WrittenIn>();
  const runIdOf = new Map(spans.filter((s) => typeof s.attributes["anima_mesh.run.id"] === "string").map((s) => [s.traceId, String(s.attributes["anima_mesh.run.id"])]));
  for (const s of spans) {
    if (s.attributes["anima_mesh.file.path"] !== file) continue;
    const session = s.attributes["gen_ai.conversation.id"];
    const w: WrittenIn =
      typeof session === "string"
        ? { kind: "session", id: session, at: s.start, what: String(s.attributes["gen_ai.tool.name"] ?? s.name) }
        : { kind: "run", id: runIdOf.get(s.traceId) ?? s.traceId, at: s.start, what: s.name };
    const key = `${w.kind}:${w.id}`;
    const had = latest.get(key);
    if (!had || w.at > had.at) latest.set(key, w);
  }
  return [...latest.values()].sort((a, b) => b.at.localeCompare(a.at));
}
