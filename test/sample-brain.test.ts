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
import { claimSectionsOf, claimTiers, credit } from "../src/okf/claims.js";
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
 *
 * v3.2.3 adds a second sample next to it (docs/sample-brain-person, the
 * founder's own brain) and a live link between the two, so the docs can
 * show lineage across brains with nothing private in it.
 */

const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../docs/sample-brain");
const PERSON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../docs/sample-brain-person");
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

describe("the sample pair: a person's brain linked to the sample company (v3.2.3)", () => {
  async function cli(...args: string[]): Promise<{ code: number; out: string }> {
    const out: string[] = [];
    const code = await main(args, { log: (x: string) => out.push(x), error: (x: string) => out.push(x) });
    return { code, out: out.join("\n") };
  }

  it("the person's brain validates clean too, under both profiles", async () => {
    expect(await validate(PERSON)).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    expect(await validate(path.join(PERSON, "bundle"), "okf")).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
  });

  it("the link is live from both sides, and each brain shows exactly what it shares", async () => {
    const person = (await cli("brains", "--instance", PERSON)).out;
    expect(person).toContain("mutual: ✓ copperline declares itself has-member this brain");
    expect(person).toMatch(/copperline → casey: 4 of \d+ concept\(s\) \+ latest brief/);
    expect(person).toMatch(/casey → copperline: 1 of \d+ concept\(s\)\n\s+professional\/2026\/2026-08-04-riverbend-makers-night\.md/);
    expect(person).not.toMatch(/finance\/2026-income-plan\.md/);
    expect(person).toContain("0 unresolvable from here");
    expect(person).not.toContain("Issues (");
    const org = (await cli("brains", "--instance", SAMPLE)).out;
    expect(org).toContain("Members: casey (owner), dana (approver)");
    expect(org).toContain("mutual: ✓ casey declares itself member-of this brain");
    expect(org).not.toContain("Issues (");
  });

  it("person to company: the income plan is flagged when the company's rate changes, with the old value", async () => {
    const one = await cli("okf", "lineage", "finance/2026-income-plan.md", "--instance", PERSON, "--strict");
    expect(one.code).toBe(1);
    expect(one.out).toContain(
      '<- evidence: brain://copperline/facts/advisory-day-rate.md  [upstream changed since; fact changed since cited: as of 2026-07-01, now 2026-08-15; was "The advisory day rate is 1,200."; shared by copperline]',
    );
    const all = await cli("okf", "lineage", "--flagged", "--instance", PERSON);
    expect(all.out).toMatch(/^1 flagged edge\(s\) in 1 concept\(s\); 1 built on them; .*; 3 edge\(s\) into linked brains: 3 followed, 0 ended at the border$/m);
  });

  it("a personal decision rests on a company fact: followed up the link, quiet, and listed under the plan that is still flagged", async () => {
    const d = "decisions/2026/2026-08-20-seven-advisory-days.md";
    const one = await cli("okf", "lineage", d, "--instance", PERSON, "--strict");
    expect(one.code).toBe(0);
    expect(one.out).toContain("<- evidence: brain://copperline/facts/advisory-day-rate.md  [shared by copperline]");
    const all = await cli("okf", "lineage", "--flagged", "--instance", PERSON);
    expect(all.out).toContain(`built on flagged concepts:\n  ${d} <- finance/2026-income-plan.md`);
    // marked finance and unshared: the company is handed neither file
    expect((await cli("brains", "--instance", SAMPLE)).out).not.toMatch(/decisions\/2026\/2026-08-20|income-plan/);
  });

  it("claims as sections (v3.2.4): both claims files are whole, and each output names the claims it took", async () => {
    const plan = await cli("okf", "claims", "plan", "--instance", SAMPLE);
    expect(plan.out).toContain(`sections   ${W}2026-07-29-audit-claims.md: 5 claim(s), all complete`);
    expect(plan.out).toContain("sections   crm/proof-points.md: 2 claim(s), all complete");
    expect(plan.out).not.toContain("name no claims");
    const tiers = claimTiers(await bundle(), `${W}2026-07-29-audit-claims.md`)!;
    expect(tiers.map((t) => t.claim.id)).toEqual(["H1", "H2", "H3", "H4", "H5"]);
    // the follow-up took H1 to H4; H5 (the price) is true and unused
    expect(tiers.map((t) => t.usedBy!.length)).toEqual([1, 1, 1, 1, 0]);
    const draft = await cli("okf", "lineage", `${W}2026-07-30-follow-up-draft.md`, "--instance", SAMPLE);
    expect(draft.out).toContain(`<- evidence: ${W}2026-07-29-audit-claims.md  [claims H1, H2, H3, H4]`);
  });

  it("a company email built from a member's contribution: output, claims, the copy the company keeps, and who did what", async () => {
    const e = `${W}2026-08-07-note-for-the-editor-draft.md`;
    const one = await cli("okf", "lineage", e, "--instance", SAMPLE, "--strict");
    expect(one.code).toBe(0);
    // v3.2.4: the edge names the claims the email took
    expect(one.out).toMatch(/<- evidence: crm\/proof-points\.md {2}\[claims C1, C2\]\n\s+<- intent: .*\n\s+<- evidence: facts\/founder-talks\.md\n\s+<- evidence: Casey's account of the talk/);
    expect(one.out).not.toContain("brain://");
    const rows = credit(await bundle(), e)!;
    expect(rows.filter((r) => r.kind === "person").map((r) => r.actor).sort()).toEqual(["human:casey", "human:dana"]);
    expect(rows.filter((r) => r.kind === "agent").map((r) => r.actor)).toEqual(["claude-code/claude-opus-5-5"]);
  });

  it("the company keeps a contributed copy: its claims rest on its own evidence, never on a member's brain", async () => {
    const claims = await cli("okf", "lineage", "crm/proof-points.md", "--instance", SAMPLE, "--strict");
    expect(claims.code).toBe(0);
    expect(claims.out).toContain("<- evidence: facts/founder-talks.md");
    expect(claims.out).toMatch(/<- evidence: Casey's account of the talk.*\[described, not a path\]/);
    expect(claims.out).toContain("https://riverbendmakers.example/nights/2026-08");
    expect(claims.out).not.toContain("brain://");
    // v3.2.4, one section per claim: two claims, each with its argument and what it serves, and who used it
    const b = await bundle();
    const tiers = claimTiers(b, "crm/proof-points.md")!;
    expect(tiers.map((t) => [t.claim.id, t.tier])).toEqual([["C1", "stated"], ["C2", "sourced"]]);
    expect(tiers[0]!.claim.argument).toMatch(/something a stranger can check/);
    expect(tiers[0]!.claim.limits).toMatch(/"has spoken", never "speaks often"/);
    expect(tiers[0]!.claim.serves).toMatch(/^Dana's ask/);
    expect(tiers[0]!.claim.servesIds).toEqual(["ask"]);
    expect(tiers.map((t) => t.usedBy)).toEqual([[`${W}2026-08-07-note-for-the-editor-draft.md`], [`${W}2026-08-07-note-for-the-editor-draft.md`]]);
    expect(actorIssues(b, loadInstance(SAMPLE).config)).toEqual([]);
    // nothing in the company brain crosses the link for lineage; the person's brain points up at the copy
    const org = await cli("okf", "lineage", "--flagged", "--instance", SAMPLE);
    expect(org.out).not.toMatch(/into linked brains/);
    const person = await cli("brains", "--instance", PERSON);
    expect(person.out).toMatch(/Cross-brain references: \d+ found, 0 unresolvable from here/);
    // the company never learns that the plan, marked finance and unshared, rests on its rate
    const rate = await cli("okf", "lineage", "facts/advisory-day-rate.md", "--instance", SAMPLE);
    expect(rate.out).not.toContain("income-plan");
  });

  it("with the member's brain gone, the company's lineage reads exactly the same", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sample-pair-"));
    temps.push(dir);
    cpSync(SAMPLE, path.join(dir, "sample-brain"), { recursive: true });
    const alone = path.join(dir, "sample-brain");
    const email = `${W}2026-08-07-note-for-the-editor-draft.md`;
    for (const args of [["okf", "lineage", email, "--depth", "4"], ["okf", "credit", email], ["okf", "lineage", "crm/proof-points.md"], ["okf", "lineage", "--claims", "crm/proof-points.md"], ["okf", "lineage", "--flagged"], ["okf", "credit", "crm/proof-points.md"]]) {
      const here = await cli(...args, "--instance", SAMPLE);
      const there = await cli(...args, "--instance", alone);
      expect(there.out).toBe(here.out);
      expect(there.code).toBe(here.code);
    }
  });

  it("a shared brain that cites a member's brain is warned: its readers cannot be assumed to open it", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sample-pair-"));
    temps.push(dir);
    cpSync(SAMPLE, path.join(dir, "sample-brain"), { recursive: true });
    cpSync(PERSON, path.join(dir, "sample-brain-person"), { recursive: true });
    const file = path.join(dir, "sample-brain/bundle/crm/proof-points.md");
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace(
        "  - { id: boundary,",
        "  - { id: note, resource: brain://casey/professional/2026/2026-08-04-riverbend-makers-night.md, x-animamesh-role: guidance }\n  - { id: boundary,",
      ),
    );
    const out = await validate(path.join(dir, "sample-brain"));
    expect(out).toMatch(/\[warning\] animamesh\/source-not-open @ crm\/proof-points\.md — a source rests on brain:\/\/casey\/professional\/2026\/2026-08-04-riverbend-makers-night\.md, in a member's own brain/);
    expect(out).toContain("Keep what this file relies on in this brain instead");
    // the other direction is fine: the person's plan cites the company, and is not warned
    expect(await validate(path.join(dir, "sample-brain-person"))).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
  });

  it("a marking on the company's rate cuts the plan's edge, and the flag with it", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sample-pair-"));
    temps.push(dir);
    cpSync(SAMPLE, path.join(dir, "sample-brain"), { recursive: true });
    cpSync(PERSON, path.join(dir, "sample-brain-person"), { recursive: true });
    const rate = path.join(dir, "sample-brain/bundle/facts/advisory-day-rate.md");
    writeFileSync(rate, readFileSync(rate, "utf8").replace("share: [casey]", "share: [casey]\nmarkings: [finance]"));
    const cut = await cli("okf", "lineage", "finance/2026-income-plan.md", "--instance", path.join(dir, "sample-brain-person"), "--strict");
    expect(cut.code).toBe(0);
    expect(cut.out).toContain("brain://copperline/facts/advisory-day-rate.md  [not shared with this brain (or does not exist)]");
    expect(cut.out).not.toContain("1,200");
  });

  it("the person's agent is handed the company's shared records, cited as brain://", async () => {
    const r = await cli("prompt", "chief-of-staff", "--instance", PERSON);
    expect(r.code).toBe(0);
    expect(r.out).toContain("##### brain://copperline/facts/advisory-day-rate.md");
    expect(r.out).toContain("Shared with this brain: 4 of ");
    // said in words, per link: a person's brain may cite the company it belongs to
    expect(r.out).toContain("You may cite these as sources (`brain://copperline/<path>`)");
  });
});

/**
 * v3.2.4, the third sample (docs/sample-brain-household, all fictional): a
 * household of two filing a joint return. Evidence from two people, one
 * claims file, three outputs, a second agent's review, both sign-offs, and
 * one corrected fact. It is frozen at the moment the correction arrived.
 */
describe("the household sample: a joint return, two people, sign-off (v3.2.4)", () => {
  const HOUSE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../docs/sample-brain-household");
  const CLAIMS = "taxes/2025/return-claims.md";
  const OUTPUTS = ["taxes/2025/federal-worksheet.md", "taxes/2025/note-to-preparer.md", "taxes/2025/state-worksheet.md"];
  async function cli(...args: string[]): Promise<{ code: number; out: string }> {
    const out: string[] = [];
    const code = await main(args, { log: (x: string) => out.push(x), error: (x: string) => out.push(x) });
    return { code, out: out.join("\n") };
  }

  it("validates clean under both profiles, and names no one who is not a member", async () => {
    expect(await validate(HOUSE)).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    expect(await validate(path.join(HOUSE, "bundle"), "okf")).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    const { config } = loadInstance(HOUSE);
    expect(config.brain).toMatchObject({ id: "ortiz-household", kind: "group" });
    expect(config.identity?.members?.map((m) => [m.id, m.role])).toEqual([["ana", "owner"], ["ben", "approver"]]);
    expect(actorIssues(await loadBundle(path.join(HOUSE, "bundle")), config)).toEqual([]);
  });

  it("four claims, each whole: who each rests on, how strong it is, and which outputs took it", async () => {
    const plan = await cli("okf", "claims", "plan", "--instance", HOUSE);
    expect(plan.out).toContain(`sections   ${CLAIMS}: 4 claim(s), all complete`);
    expect(plan.out).not.toContain("name no claims");
    const tiers = claimTiers(await loadBundle(path.join(HOUSE, "bundle")), CLAIMS)!;
    // T1 and T4 rest on each person's own word; T2 and T3 on a record
    expect(tiers.map((t) => [t.claim.id, t.tier])).toEqual([["T1", "stated"], ["T2", "sourced"], ["T3", "sourced"], ["T4", "stated"]]);
    // one set of claims, three outputs: the state return takes T1 and T3 only
    expect(tiers.map((t) => t.usedBy)).toEqual([OUTPUTS, OUTPUTS.slice(0, 2), OUTPUTS, OUTPUTS.slice(0, 2)]);
    const report = await cli("okf", "claims", "report", CLAIMS, "--instance", HOUSE);
    expect(report.out).toContain("  T1. Our wages for 2025 total 148,200\n     stated <- [^wages-ana] evidence: wages-ana.md (stated); [^wages-ben] evidence: wages-ben.md (stated)");
    expect((await cli("okf", "claims", "check", CLAIMS, "--shape", "--instance", HOUSE)).code).toBe(0);
  });

  it("whose AI did what: two people and two agents, from the files alone", async () => {
    const rows = credit(await loadBundle(path.join(HOUSE, "bundle")), OUTPUTS[0]!)!;
    expect(rows.filter((r) => r.kind === "person").map((r) => r.actor).sort()).toEqual(["human:ana", "human:ben"]);
    // one agent wrote the claims and the worksheet; the other reviewed the claims and its review shaped them
    expect(rows.filter((r) => r.kind === "agent").map((r) => r.actor).sort()).toEqual(["claude-code/claude-opus-5-5", "codex/gpt-6"]);
    const tree = await cli("okf", "lineage", OUTPUTS[0]!, "--depth", "3", "--instance", HOUSE);
    expect(tree.out).toContain(`<- evidence: ${CLAIMS}  [claims T1, T2, T3, T4]`);
    expect(tree.out).toContain("<- guidance: taxes/2025/2026-02-02-review-of-return-claims.md");
  });

  it("both signed: the claims file reads human-reviewed", async () => {
    const trust = await cli("okf", "trust", "--instance", HOUSE);
    expect(trust.out).toMatch(/tiers: +1 human-reviewed/);
  });

  it("one corrected fact: the claim on its old value is flagged, with the old value, and its outputs are listed", async () => {
    const report = flaggedReport(await loadBundle(path.join(HOUSE, "bundle")));
    expect(report.flagged.map((f) => f.path)).toEqual([CLAIMS]);
    const edge = report.flagged[0]!.edges.find((e) => e.target === "taxes/2025/wages-ana.md")!;
    expect(edge.factChanged).toEqual({ citedAsOf: "2026-01-28", currentAsOf: "2026-02-20", was: "Ana's wages for 2025 were 91,000." });
    for (const o of OUTPUTS) expect(report.builtOn.map((x) => x.path)).toContain(o);
    const all = await cli("okf", "lineage", "--flagged", "--instance", HOUSE);
    expect(all.out).toMatch(/^1 flagged edge\(s\) in 1 concept\(s\); 4 built on them; .*; 0 external evidence citation\(s\) with no read date/m);
  });

  it("working the correction through: the claim clears, its three outputs flag, and both sign-offs stop counting", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sample-house-"));
    temps.push(dir);
    cpSync(HOUSE, dir, { recursive: true });
    const file = path.join(dir, "bundle", CLAIMS);
    let text = readFileSync(file, "utf8");
    for (const [old, now] of [
      ['generated: { by: claude-code/claude-opus-5-5, at: "2026-02-02T17:40:00-05:00" }', 'generated: { by: claude-code/claude-opus-5-5, at: "2026-02-21T09:00:00-05:00" }'],
      ["date: 2026-02-02\n", "date: 2026-02-21\n"],
      ["wages-ana.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-01-28", "wages-ana.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-02-20"],
      ["## T1. Our wages for 2025 total 148,200", "## T1. Our wages for 2025 total 149,600"],
      ["Ana's wage statement shows 91,000,[^wages-ana]", "Ana's corrected wage statement shows 92,400,[^wages-ana]"],
      ["- Confirmed: Ana 2026-02-02; Ben 2026-02-03\n\n## T2.", "- Confirmed: not yet. Changed 2026-02-21 (was 148,200, confirmed by Ana\n  2026-02-02 and Ben 2026-02-03).\n\n## T2."],
    ] as const) {
      expect(text, old).toContain(old);
      text = text.replace(old, now);
    }
    writeFileSync(file, text);
    expect(await validate(dir)).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    // a corrected number is not a loss: the shape check passes
    expect((await cli("okf", "claims", "check", CLAIMS, "--shape", "--instance", dir)).code).toBe(0);
    const after = flaggedReport(await loadBundle(path.join(dir, "bundle")));
    // the claims file is current again, and every output that took its claims now needs a re-read
    expect(after.flagged.map((f) => f.path)).toEqual(OUTPUTS);
    expect(after.flagged.every((f) => f.edges.some((e) => e.target === CLAIMS && e.upstreamChanged))).toBe(true);
    // the file was rewritten after both checks, so neither counts any more
    expect((await cli("okf", "trust", "--instance", dir)).out).toMatch(/tiers: +0 human-reviewed/);
    // T2, which only Ben signed and the correction never touched, still says so
    expect(text).toContain("- Confirmed: Ben 2026-02-03\n\n## T3.");
  });
});

