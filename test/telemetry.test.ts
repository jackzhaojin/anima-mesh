import { describe, it, expect, afterEach, vi } from "vitest";
import { rm, writeFile, mkdir } from "node:fs/promises";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { makeTree, concept } from "./helpers.js";
import { runAgent } from "../src/harness/run.js";
import { FakeProvider } from "../src/providers/fake.js";
import { runEditHook } from "../src/okf/edit-hook.js";
import { main } from "../src/cli.js";
import { editSpan, parseTraceLines, runTrace, spanIdFor, traceIdFor, writtenIn } from "../src/telemetry/otlp-core.js";

/**
 * OpenTelemetry as files (v3.2, spec section 4; 02, R15, R37): off unless
 * the config says `telemetry: { traces: "files" }`; OTLP JSON Lines in
 * `traces/` next to the ledger; a session edit is one span with the session
 * id, tool, file and time, never content; a telemetry failure never changes
 * what the edit hook says; nothing goes over the network.
 */

const roots: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  while (roots.length) await rm(roots.pop()!, { recursive: true, force: true });
});

async function makeInstance(config: Record<string, unknown> = {}, extra: Record<string, string> = {}) {
  const root = await makeTree({
    "animamesh.config.json": JSON.stringify({ bundle: "bundle", ...config }, null, 2),
    "bundle/index.md": concept("index", {}, "# Index\n"),
    "bundle/log.md": concept("log", {}, "# Log\n"),
    "bundle/constitution.md": concept("constitution", { immutable: true }, "# Constitution\n"),
    "bundle/agents/scout.md": concept("agent", { name: "scout", title: "Scout", level: "L1", model: "test-model", harness: "fake" }, "Report what needs the principal today."),
    "bundle/facts/rate.md": concept("fact", { title: "Rate", date: "2026-12-01" }, "# Rate\n\nThe day rate is RATE-BODY-TEXT.\n"),
    ...extra,
  });
  roots.push(root);
  return root;
}
const ON = { telemetry: { traces: "files" } };
const traces = (root: string) => path.join(root, "ledger", "traces");
const hookEvent = (root: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ session_id: "sess-42", tool_name: "Edit", tool_use_id: "toolu_01", hook_event_name: "PostToolUse", cwd: root, tool_input: { file_path: path.join(root, "bundle/facts/rate.md") }, ...extra });
async function hook(stdin: string) {
  const err: string[] = [];
  const code = await runEditHook(stdin, { error: (s) => err.push(s) }, { engineVersion: "9.9.9" });
  return { code, err: err.join("\n") };
}

describe("telemetry off (the default)", () => {
  it("writes nothing for a run or an edit", async () => {
    const root = await makeInstance();
    await runAgent({ instanceRoot: root, agentName: "scout", provider: new FakeProvider(() => ({ text: "ok" })), runId: "run-off" });
    expect(await hook(hookEvent(root))).toEqual({ code: 0, err: "" });
    expect(existsSync(traces(root))).toBe(false);
  });
});

describe("telemetry on: OTLP JSON Lines next to the ledger", () => {
  it("a run writes its spans, built from the ledger: invoke_agent with a child per action", async () => {
    const root = await makeInstance(ON);
    await runAgent({ instanceRoot: root, agentName: "scout", provider: new FakeProvider(() => ({ text: "## Brief\n\nok" })), runId: "run-on" });
    const file = path.join(traces(root), "run-run-on.otlp.jsonl");
    const lines = readFileSync(file, "utf8").trim().split("\n");
    expect(lines).toHaveLength(1);
    const req = JSON.parse(lines[0]!);
    const spans = req.resourceSpans[0].scopeSpans[0].spans;
    const root_ = spans.find((s: { name: string }) => s.name === "invoke_agent scout");
    expect(root_.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(root_.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(root_.kind).toBe(1);
    expect(root_.attributes).toContainEqual({ key: "gen_ai.operation.name", value: { stringValue: "invoke_agent" } });
    expect(root_.attributes).toContainEqual({ key: "gen_ai.request.model", value: { stringValue: "test-model" } });
    const report = spans.find((s: { name: string }) => s.name === "report-written");
    expect(report.parentSpanId).toBe(root_.spanId);
    expect(report.attributes.find((a: { key: string }) => a.key === "anima_mesh.file.path").value.stringValue).toMatch(/^reports\//);
    expect(BigInt(root_.endTimeUnixNano) >= BigInt(root_.startTimeUnixNano)).toBe(true);
  });

  it("an edit appends one execute_tool span: session, tool, file, time, never the file's text", async () => {
    const root = await makeInstance(ON);
    expect(await hook(hookEvent(root))).toEqual({ code: 0, err: "" });
    expect(await hook(hookEvent(root, { tool_name: "Write", tool_use_id: "toolu_02" }))).toEqual({ code: 0, err: "" });
    const file = path.join(traces(root), "session-sess-42.otlp.jsonl");
    const text = readFileSync(file, "utf8");
    expect(text).not.toContain("RATE-BODY-TEXT"); // the fact's content never lands in a span
    const spans = parseTraceLines(text);
    expect(spans.map((s) => s.name)).toEqual(["execute_tool Edit", "execute_tool Write"]);
    expect(new Set(spans.map((s) => s.traceId)).size).toBe(1); // one session, one trace
    expect(spans[0]!.attributes).toMatchObject({
      "gen_ai.operation.name": "execute_tool",
      "gen_ai.tool.name": "Edit",
      "gen_ai.tool.call.id": "toolu_01",
      "gen_ai.conversation.id": "sess-42",
      "anima_mesh.file.path": "bundle/facts/rate.md",
    });
  });

  it("a telemetry failure never blocks an edit or changes what the check says", async () => {
    const bad = concept("fact", { title: "Undated" }, "# Undated\n"); // trips a warning, so the hook has something to say
    const offRoot = await makeInstance({}, { "bundle/facts/rate.md": bad });
    const onRoot = await makeInstance(ON, { "bundle/facts/rate.md": bad });
    // traces/ cannot be created: a file sits where the folder would go
    await mkdir(path.join(onRoot, "ledger"), { recursive: true });
    await writeFile(path.join(onRoot, "ledger", "traces"), "not a folder\n");
    const off = await hook(hookEvent(offRoot));
    const on = await hook(hookEvent(onRoot));
    expect(on.code).toBe(off.code);
    expect(on.err).toBe(off.err);
  });

  it("makes no network call (local mode included)", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("no network");
    });
    vi.stubGlobal("fetch", fetchSpy);
    const root = await makeInstance({ ...ON, mode: "local" });
    await runAgent({ instanceRoot: root, agentName: "scout", provider: new FakeProvider(() => ({ text: "ok" })), runId: "run-local" });
    await hook(hookEvent(root));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(readdirSync(traces(root)).sort()).toEqual(["run-run-local.otlp.jsonl", "session-sess-42.otlp.jsonl"]);
  });
});

