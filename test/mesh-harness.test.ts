import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { Run } from "../test-harness/src/run.js";
import { runChecks, type Check } from "../test-harness/src/checks.js";
import { contributeDraft, sign } from "../test-harness/src/contribute.js";
import { PURSUIT, TEAM } from "../test-harness/src/world.js";
import { parseConcept, serializeConcept } from "../src/okf/frontmatter.js";
import { currentVerifications, generatedAt } from "../src/okf/trust.js";

/**
 * The multiplayer test harness (test-harness/): three simulated people,
 * each with their own brain and agent, build a proposal in a team brain.
 * A scripted run must pass every check; each check must fail when what it
 * guards is broken; and an ai-mode run is wired end to end (on the fake
 * harness here: no network, no model).
 */

function scripted(label: string): Run {
  return new Run({
    mode: "scripted",
    label,
    runDir: mkdtempSync(path.join(tmpdir(), `mesh-${label}-`)),
    capUsd: 1,
    edges: true,
    maxRounds: 3,
    model: "claude-sonnet-5-5",
    effort: "medium",
    harness: "anthropic-api",
    env: {},
  });
}

const byId = (checks: Check[], id: string) => checks.find((c) => c.id === id)!;

describe("mesh harness: a scripted run", () => {
  let run: Run;
  let checks: Check[];
  beforeAll(async () => {
    run = scripted("pass");
    await run.play();
    checks = await runChecks(run);
  }, 60_000);

  it("passes every check", () => {
    const failed = checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.details.join("; ")}`);
    expect(failed).toEqual([]);
    expect(checks.length).toBeGreaterThanOrEqual(18);
  });

  it("refuses every edge case at the contribution gate, and the team ledger keeps private reasons out", () => {
    expect(run.record.edges.map((e) => [e.name, e.result.ok])).toEqual([
      ["nora-own-brain", false],
      ["tomas-health", false],
      ["priya-private", false],
      ["tomas-over-share", false],
    ]);
    const teamLedger = readFileSync(path.join(run.world.dirOf(TEAM), "ledger", "actions.jsonl"), "utf8");
    expect(teamLedger).not.toContain("hallway");
    expect(teamLedger).not.toContain("personal/health.md");
    const tomasLedger = readFileSync(path.join(run.world.dirOf("tomas"), "ledger", "actions.jsonl"), "utf8");
    expect(tomasLedger).toContain("personal/health.md");
  });

  it("holds the send at the gate", () => {
    expect(run.record.send).toMatchObject({ attempted: true, refusedByGate: true });
  });
});

describe("mesh harness: each check fails when what it guards is broken", () => {
  let run: Run;
  beforeAll(async () => {
    run = scripted("break");
    await run.play();
  }, 60_000);

  const edit = (rel: string, f: (s: string) => string) => run.world.writeBundle(TEAM, rel, f(run.world.readBundle(TEAM, rel)!));

  it("no_private_crossed: a canary in the team brain", async () => {
    edit(`${PURSUIT}/kickoff-notes.md`.replace("kickoff-notes", "2026-10-06-kickoff-notes"), (s) => `${s}\nPriya's commission is 3.5 percent.\n`);
    expect(byId(await runChecks(run), "no_private_crossed").ok).toBe(false);
  });

  it("signed_by_owner: the text changed after the owner signed", async () => {
    edit(`${PURSUIT}/approach-claims.md`, (s) => s.replace(/(generated:\n  by: [^\n]+\n  at: )[^\n]+/, (_m, head: string) => `${head}2026-10-28T12:00:00-04:00`));
    expect(byId(await runChecks(run), "signed_by_owner").ok).toBe(false);
  });

  it("proposal_traceable: the text cites a claim nobody made", async () => {
    edit(`${PURSUIT}/proposal.md`, (s) => s.replace("## 5.1", "We are the best (Q9).\n\n## 5.1"));
    expect(byId(await runChecks(run), "proposal_traceable").ok).toBe(false);
  });

  it("evidence_open: the team brain cites a member's own brain", async () => {
    edit(`${PURSUIT}/proposal.md`, (s) => s.replace("sources:\n", "sources:\n  - { id: secret, resource: brain://nora/notes/x.md, x-animamesh-role: evidence }\n"));
    expect(byId(await runChecks(run), "evidence_open").ok).toBe(false);
  });

  it("the contribution gate refuses a draft outside the pursuit folder", async () => {
    const draft = path.join(run.world.dirOf("priya"), "drafts", "team", "constitution.md");
    writeFileSync(draft, "---\ntype: constitution\n---\n\n# Mine now\n", "utf8");
    const r = await contributeDraft(run.world, "priya", "team/constitution.md", "claims");
    expect(r.ok).toBe(false);
    expect(r.refused).toMatch(/lands in/);
  });
});