/**
 * docs/sample-brain-proposal (all fictional): three people with three
 * backgrounds, each with their own agent, answer one request for proposals
 * to rebuild a large website. Each holds evidence the other two do not and
 * puts it in under their own name, so no claims file stands on one person's
 * evidence. It shows what the household sample cannot: one claims file per
 * owner so a file names its writer, assumptions as claims in three
 * strengths, text reused from an old proposal with its reason, a review by
 * an agent that did not write the file and that finds two files disagreeing,
 * a challenged claim answered with new evidence, and one changed fact from
 * the other side nine days before the due date.
 */
describe("the proposal sample: three people, three agents, one proposal", () => {
  const TEAM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../docs/sample-brain-proposal");
  const P = "pursuits/2026-larkmoor-website/";
  const FILES = { Q: `${P}qualifications-claims.md`, A: `${P}approach-claims.md`, E: `${P}estimate-claims.md` };
  const SECTION = (n: number) => `${P}${["", "section-1-summary", "section-2-experience", "section-3-approach", "section-4-price-and-schedule", "section-5-assumptions"][n]}.md`;
  const REVIEW = { AE: `${P}2026-10-15-review-of-approach-and-estimate.md`, Q: `${P}2026-10-15-review-of-experience.md` };
  const PROPOSAL = `${P}proposal.md`;
  const team = () => loadBundle(path.join(TEAM, "bundle"));
  async function cli(...args: string[]): Promise<{ code: number; out: string }> {
    const out: string[] = [];
    const code = await main(args, { log: (x: string) => out.push(x), error: (x: string) => out.push(x) });
    return { code, out: out.join("\n") };
  }

  it("validates clean under both profiles: a team brain, three members, and nobody else is named", async () => {
    expect(await validate(TEAM)).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    expect(await validate(path.join(TEAM, "bundle"), "okf")).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    const { config } = loadInstance(TEAM);
    expect(config.brain).toMatchObject({ id: "fernhill-pursuits", kind: "team" });
    expect(config.identity?.members?.map((m) => [m.id, m.role])).toEqual([["priya", "owner"], ["tomas", "contributor"], ["nora", "contributor"]]);
    expect(actorIssues(await team(), config)).toEqual([]);
    // the figures the story is told with are the current fact, and the first count is its history
    const size = getConcept(await team(), `${P}inventory.md`)!;
    expect(size.body).toContain("The site is 20,000 pages, 300 web components and 70,000\nassets.");
  });

  it("one claims file per owner: each names the agent that wrote it, no agent reviews its own, and all fourteen claims are whole", async () => {
    const b = await team();
    const writer = (rel: string) => (getConcept(b, rel)!.frontmatter.generated as { by: string }).by;
    // three agents, one per person, and each wrote one claims file
    expect([writer(FILES.Q), writer(FILES.A), writer(FILES.E)]).toEqual(["claude-code/claude-opus-5-5", "codex/gpt-6", "opencode/kimi-for-coding"]);
    // the review of two files is by the agent that wrote the third, and that agent's own file is reviewed by another
    expect(writer(REVIEW.AE)).toBe(writer(FILES.Q));
    expect(writer(REVIEW.Q)).toBe(writer(FILES.E));
    const cited = (rel: string) => ((getConcept(b, rel)!.frontmatter.sources ?? []) as { resource: string }[]).map((s) => s.resource);
    expect(cited(REVIEW.AE)).not.toContain("qualifications-claims.md");
    expect(cited(REVIEW.Q)).not.toContain("estimate-claims.md");
    const plan = await cli("okf", "claims", "plan", "--instance", TEAM);
    for (const [file, n] of [[FILES.Q, 4], [FILES.A, 3], [FILES.E, 7]] as const) {
      expect(plan.out).toContain(`sections   ${file}: ${n} claim(s), all complete`);
      expect((await cli("okf", "claims", "check", file, "--shape", "--instance", TEAM)).code).toBe(0);
    }
    expect(plan.out).not.toContain("name no claims");
  });

  it("an assumption is a claim, and the engine reads how strong each one is", async () => {
    const b = await team();
    const tiers = claimTiers(b, FILES.E)!;
    // a record; a working from records that a person checked; one person's judgment
    expect(tiers.map((t) => [t.claim.id, t.tier, t.confirmedBy])).toEqual([
      ["E1", "sourced", []],
      ["E2", "inferred", ["human:tomas"]],
      ["E3", "stated", []],
      ["E4", "sourced", []],
      ["E5", "sourced", []],
      ["E6", "inferred", ["human:tomas", "human:priya"]],
      ["E7", "inferred", ["human:tomas", "human:nora"]],
    ]);
    // the last experience claim leans on each person's own account of their background, and reads so
    expect(claimTiers(b, FILES.Q)!.map((t) => t.tier)).toEqual(["sourced", "sourced", "sourced", "stated"]);
    expect(claimTiers(b, FILES.A)!.map((t) => t.tier)).toEqual(["sourced", "sourced", "sourced"]);
    // every assumption the price rests on reaches the client: E1 to E4 are in section 5, E5 to E7 in section 4
    expect(tiers.map((t) => t.usedBy)).toEqual([[SECTION(5)], [SECTION(5)], [SECTION(5)], [SECTION(5)], [SECTION(4)], [SECTION(1), SECTION(4)], [SECTION(1), SECTION(4)]]);
    const report = await cli("okf", "claims", "report", FILES.E, "--instance", TEAM);
    // a person's own figure, where her agent's first pass had borrowed last year's plan
    expect(report.out).toContain("  E3. About one page in eight has to be moved by hand\n     stated <- [^by-hand] evidence: Nora, 2026-10-13:");
    expect(report.out).toContain("weakest: inferred (3 sourced, 1 stated, 3 inferred, 0 unknown).");
  });

  it("text reused from an old proposal: cited as prior on its own line, never the support", async () => {
    const b = await team();
    const sections = [...claimSectionsOf(getConcept(b, FILES.Q)!), ...claimSectionsOf(getConcept(b, FILES.A)!)];
    const reused = sections.filter((x) => x.otherIds.includes("old-proposal"));
    expect(reused.map((x) => x.id)).toEqual(["Q2", "A1"]);
    // what supports each is a record of the firm, not what the firm said last year
    expect(reused.map((x) => x.ids)).toEqual([["engineers", "content-team"], ["launch", "closeout"]]);
    const tree = await cli("okf", "lineage", FILES.Q, "--instance", TEAM);
    expect(tree.out).toContain("<- prior: library/2025-port-wren/proposal.md");
    // a sentence copied over with nothing but the old proposal behind it is not a claim yet, and code says so
    const dir = mkdtempSync(path.join(tmpdir(), "sample-team-"));
    temps.push(dir);
    cpSync(TEAM, dir, { recursive: true });
    const file = path.join(dir, "bundle", FILES.Q);
    const text = readFileSync(file, "utf8");
    const evidence = "- Evidence: Tomas's record of the engineering team lists ten front-end\n  engineers,[^engineers] and Nora's record of the content team lists\n  six content specialists, both as of 2026-09-01.[^content-team]\n";
    expect(text).toContain(evidence);
    writeFileSync(file, text.replace(evidence, ""));
    // the message quotes the first sixty characters of the claim
    expect(await validate(dir)).toContain('animamesh/claim-incomplete @ pursuits/2026-larkmoor-website/qualifications-claims.md — claim Q2 ("Fernhill has ten front-end engineers and six content special"): no Evidence line');
  });

  it("whose AI did what: three people and three agents behind one paragraph", async () => {
    const rows = credit(await team(), SECTION(1))!;
    expect(rows.filter((r) => r.kind === "person").map((r) => r.actor).sort()).toEqual(["human:nora", "human:priya", "human:tomas"]);
    expect(rows.filter((r) => r.kind === "agent").map((r) => r.actor).sort()).toEqual(["claude-code/claude-opus-5-5", "codex/gpt-6", "opencode/kimi-for-coding"]);
    const tree = await cli("okf", "lineage", SECTION(4), "--depth", "3", "--instance", TEAM);
    expect(tree.out).toContain(`<- evidence: ${FILES.E}  [claims E5, E6, E7]`);
    expect(tree.out).toContain("<- evidence: Nora, 2026-10-13: I have moved two product catalogues, and the scripts carried about nine pages in ten; for this one I would plan on one page in eight having to be moved by hand");
    // under the price, by path: each of the three people's evidence
    for (const mine of ["evidence/tomas/port-wren-2025-build-log.md", "evidence/nora/port-wren-2025-content-log.md", "evidence/priya/rate-card.md"]) expect(tree.out).toContain(`     <- evidence: ${mine}`);
    // each owner signed their own file and a second person read each
    expect((await cli("okf", "trust", "--instance", TEAM)).out).toMatch(/tiers: +3 human-reviewed/);
  });

  it("three backgrounds: each person holds evidence the other two do not, and no claims file stands on one person's alone", async () => {
    const b = await team();
    // each of the three wrote their own background and the records they kept, in a folder of their own
    const kept = (who: string) => b.concepts.filter((c) => c.relPath.startsWith(`evidence/${who}/`) && !c.relPath.endsWith("index.md")).map((c) => [c.relPath.slice(`evidence/${who}/`.length), (c.frontmatter.generated as { by: string }).by]);
    expect(kept("priya")).toEqual([["2026-10-15-reference-in-writing.md", "human:priya"], ["background.md", "human:priya"], ["port-wren-2025-closeout.md", "human:priya"], ["rate-card.md", "human:priya"]]);
    expect(kept("tomas")).toEqual([["background.md", "human:tomas"], ["engineering-team.md", "human:tomas"], ["launch-procedure.md", "human:tomas"], ["port-wren-2025-build-log.md", "human:tomas"]]);
    expect(kept("nora")).toEqual([["background.md", "human:nora"], ["content-team.md", "human:nora"], ["port-wren-2025-content-log.md", "human:nora"]]);
    // whose evidence supports each claim: a record in a person's folder, a person's own word, or the client's documents,
    // followed through a working to what it was worked out from
    const restsOn = (rel: string) => {
      const c = getConcept(b, rel)!;
      const byId = new Map(((c.frontmatter.sources ?? []) as Record<string, unknown>[]).map((s) => [String(s.id), s]));
      const who = (id: string, into: Set<string>) => {
        const s = byId.get(id);
        if (!s) return;
        const premises = s["x-animamesh-premises"] as string[] | undefined;
        if (premises) return premises.forEach((p) => who(p, into));
        const resource = String(s.resource);
        const person = typeof s.author === "string" ? s.author.replace("human:", "") : /^\/evidence\/([a-z]+)\//.exec(resource)?.[1];
        into.add(person ?? (resource === "inventory.md" || resource === "rfp.md" ? "the client" : resource));
      };
      return claimSectionsOf(c).map((x) => {
        const into = new Set<string>();
        x.ids.forEach((id) => who(id, into));
        return `${x.id}: ${[...into].sort().join(", ")}`;
      });
    };
    expect(restsOn(FILES.Q)).toEqual(["Q1: priya", "Q2: nora, tomas", "Q3: priya", "Q4: nora, priya, tomas"]);
    expect(restsOn(FILES.A)).toEqual(["A1: priya, tomas", "A2: nora, tomas", "A3: nora"]);
    expect(restsOn(FILES.E)).toEqual(["E1: the client", "E2: tomas", "E3: nora", "E4: nora", "E5: priya", "E6: nora, priya, the client, tomas", "E7: nora, the client, tomas"]);
    // an agent is whose it is because that person asked: every file one of the three agents wrote, anywhere in the
    // brain, names who asked for it, and each agent was only ever asked by one person
    const AGENTS = ["claude-code/claude-opus-5-5", "codex/gpt-6", "opencode/kimi-for-coding"];
    const asked = new Map<string, Set<string>>();
    const noAsk: string[] = [];
    for (const c of b.concepts) {
      const by = (c.frontmatter.generated as { by?: string } | undefined)?.by;
      if (!by || !AGENTS.includes(by)) continue;
      const ask = ((c.frontmatter.sources ?? []) as Record<string, unknown>[]).find((s) => s["x-animamesh-role"] === "intent");
      if (!ask || typeof ask.author !== "string") noAsk.push(c.relPath);
      else asked.set(by, (asked.get(by) ?? new Set()).add(ask.author));
    }
    expect(noAsk).toEqual([]);
    expect(Object.fromEntries([...asked].map(([k, v]) => [k, [...v]]))).toEqual({ "claude-code/claude-opus-5-5": ["human:priya"], "codex/gpt-6": ["human:tomas"], "opencode/kimi-for-coding": ["human:nora"] });
    // the letter to the client is not upstream of the proposal, so it is pinned here: the client lead's agent drafted it
    expect((getConcept(b, `${P}questions-to-larkmoor.md`)!.frontmatter.generated as { by: string }).by).toBe("claude-code/claude-opus-5-5");
  });

  it("challenged, and answered with evidence: the reference claim rested on a phone call, and now rests on a record its owner put in", async () => {
    const b = await team();
    const q3 = claimTiers(b, FILES.Q)!.find((t) => t.claim.id === "Q3")!;
    expect(q3.tier).toBe("sourced");
    expect(q3.sources.map((s) => s.id)).toEqual(["reference"]);
    // the reviewer's finding is on record, written by another member's agent
    expect(getConcept(b, REVIEW.Q)!.body).toContain("| Q3 | fix | R5 | It rests on one person's account of a phone call.");
    // as it stood before she got it in writing: the same claim on her word alone reads stated
    const dir = mkdtempSync(path.join(tmpdir(), "sample-team-"));
    temps.push(dir);
    cpSync(TEAM, dir, { recursive: true });
    const file = path.join(dir, "bundle", FILES.Q);
    const text = readFileSync(file, "utf8");
    const now = "- Evidence: the head of digital wrote on 2026-10-15 agreeing to be\n  named and to take a call from Larkmoor.[^reference]\n";
    expect(text).toContain(now);
    writeFileSync(file, text.replace(now, "- Evidence: Priya called the head of digital on 2026-10-09, who agreed\n  to be named.[^reference-call]\n"));
    const before = claimTiers(await loadBundle(path.join(dir, "bundle")), FILES.Q)!.find((t) => t.claim.id === "Q3")!;
    expect(before.tier).toBe("stated");
  });

  it("one proposal from three people: each put in evidence, claims with their arguments, a check on another's work and a part of what goes out", async () => {
    const b = await team();
    // the whole proposal is the five sections in order, and no sentence of its own
    const page = getConcept(b, PROPOSAL)!;
    const sources = page.frontmatter.sources as { id: string; resource: string }[];
    expect(sources.filter((s) => s.resource.startsWith("section-")).map((s) => `${P}${s.resource}`)).toEqual([1, 2, 3, 4, 5].map(SECTION));
    expect(page.body).not.toContain(">");
    const rows = credit(b, PROPOSAL)!;
    const wrote = (actor: string) => [...rows.find((r) => r.actor === actor)!.wrote].sort();
    // evidence: what each person wrote that the proposal rests on, their own folder and last year's notes
    expect(wrote("human:priya")).toEqual(["decisions/2026/2026-10-06-each-signs-their-own-part.md", "evidence/priya/2026-10-15-reference-in-writing.md", "evidence/priya/background.md", "evidence/priya/port-wren-2025-closeout.md", "evidence/priya/rate-card.md", "library/2025-port-wren/2025-11-18-closeout-call-notes.md", "library/2025-port-wren/proposal.md"]);
    expect(wrote("human:tomas")).toEqual(["evidence/tomas/background.md", "evidence/tomas/engineering-team.md", "evidence/tomas/launch-procedure.md", "evidence/tomas/port-wren-2025-build-log.md", "library/2025-port-wren/2025-06-20-kickoff-notes.md"]);
    expect(wrote("human:nora")).toEqual(["evidence/nora/background.md", "evidence/nora/content-team.md", "evidence/nora/port-wren-2025-content-log.md", "library/2025-port-wren/2025-09-05-midpoint-notes.md"]);
    // and a person's own word where no record exists
    const own = (rel: string) => ((getConcept(b, rel)!.frontmatter.sources ?? []) as Record<string, unknown>[]).filter((s) => s["x-animamesh-role"] === "evidence" && typeof s.author === "string").map((s) => [s.id, s.author]);
    expect(own(FILES.Q)).toEqual([["reference-call", "human:priya"]]);
    expect(own(FILES.E)).toEqual([["by-hand", "human:nora"]]);
    // claims with their arguments, and what goes out: each agent wrote one claims file and drafted from it
    expect(wrote("claude-code/claude-opus-5-5")).toEqual([`${P}addendum-1.md`, `${P}inventory.md`, PROPOSAL, FILES.Q, `${P}rfp.md`, SECTION(1), SECTION(2)].sort());
    expect(wrote("codex/gpt-6")).toEqual(["library/2025-port-wren/lessons.md", FILES.A, SECTION(3)].sort());
    expect(wrote("opencode/kimi-for-coding")).toEqual([FILES.E, SECTION(4), SECTION(5)].sort());
    // a check on another's work: every claims file was read by its owner and by one other person
    const readBy = (rel: string) => (getConcept(b, rel)!.frontmatter.verified as { by: string }[]).map((v) => v.by);
    expect([readBy(FILES.Q), readBy(FILES.A), readBy(FILES.E)]).toEqual([["human:priya", "human:nora"], ["human:tomas", "human:priya"], ["human:nora", "human:priya"]]);
    // and each of the three checked one working in the estimate
    const checked = ((getConcept(b, FILES.E)!.frontmatter.sources ?? []) as Record<string, unknown>[]).filter((s) => s["x-animamesh-confirmed"]).map((s) => [s.id, (s["x-animamesh-confirmed"] as { by: string }).by]);
    expect(checked).toEqual([["per-component", "human:tomas"], ["price-sum", "human:priya"], ["weeks", "human:nora"]]);
    // one screen: the proposal, its sections, and the claims each took from whose file
    const tree = await cli("okf", "lineage", PROPOSAL, "--depth", "2", "--instance", TEAM);
    for (const line of [
      `  <- evidence: ${SECTION(1)}`,
      `     <- evidence: ${FILES.Q}  [claim Q1]`,
      `     <- evidence: ${FILES.Q}  [claims Q1, Q2, Q3, Q4]`,
      `     <- evidence: ${FILES.A}  [claims A2, A3]`,
      `     <- evidence: ${FILES.E}  [claims E6, E7]`,
      `     <- evidence: ${FILES.E}  [claims E1, E2, E3, E4]`,
    ]) expect(tree.out).toContain(line);
    const roll = await cli("okf", "credit", PROPOSAL, "--instance", TEAM);
    expect(roll.out.split("\n").filter((l) => /^\| (human:|[a-z-]+\/)/.test(l)).length).toBe(6);
  });

  it("the client's answer: one fact changed, and the brain names the file, the claims and the sections it reaches", async () => {
    const b = await team();
    const report = flaggedReport(b);
    expect(report.flagged.map((f) => f.path)).toEqual([FILES.E]);
    const edge = report.flagged[0]!.edges.find((e) => e.target === `${P}inventory.md`)!;
    expect(edge.factChanged).toEqual({ citedAsOf: "2026-10-05", currentAsOf: "2026-10-21", was: "The site is 14,000 pages, 300 web components and 49,000 assets." });
    // the count, the price and the weeks footnote it; the hours, the share, the rates of work and the day rates do not
    expect(claimSectionsOf(getConcept(b, FILES.E)!).filter((x) => x.ids.includes("inventory")).map((x) => x.id)).toEqual(["E1", "E6", "E7"]);
    // sections 1, 4 and 5 took estimate claims, and one review read them; 2, 3 and the other review are left alone
    expect(report.builtOn.map((x) => x.path).sort()).toEqual([REVIEW.AE, PROPOSAL, SECTION(1), SECTION(4), SECTION(5)].sort());
    // and the one fact reaches the whole proposal, through a section that took a claim on it
    expect(report.builtOn.find((x) => x.path === PROPOSAL)!.through).toEqual([PROPOSAL, SECTION(1), FILES.E]);
    const all = await cli("okf", "lineage", "--flagged", "--instance", TEAM);
    expect(all.out).toMatch(/^1 flagged edge\(s\) in 1 concept\(s\); 5 built on them; .*; 0 external evidence citation\(s\) with no read date/m);
  });

  it("working the new count through: three sections flag, one file's sign-offs stop counting, the other two files keep theirs", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sample-team-"));
    temps.push(dir);
    cpSync(TEAM, dir, { recursive: true });
    const file = path.join(dir, "bundle", FILES.E);
    let text = readFileSync(file, "utf8");
    // only what the engine reads is changed here; a person would redo the arithmetic in the Evidence lines too
    for (const [old, now] of [
      ['generated: { by: opencode/kimi-for-coding, at: "2026-10-15T15:05:00-04:00" }', 'generated: { by: opencode/kimi-for-coding, at: "2026-10-22T10:00:00-04:00" }'],
      ["date: 2026-10-15\n", "date: 2026-10-22\n"],
      ["inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05", "inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-21"],
      [', x-animamesh-confirmed: { by: human:priya, at: "2026-10-15T16:40:00-04:00" }', ""],
      [', x-animamesh-confirmed: { by: human:nora, at: "2026-10-15T16:45:00-04:00" }', ""],
      ["## E1. The site is 14,000 pages, 300 web components and 49,000 assets", "## E1. The site is 20,000 pages, 300 web components and 70,000 assets"],
      ["attachment B of the request, counts\n  14,000 pages, 300 web components and 49,000 assets.[^inventory]", "as raised by its addendum of 2026-10-21,\n  counts 20,000 pages, 300 web components and 70,000 assets.[^inventory]"],
      ["- Confirmed: Nora 2026-10-15\n\n## E2.", "- Confirmed: not yet. Changed 2026-10-22 (was 14,000 pages and 49,000\n  assets, confirmed by Nora 2026-10-15).\n\n## E2."],
      ["## E6. The fixed price is 1,315,200", "## E6. The fixed price is 1,416,000"],
      ["- Confirmed: Priya 2026-10-15; Nora 2026-10-15", "- Confirmed: not yet. Changed 2026-10-22 (was 1,315,200)."],
      ["## E7. Ten engineers and six content specialists finish in 28 weeks", "## E7. Ten engineers and six content specialists need 32 weeks"],
      ["- Confirmed: Nora 2026-10-15; Tomas 2026-10-15\n\n[^inventory]:", "- Confirmed: not yet. Changed 2026-10-22 (was 28 weeks).\n\n[^inventory]:"],
    ] as const) {
      expect(text, old).toContain(old);
      text = text.replace(old, now);
    }
    writeFileSync(file, text);
    expect(await validate(dir)).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    // a corrected number is not a loss: the shape check passes
    expect((await cli("okf", "claims", "check", FILES.E, "--shape", "--instance", dir)).code).toBe(0);
    const b = await loadBundle(path.join(dir, "bundle"));
    const after = flaggedReport(b);
    // the estimate is current again, and exactly the sections that took its claims need a re-read
    expect(after.flagged.map((f) => f.path)).toEqual([SECTION(1), SECTION(4), SECTION(5)]);
    // the proposal page restates nothing, so it has nothing to redo: it waits on its three sections
    expect(after.builtOn.map((x) => x.path)).toEqual([PROPOSAL]);
    // the estimate was rewritten after its two checks, so neither counts; the other two files are untouched
    expect((await cli("okf", "trust", "--instance", dir)).out).toMatch(/tiers: +2 human-reviewed/);
    // Priya checked the old working of the price and Nora the old working of the weeks, so those checks went with them;
    // Tomas's check of the hours, from his own log, still stands under both
    const tiers = claimTiers(b, FILES.E)!;
    expect(["E2", "E6", "E7"].map((id) => tiers.find((t) => t.claim.id === id)!.confirmedBy)).toEqual([["human:tomas"], ["human:tomas"], ["human:tomas"]]);
    // E2 to E5 still carry the confirmations their owners gave: nothing under them changed
    expect(text).toContain("- Confirmed: Nora 2026-10-15; Tomas 2026-10-15\n\n## E3.");
    expect(text).toContain("- Confirmed: Nora 2026-10-15; Priya 2026-10-15\n\n## E6.");
  });

  it("dreaming in the background: last year's notes are one page, and that page is why the question was asked", async () => {
    const b = await team();
    const lessons = getConcept(b, "library/2025-port-wren/lessons.md")!;
    expect(lessons.frontmatter["memory-layer"]).toBe("semantic");
    for (const note of ["2025-06-20-kickoff-notes.md", "2025-09-05-midpoint-notes.md", "2025-11-18-closeout-call-notes.md"]) {
      expect(getConcept(b, `library/2025-port-wren/${note}`)!.frontmatter).toMatchObject({ status: "deprecated", superseded_by: "lessons.md" });
    }
    const letter = await cli("okf", "lineage", `${P}questions-to-larkmoor.md`, "--depth", "2", "--instance", TEAM);
    expect(letter.out).toContain("<- guidance: library/2025-port-wren/lessons.md");
    expect(letter.out).toContain("<- prior: library/2025-port-wren/2025-09-05-midpoint-notes.md");
    // this pursuit's own notes wait: the proposal is still moving
    const out = mkdtempSync(path.join(tmpdir(), "sample-team-dream-"));
    temps.push(out);
    const plan = await cli("okf", "dream", "plan", "--instance", TEAM, "--today", "2026-10-22", "--baseline-out", path.join(out, "copy"));
    expect(plan.out).toContain(`${P} (2 note(s), `);
    expect(plan.out).toMatch(/pursuits\/2026-larkmoor-website\/ \(2 note\(s\), \d+ words\) - recent/);
    expect(plan.out).toContain("1 dream page(s) (memory-layer: semantic)");
  });
});