describe("okf trace and okf lineage read the files", () => {
  it("okf trace prints a session's tool calls; okf lineage says which session and run wrote a concept", async () => {
    const root = await makeInstance(ON);
    await hook(hookEvent(root));
    // a run that wrote the same concept (a focus update writes a bundle file)
    const ledgerFile = path.join(root, "ledger", "actions.jsonl");
    await mkdir(path.dirname(ledgerFile), { recursive: true });
    const lines = [
      { ts: "2026-12-12T09:00:00.000Z", runId: "dir-7", agent: "scout", action: "run-started", type: "report" },
      { ts: "2026-12-12T09:00:05.000Z", runId: "dir-7", agent: "scout", action: "focus-updated", type: "focus-update", detail: { path: "bundle/facts/rate.md" } },
      { ts: "2026-12-12T09:00:06.000Z", runId: "dir-7", agent: "scout", action: "run-completed", type: "report" },
    ];
    await writeFile(ledgerFile, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    const { writeRunTraces } = await import("../src/telemetry/files.js");
    const { FsInstanceStore } = await import("../src/instance/store-fs.js");
    await writeRunTraces(new FsInstanceStore(root), [{ runId: "dir-7" }]);

    const out: string[] = [];
    const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
    expect(await main(["okf", "trace", "sess-42", "--instance", root], io)).toBe(0);
    expect(out.join("\n")).toMatch(/session sess-42: 1 span\(s\)[\s\S]*execute_tool Edit {2}bundle\/facts\/rate\.md/);
    out.length = 0;
    expect(await main(["okf", "trace", "dir-7", "--instance", root], io)).toBe(0);
    expect(out.join("\n")).toMatch(/invoke_agent scout[\s\S]*focus-updated {2}bundle\/facts\/rate\.md/);
    out.length = 0;
    expect(await main(["okf", "lineage", "facts/rate.md", "--instance", root], io)).toBe(0);
    const text = out.join("\n");
    expect(text).toMatch(/written in:/);
    expect(text).toMatch(/session sess-42 \(Edit\)/);
    expect(text).toMatch(/run dir-7 \(focus-updated\)/);
    out.length = 0;
    expect(await main(["okf", "trace", "nope", "--instance", root], io)).toBe(2);
  });
});

describe("okf trace ids and damaged files", () => {
  it("an exact id wins over longer ids it prefixes; a damaged line costs that line, not the file", async () => {
    const root = await makeInstance(ON);
    const dir = traces(root);
    await mkdir(dir, { recursive: true });
    const one = (sessionId: string) => JSON.stringify(editSpan({ sessionId, tool: "Edit", file: "bundle/x.md", at: "2026-12-01T10:00:00.000Z" }));
    await writeFile(path.join(dir, "session-beat-1.otlp.jsonl"), `null\n{"resourceSpans":[null]}\n{"resourceSpans":[{"scopeSpans":[{"spans":[{"traceId":"a","spanId":"b","name":"x","attributes":[{"key":"k","value":null}]}]}]}]}\n${one("beat-1")}\n`);
    await writeFile(path.join(dir, "session-beat-10.otlp.jsonl"), `${one("beat-10")}\n`);
    const out: string[] = [];
    const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
    expect(await main(["okf", "trace", "beat-1", "--instance", root], io)).toBe(0);
    expect(out.join("\n")).toMatch(/session beat-1: 2 span\(s\)/);
  });
});

describe("the OTLP shapes (pure)", () => {
  it("ids are deterministic, sized, and never all zeros", () => {
    expect(traceIdFor("x")).toBe(traceIdFor("x"));
    expect(traceIdFor("x")).not.toBe(traceIdFor("y"));
    expect(traceIdFor("x")).toMatch(/^[0-9a-f]{32}$/);
    expect(spanIdFor("x")).toMatch(/^[0-9a-f]{16}$/);
  });

  it("a run with no ledger entries has no trace; writtenIn keeps the latest per session", () => {
    expect(runTrace([], "none")).toBeNull();
    const a = parseTraceLines(JSON.stringify(editSpan({ sessionId: "s", tool: "Edit", file: "bundle/x.md", at: "2026-12-01T10:00:00.000Z" })));
    const b = parseTraceLines(JSON.stringify(editSpan({ sessionId: "s", tool: "Write", file: "bundle/x.md", at: "2026-12-02T10:00:00.000Z" })));
    expect(writtenIn([...a, ...b], "bundle/x.md")).toEqual([{ kind: "session", id: "s", at: "2026-12-02T10:00:00.000Z", what: "Write" }]);
  });
});