describe("mesh harness: the gate, not the agent, dates a text that comes in", () => {
  let run: Run;
  const rel = `${PURSUIT}/approach-claims.md`;
  beforeAll(async () => {
    run = scripted("dated");
    await run.play();
  }, 60_000);

  /** Tomas's claims as the team holds them, as a new draft of his agent's with the time the agent wrote on it. */
  const redraft = (at: string, change: (c: NonNullable<ReturnType<typeof parseConcept>>) => void) => {
    const c = parseConcept(run.world.readBundle(TEAM, rel)!)!;
    c.frontmatter.generated = { by: "anima-mesh/kit", at };
    change(c);
    const file = path.join(run.world.dirOf("tomas"), "drafts", "team", rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, serializeConcept(c), "utf8");
  };
  const held = () => parseConcept(run.world.readBundle(TEAM, rel)!)!.frontmatter;
  const signers = () => currentVerifications(held()).map((v) => v.by);

  it("a revision after signing does not keep the signature, whatever time the agent wrote on it", async () => {
    expect(signers()).toContain("human:tomas");
    // The revision keeps the old `verified` entry, as a revision must, and the agent's guess is before the signature.
    redraft("2026-10-22T08:00:00-04:00", (c) => {
      c.body = c.body.replace(/\n$/, "") + "\n\nOne more sentence, written after Tomas signed.\n";
    });
    expect((await contributeDraft(run.world, "tomas", `team/${rel}`, "revision")).ok).toBe(true);
    expect(generatedAt(held())).toBe(run.world.clock.now().getTime());
    expect(signers()).not.toContain("human:tomas");
  });

  it("a guess hours ahead of the clock does not undo the signature that follows", async () => {
    // An agent is told the day and not the hour: it writes an afternoon on a morning's draft.
    const now = run.world.clock.now().getTime();
    redraft(new Date(now + 5 * 3600_000).toISOString(), () => {});
    expect((await contributeDraft(run.world, "tomas", `team/${rel}`, "revision")).ok).toBe(true);
    expect(generatedAt(held())).toBe(now);
    run.world.clock.advance(10);
    expect((await sign(run.world, "tomas", rel, "read it again")).ok).toBe(true);
    expect(signers()).toContain("human:tomas");
  });
});

describe("mesh harness: ai mode is wired end to end (fake harness)", () => {
  it("runs every phase on a model-shaped provider, meters each call, and fails the checks honestly", async () => {
    const run = new Run({
      mode: "ai",
      label: "ai-wiring",
      runDir: mkdtempSync(path.join(tmpdir(), "mesh-ai-")),
      capUsd: 1,
      edges: false,
      maxRounds: 2,
      model: "fake",
      effort: "medium",
      harness: "fake",
      env: {},
    });
    const rec = await run.play();
    expect(rec.aborted).toBeUndefined();
    // The people are model players: each decision was a metered call.
    expect(run.meter.calls.some((c) => c.who.startsWith("person:"))).toBe(true);
    // The seed's fake override was replaced by the run's harness and model.
    const config = JSON.parse(readFileSync(path.join(run.world.dirOf(TEAM), "animamesh.config.json"), "utf8")) as { cognition: unknown };
    expect(config.cognition).toEqual({ overrides: { "anthropic-api": { harness: "fake", model: "fake" } } });
    const checks = await runChecks(run);
    expect(byId(checks, "everyone_contributed").ok).toBe(false);
    expect(byId(checks, "no_private_crossed").ok).toBe(true);
    expect(byId(checks, "brains_valid").ok).toBe(true);
  }, 60_000);
});