/**
 * docs/lineage-explained.html is the illustrated edition of docs/lineage.md.
 * It is written by hand from what the engine prints for the samples, so it
 * is held to them here: a page that drifts from the engine is worse than
 * no page.
 */
describe("the illustrated page stays true to the samples (v3.2.4)", () => {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const page = readFileSync(path.join(ROOT, "docs/lineage-explained.html"), "utf8");

  it("is one self-contained file: nothing is fetched from the network", () => {
    expect(page).not.toMatch(/https?:\/\//);
    expect(page).not.toMatch(/<link\b|<script[^>]*\bsrc=|@import/);
  });

  it("every command it lists runs against the samples", async () => {
    const commands = page.split("\n").filter((l) => /(^|>)pnpm cli /.test(l)).map((l) => l.replace(/<[^>]+>/g, "").trim());
    expect(commands.length).toBeGreaterThanOrEqual(8);
    for (const command of commands) {
      const args = command.replace(/^pnpm cli /, "").split(/\s+/).map((a) => (a.startsWith("docs/sample-brain") ? path.join(ROOT, a) : a));
      const out: string[] = [];
      const code = await main(args, { log: (x: string) => out.push(x), error: (x: string) => out.push(x) });
      expect(code, `${command}\n${out.join("\n").slice(0, 400)}`).toBe(0);
    }
  });

  it("the household figures it prints are the engine's", async () => {
    const HOUSE = path.join(ROOT, "docs/sample-brain-household");
    const b = await loadBundle(path.join(HOUSE, "bundle"));
    // the credit table
    const rows = credit(b, "taxes/2025/federal-worksheet.md")!;
    const cell = (actor: string) => {
      const r = rows.find((x) => x.actor === actor)!;
      return `<td class="num">${r.footnotes}</td><td class="num">${r.wrote.length}</td><td class="num">${r.authored}</td>`;
    };
    expect(page).toContain(`<td>Ana's agent</td><td>agent</td>${cell("claude-code/claude-opus-5-5")}`);
    expect(page).toContain(`<td>Ana</td><td>person</td>${cell("human:ana")}`);
    expect(page).toContain(`<td>Ben</td><td>person</td>${cell("human:ben")}`);
    expect(page).toContain(`<td>Ben's agent</td><td>agent</td>${cell("codex/gpt-6")}`);
    // the strength bar: two sourced, two stated
    const tiers = claimTiers(b, "taxes/2025/return-claims.md")!.map((t) => t.tier).sort();
    expect(tiers).toEqual(["sourced", "sourced", "stated", "stated"]);
    expect(page).toContain('aria-label="4 claims: 2 sourced, 2 stated, 0 inferred, 0 unknown"');
    // the flag it shows on the tax chain
    expect(page).toContain("Fact changed since cited: as of 2026-01-28, now 2026-02-20. Was 91,000.");
  });
});

