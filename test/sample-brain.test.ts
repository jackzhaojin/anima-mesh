import { describe, it, expect, afterEach } from "vitest";
import { cpSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { getConcept } from "../src/okf/bundle-core.js";
import { checkConformance } from "../src/okf/conformance.js";
import { isMarked32 } from "../src/okf/facts.js";
import { flaggedReport, lineageIndex, upstream } from "../src/okf/lineage.js";
import { dreamCheck } from "../src/okf/dream.js";
import { claimTiers, credit } from "../src/okf/claims.js";
import { actorIssues } from "../src/brains/core.js";
import { loadInstance } from "../src/instance/config.js";
import { listTraceFiles, readAllSpans } from "../src/telemetry/files.js";
import { writtenIn } from "../src/telemetry/otlp-core.js";

/**
 * The sample brain (docs/sample-brain, all fictional) shows every v3.2
 * example the docs point at (02, R30): members with aliases, dated sources
 * of truth, a fact changed in place with its flagged claim and the ripple,
 * a dreamed workspace, an output with all three claim tiers and a
 * confirmed inference, an `okf credit` table with two people and two
 * agents, and a trace. It must stay at 0 errors and 0 warnings (R38).
 */

const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../docs/sample-brain");
const W = "crm/engagements/2026-harborlight-content-audit/";
const temps: string[] = [];
afterEach(() => {
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true });
});
const bundle = () => loadBundle(path.join(SAMPLE, "bundle"));

async function validate(target: string, profile?: string): Promise<string> {
  const out: string[] = [];
  const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
  await main(["validate", target, ...(profile ? ["--profile", profile] : [])], io);
  return out.join("\n");
}

describe("the sample brain shows v3.2 (02, R30)", () => {
  it("validates with 0 errors and 0 warnings under both profiles", async () => {
    expect(await validate(SAMPLE)).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    expect(await validate(path.join(SAMPLE, "bundle"), "okf")).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
  });

  it("carries the 3.2 marker, and every source of truth is dated", async () => {
    const b = await bundle();
    expect(isMarked32(b)).toBe(true);
    const issues = checkConformance(b, "animamesh").issues;
    expect(issues.filter((i) => i.rule === "animamesh/undated-truth" || i.rule === "animamesh/edge-as-of")).toEqual([]);
  });

  it("members with aliases and agents by pattern: no actor warning, and a stranger would get one", async () => {
    const b = await bundle();
    const { config } = loadInstance(SAMPLE);
    expect(config.identity?.members?.find((m) => m.id === "casey")?.aliases).toContain("casey-l");
    expect(actorIssues(b, config)).toEqual([]);
    const stranger = { ...config, identity: { ...config.identity!, members: config.identity!.members!.filter((m) => m.id !== "dana") } };
    expect(actorIssues(b, stranger).map((i) => i.message).join("\n")).toMatch(/human:dana, who is not a member/);
  });

  it("a fact changed in place: the claim on its old value is flagged, and the draft built on it is listed", async () => {
    const b = await bundle();
    const report = flaggedReport(b);
    const claims = report.flagged.find((f) => f.path === `${W}2026-07-29-audit-claims.md`)!;
    const edge = claims.edges.find((e) => e.target === "facts/advisory-day-rate.md")!;
    expect(edge.factChanged).toEqual({ citedAsOf: "2026-07-01", currentAsOf: "2026-08-15", was: "The advisory day rate is 1,200." });
    expect(report.builtOn.map((x) => x.path)).toContain(`${W}2026-07-30-follow-up-draft.md`);
  });

  it("a dreamed workspace: undoing the dream and checking it again passes okf dream check", async () => {
    const after = await bundle();
    // the before state, in a temp copy: no page, no log entry, the notes live
    const dir = mkdtempSync(path.join(tmpdir(), "sample-dream-"));
    temps.push(dir);
    cpSync(path.join(SAMPLE, "bundle"), dir, { recursive: true });
    unlinkSync(path.join(dir, W, "audit-prep.md"));
    const log = readFileSync(path.join(dir, "log.md"), "utf8");
    const start = log.indexOf("### Dream: Harborlight audit prep");
    const end = log.indexOf("### ", start + 4);
    writeFileSync(path.join(dir, "log.md"), log.slice(0, start) + log.slice(end));
    const notes = after.concepts.filter((c) => c.relPath.startsWith(W) && c.relPath.includes("-prep-")).map((c) => c.relPath);
    expect(notes).toHaveLength(4);
    for (const n of notes) {
      const raw = readFileSync(path.join(dir, n), "utf8");
      writeFileSync(path.join(dir, n), raw.replace("status: deprecated\nsuperseded_by: audit-prep.md\n", ""));
    }
    const before = await loadBundle(dir);
    const r = dreamCheck(before, after);
    expect(r.rules.filter((x) => x.fails.length)).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.pages).toEqual([`${W}audit-prep.md`]);
    expect(r.absorbed).toEqual(notes.sort());
    // lineage follows the successor: the agenda's edge reads the page, and a retired note's reader is told where it went
    const scan = getConcept(after, `${W}2026-07-27-prep-vertical-scan.md`)!;
    expect(scan.frontmatter.status).toBe("deprecated");
  });

  it("an output with all three tiers, and an inference a person confirmed", async () => {
    const b = await bundle();
    const t = claimTiers(b, `${W}2026-08-20-readout-agenda-draft.md`)!;
    expect(new Set(t.map((x) => x.tier))).toEqual(new Set(["stated", "sourced", "inferred"]));
    expect(t.find((x) => x.tier === "inferred")!.confirmedBy).toEqual(["human:casey"]);
  });

  it("okf credit: two people and two agents", async () => {
    const rows = credit(await bundle(), `${W}2026-08-20-readout-agenda-draft.md`)!;
    expect(rows.filter((r) => r.kind === "person").map((r) => r.actor).sort()).toEqual(["human:casey", "human:dana"]);
    expect(rows.filter((r) => r.kind === "agent").map((r) => r.actor).sort()).toEqual(["claude-code/claude-opus-5-5", "codex/gpt-6"]);
  });

  it("a trace: the session that wrote the agenda, and the July runs", async () => {
    const { config } = loadInstance(SAMPLE);
    const files = listTraceFiles(SAMPLE, config);
    expect(files.filter((f) => f.kind === "run")).toHaveLength(3);
    expect(files.filter((f) => f.kind === "session")).toHaveLength(1);
    const w = writtenIn(readAllSpans(SAMPLE, config), `bundle/${W}2026-08-20-readout-agenda-draft.md`);
    expect(w).toEqual([expect.objectContaining({ kind: "session", id: "5f0c2a7e-8b41-4d93-a6c2-1e9d7b3f0a58", what: "Edit" })]);
    // the agenda cites the dreamed page as evidence; that edge is not flagged
    const b = await bundle();
    const agenda = getConcept(b, `${W}2026-08-20-readout-agenda-draft.md`)!;
    expect(upstream(b, agenda, lineageIndex(b)).find((e) => e.target === `${W}audit-prep.md`)!.upstreamChanged).toBe(false);
  });
});