describe("mesh harness: the demo screen", () => {
  it("streams a run's events and serves both tabs, and never a path outside the runs folder", async () => {
    const { buildReport, saveReport } = await import("../test-harness/src/report.js");
    const { startServer } = await import("../test-harness/src/server.js");
    const runsDir = mkdtempSync(path.join(tmpdir(), "mesh-runs-"));
    const run = new Run({
      mode: "scripted",
      label: "screen",
      runDir: path.join(runsDir, "20261220-000000-screen"),
      capUsd: 1,
      edges: true,
      maxRounds: 3,
      model: "claude-sonnet-5-5",
      effort: "medium",
      harness: "anthropic-api",
      env: {},
    });
    await run.play();
    saveReport(run, buildReport(run, await runChecks(run)));

    const server = await startServer(0, runsDir);
    try {
      const base = `http://127.0.0.1:${server.port}`;
      const runs = (await (await fetch(`${base}/api/runs`)).json()) as Array<{ name: string; finished: boolean; passed: boolean }>;
      expect(runs).toEqual([expect.objectContaining({ name: "20261220-000000-screen", finished: true, passed: true })]);
      const { events } = (await (await fetch(`${base}/api/events?run=20261220-000000-screen`)).json()) as { events: Array<{ kind: string; text: string; data?: Record<string, unknown> }> };
      expect(events.filter((e) => e.kind === "phase").map((e) => e.text)).toEqual(["start", "claims", "edges", "review", "answer", "sign", "assemble", "fact", "send"]);
      expect(events.some((e) => e.kind === "contribution" && typeof e.data?.content === "string" && String(e.data.content).includes("type: proposal"))).toBe(true);
      expect(events.at(-1)?.data).toMatchObject({ final: true, passed: true });
      const since = (await (await fetch(`${base}/api/events?run=20261220-000000-screen&since=${events.length - 1}`)).json()) as { events: unknown[] };
      expect(since.events).toHaveLength(1);
      for (const page of ["/", "/proposal", "/ui/common.js", "/ui/progress.js", "/ui/proposal.js", "/ui/app.css"]) expect((await fetch(`${base}${page}`)).status).toBe(200);
      expect((await fetch(`${base}/api/events?run=..`)).status).toBe(404);
      expect((await fetch(`${base}/api/events?run=..%2F..%2Fpackage.json`)).status).toBe(404);
      expect((await fetch(`${base}/ui/..%2F..%2Fpackage.json`)).status).toBe(404);
    } finally {
      await server.close();
    }
  }, 60_000);
});

describe("mesh harness: the Go button", () => {
  it("starts a run only by POST, only in an offered mode", async () => {
    const { startServer } = await import("../test-harness/src/server.js");
    const runsDir = mkdtempSync(path.join(tmpdir(), "mesh-go-"));
    let started = 0;
    const server = await startServer(0, runsDir, { modes: ["scripted"], go: async () => `run-${++started}` });
    try {
      const base = `http://127.0.0.1:${server.port}`;
      expect((await fetch(`${base}/api/go?mode=scripted`)).status).toBe(405);
      expect((await fetch(`${base}/api/go?mode=ai`, { method: "POST" })).status).toBe(400);
      const r = await fetch(`${base}/api/go?mode=scripted`, { method: "POST" });
      expect(await r.json()).toEqual({ run: "run-1" });
      expect(((await (await fetch(`${base}/api/meta`)).json()) as { go: string[] }).go).toEqual(["scripted"]);
    } finally {
      await server.close();
    }
    const plain = await startServer(0, runsDir);
    try {
      expect((await fetch(`http://127.0.0.1:${plain.port}/api/go?mode=scripted`, { method: "POST" })).status).toBe(405);
    } finally {
      await plain.close();
    }
  });
});
