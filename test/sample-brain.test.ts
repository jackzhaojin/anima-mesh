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
 * docs/sample-brain-proposal (all fictional): a sales lead, an account lead
 * and a technical architect, each with their own agent, answer one request
 * for proposals to rebuild a large website. Each keeps a folder of records,
 * one fact to a line, that the other two do not have. Most claims stand on
 * one person's records and a named few combine two people's. The price and
 * the date are claims built on a claim, so one changed fact from the client
 * is followed to exactly the files it reaches. It shows what the household
 * sample cannot: assumptions as claims in three strengths, the client's
 * request cited as evidence, text reused from an old proposal with its
 * reason, each file reviewed by an agent that did not write it, a challenged
 * claim answered with new evidence, and a picture held to the files.
 */
describe("the proposal sample: three people, three agents, one proposal", () => {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const TEAM = path.join(ROOT, "docs/sample-brain-proposal");
  const P = "pursuits/2026-larkmoor-website/";
  const FILES = { C: `${P}client-claims.md`, A: `${P}approach-claims.md`, E: `${P}estimate-claims.md`, Q: `${P}qualifications-claims.md`, PR: `${P}price-claims.md`, T: `${P}argument-claims.md` };
  const SECTION = (n: number) => `${P}${["", "section-1-summary", "section-2-understanding", "section-3-experience", "section-4-approach", "section-5-price-and-schedule", "section-6-assumptions"][n]}.md`;
  const REVIEW = { C: `${P}2026-10-15-review-of-client-claims.md`, AE: `${P}2026-10-15-review-of-approach-and-estimate.md`, QP: `${P}2026-10-15-review-of-experience-and-price.md`, T: `${P}2026-10-16-review-of-what-the-proposal-argues.md` };
  const PROPOSAL = `${P}proposal.md`;
  const AGENT = { priya: "claude-code/claude-opus-5-5", tomas: "codex/gpt-6", nora: "opencode/kimi-for-coding" };
  const team = () => loadBundle(path.join(TEAM, "bundle"));
  type B = Awaited<ReturnType<typeof team>>;
  type Src = Record<string, unknown>;
  const sourcesOf = (b: B, rel: string) => (getConcept(b, rel)!.frontmatter.sources ?? []) as Src[];
  const writer = (b: B, rel: string) => (getConcept(b, rel)!.frontmatter.generated as { by: string }).by;
  const squash = (s: string | null | undefined) => (s ?? "").replace(/\[\^[a-z0-9-]+\]/g, "").replace(/\s+/g, " ").trim();
  async function cli(...args: string[]): Promise<{ code: number; out: string }> {
    const out: string[] = [];
    const code = await main(args, { log: (x: string) => out.push(x), error: (x: string) => out.push(x) });
    return { code, out: out.join("\n") };
  }
  const copy = () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sample-team-"));
    temps.push(dir);
    cpSync(TEAM, dir, { recursive: true });
    return dir;
  };
  /**
   * Whose evidence is under a claim: a person's folder or own word, the
   * client's count, the request. A working is followed to what it was worked
   * out from. A claims file taken as a source reads "claims", or with `deep`
   * is followed into the claims it names.
   */
  function restsOn(b: B, rel: string, id: string, deep = false, seen = new Set<string>()): string[] {
    if (seen.has(`${rel}#${id}`)) return [];
    seen.add(`${rel}#${id}`);
    const byId = new Map(sourcesOf(b, rel).map((s) => [String(s.id), s]));
    const into = new Set<string>();
    const walk = (sid: string): void => {
      const s = byId.get(sid);
      if (!s) return;
      const premises = s["x-animamesh-premises"] as string[] | undefined;
      if (premises) return premises.forEach(walk);
      const resource = String(s.resource);
      const taken = s["x-animamesh-claims"] as string[] | undefined;
      if (taken) {
        if (!deep) return void into.add("claims");
        return taken.forEach((t) => restsOn(b, `${P}${resource}`, t, true, seen).forEach((w) => into.add(w)));
      }
      const person = typeof s.author === "string" ? s.author.replace("human:", "") : /^\/evidence\/([a-z]+)\//.exec(resource)?.[1];
      into.add(person ?? (resource === "inventory.md" ? "the client" : resource === "rfp.md" ? "the request" : resource));
    };
    claimSectionsOf(getConcept(b, rel)!).find((x) => x.id === id)!.ids.forEach(walk);
    return [...into].sort();
  }
  const table = (b: B, rel: string, deep = false) => claimSectionsOf(getConcept(b, rel)!).map((x) => `${x.id}: ${restsOn(b, rel, x.id, deep).join(", ")}`);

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

  it("three jobs, three folders: each person holds records the other two do not, one fact to a line", async () => {
    const b = await team();
    const held = (who: string) => b.concepts.filter((c) => c.relPath.startsWith(`evidence/${who}/`) && !c.relPath.endsWith("index.md"));
    // a fact is one footnoted line of a record, and every record in a person's folder was written by that person
    const facts = (who: string) => held(who).reduce((n, c) => n + (c.body.match(/\[\^[a-z0-9-]+\](?!:)/g) ?? []).length, 0);
    expect(["nora", "tomas", "priya"].map((who) => [who, held(who).length, facts(who)])).toEqual([["nora", 10, 72], ["tomas", 8, 51], ["priya", 8, 62]]);
    for (const who of ["nora", "tomas", "priya"]) expect(new Set(held(who).map((c) => (c.frontmatter.generated as { by: string }).by))).toEqual(new Set([`human:${who}`]));
    // the account lead holds the client, the architect the last job's logs, the sales lead what was bid, delivered and paid
    for (const rel of ["evidence/nora/larkmoor-request-log.md", "evidence/tomas/port-wren-2025-build-log.md", "evidence/priya/bid-register.md", "evidence/priya/rebuilds-delivered.md"]) expect(getConcept(b, rel)).toBeTruthy();
    // an agent is whose it is because that person asked: every file one of the three agents wrote, anywhere in the
    // brain, names who asked for it, and each agent was only ever asked by one person
    const asked = new Map<string, Set<string>>();
    const noAsk: string[] = [];
    for (const c of b.concepts) {
      const by = (c.frontmatter.generated as { by?: string } | undefined)?.by;
      if (!by || !Object.values(AGENT).includes(by)) continue;
      const ask = ((c.frontmatter.sources ?? []) as Src[]).find((s) => s["x-animamesh-role"] === "intent");
      if (!ask || typeof ask.author !== "string") noAsk.push(c.relPath);
      else asked.set(by, (asked.get(by) ?? new Set()).add(ask.author));
    }
    expect(noAsk).toEqual([]);
    expect(Object.fromEntries([...asked].map(([k, v]) => [k, [...v]]))).toEqual({ [AGENT.priya]: ["human:priya"], [AGENT.tomas]: ["human:tomas"], [AGENT.nora]: ["human:nora"] });
  });

  it("each claims file has one owner: it names the agent that wrote it, no agent reviews its own, and all twenty-six claims are whole", async () => {
    const b = await team();
    // the account lead's agent wrote what we may say about the client, the architect's the approach and the estimate,
    // the sales lead's the experience, the price and what the proposal argues
    expect(Object.fromEntries(Object.entries(FILES).map(([k, rel]) => [k, writer(b, rel)]))).toEqual({ C: AGENT.nora, A: AGENT.tomas, E: AGENT.tomas, Q: AGENT.priya, PR: AGENT.priya, T: AGENT.priya });
    // a ring: the sales lead's agent reviews the account lead's file, hers the architect's two, his the sales lead's two
    expect([writer(b, REVIEW.C), writer(b, REVIEW.AE), writer(b, REVIEW.QP), writer(b, REVIEW.T)]).toEqual([AGENT.priya, AGENT.nora, AGENT.tomas, AGENT.nora]);
    const reviewed = (rel: string) => sourcesOf(b, rel).map((s) => String(s.resource)).filter((r) => r.endsWith("-claims.md") && !r.startsWith("/")).map((r) => `${P}${r}`);
    for (const rel of Object.values(REVIEW)) for (const file of reviewed(rel).filter((f) => f !== FILES.C || rel === REVIEW.C)) expect(writer(b, file), `${rel} reviews ${file}`).not.toBe(writer(b, rel));
    const plan = await cli("okf", "claims", "plan", "--instance", TEAM);
    for (const [file, n] of [[FILES.C, 6], [FILES.A, 3], [FILES.E, 5], [FILES.Q, 4], [FILES.PR, 5], [FILES.T, 3]] as const) {
      expect(plan.out).toContain(`sections   ${file}: ${n} claim(s), all complete`);
      expect((await cli("okf", "claims", "check", file, "--shape", "--instance", TEAM)).code).toBe(0);
    }
    expect(plan.out).not.toContain("name no claims");
    // each owner signed their own file and a second person read each
    const readBy = (rel: string) => (getConcept(b, rel)!.frontmatter.verified as { by: string }[]).map((v) => v.by);
    expect(Object.fromEntries(Object.entries(FILES).map(([k, rel]) => [k, readBy(rel)]))).toEqual({ C: ["human:nora", "human:priya"], A: ["human:tomas", "human:nora"], E: ["human:tomas", "human:nora"], Q: ["human:priya", "human:tomas"], PR: ["human:priya", "human:tomas"], T: ["human:priya", "human:nora"] });
    expect((await cli("okf", "trust", "--instance", TEAM)).out).toMatch(/tiers: +6 human-reviewed/);
  });

  it("most claims stand on one person's evidence, a named few combine, and the price reaches all three and the client", async () => {
    const b = await team();
    expect(table(b, FILES.C)).toEqual(["C1: nora", "C2: nora", "C3: nora", "C4: nora", "C5: nora, the request", "C6: nora"]);
    // two people's evidence under one claim: the order of the work, on the architect's word and the sales lead's register
    expect(table(b, FILES.A)).toEqual(["A1: tomas", "A2: priya, tomas", "A3: tomas"]);
    // and the share of pages moved by hand, on the architect's log and the account lead's count
    expect(table(b, FILES.E)).toEqual(["E1: the client", "E2: tomas", "E3: nora, tomas", "E4: tomas", "E5: nora, the client, tomas"]);
    expect(table(b, FILES.Q)).toEqual(["Q1: priya", "Q2: priya, the request", "Q3: priya", "Q4: priya"]);
    // the price and the date are built on claims, and so is each thing the proposal argues
    expect(table(b, FILES.PR)).toEqual(["P1: priya", "P2: priya", "P3: priya", "P4: claims, priya", "P5: claims, the request"]);
    expect(table(b, FILES.T)).toEqual(["T1: claims, the request", "T2: claims, the request", "T3: claims, the request"]);
    // followed down through the claims they take
    expect(table(b, FILES.PR, true).slice(3)).toEqual(["P4: nora, priya, the client, tomas", "P5: nora, priya, the client, the request, tomas"]);
    expect(table(b, FILES.T, true)).toEqual(["T1: nora, the request", "T2: priya, the request", "T3: nora, priya, the request, tomas"]);
    // what a person only knows goes in as their own word: each of the three has one
    const own = (rel: string) => sourcesOf(b, rel).filter((s) => s["x-animamesh-role"] === "evidence" && typeof s.author === "string").map((s) => [s.id, s.author]);
    expect([own(FILES.C), own(FILES.A), own(FILES.E), own(FILES.Q), own(FILES.PR), own(FILES.T)]).toEqual([[["dealers-2024", "human:nora"]], [["order", "human:tomas"]], [], [["reference-call", "human:priya"]], [["lowest", "human:priya"]], []]);
    // one screen: under one assumption, records from two people's folders
    const report = await cli("okf", "claims", "report", FILES.E, "--instance", TEAM);
    expect(report.out).toContain("  E3. About one page in eight has to be moved by hand\n     sourced <- [^content-log] evidence: /evidence/tomas/port-wren-2025-content-log.md (sourced); [^scripts] evidence: /evidence/tomas/content-scripts.md (sourced); [^pages] evidence: /evidence/nora/larkmoor-pages-opened.md (sourced)");
  });

  it("an assumption is a claim, the request is evidence, and the engine reads how strong each claim is", async () => {
    const b = await team();
    const read = (rel: string) => claimTiers(b, rel)!.map((t) => [t.claim.id, t.tier, t.confirmedBy]);
    // records; a record beside a person's own word
    expect(claimTiers(b, FILES.C)!.map((t) => t.tier)).toEqual(["sourced", "sourced", "sourced", "sourced", "sourced", "stated"]);
    expect(claimTiers(b, FILES.A)!.map((t) => t.tier)).toEqual(["sourced", "stated", "sourced"]);
    expect(claimTiers(b, FILES.Q)!.map((t) => t.tier)).toEqual(["sourced", "sourced", "sourced", "sourced"]);
    // a record; a working from records that a person checked
    expect(read(FILES.E)).toEqual([["E1", "sourced", []], ["E2", "inferred", ["human:tomas"]], ["E3", "sourced", []], ["E4", "sourced", []], ["E5", "inferred", ["human:tomas"]]]);
    expect(read(FILES.PR)).toEqual([["P1", "sourced", []], ["P2", "stated", []], ["P3", "sourced", []], ["P4", "inferred", ["human:priya"]], ["P5", "inferred", ["human:tomas"]]]);
    // a claim built on claims reads inferred, with the people who checked the step
    expect(read(FILES.T)).toEqual([["T1", "inferred", ["human:nora"]], ["T2", "inferred", ["human:priya"]], ["T3", "inferred", ["human:tomas", "human:nora"]]]);
    // a requirement of the request stands under a claim beside a person's records
    expect(claimTiers(b, FILES.C)!.find((t) => t.claim.id === "C5")!.sources.map((s) => [s.id, s.resource, s.role])).toEqual([["rfp", "rfp.md", "evidence"], ["team", "/evidence/nora/larkmoor-web-team.md", "evidence"], ["update-2024", "/evidence/nora/larkmoor-2024-catalogue-update.md", "evidence"]]);
    // every checked working names who checked it
    const checked = (rel: string) => sourcesOf(b, rel).filter((s) => s["x-animamesh-confirmed"]).map((s) => [s.id, (s["x-animamesh-confirmed"] as { by: string }).by]);
    expect(checked(FILES.E)).toEqual([["per-component", "human:tomas"], ["work-sum", "human:tomas"]]);
    expect(checked(FILES.PR)).toEqual([["price-sum", "human:priya"], ["weeks", "human:tomas"]]);
    expect(checked(FILES.T)).toEqual([["know", "human:nora"], ["done", "human:priya"], ["build", "human:tomas"], ["fit", "human:nora"]]);
    expect((await cli("okf", "claims", "report", FILES.PR, "--instance", TEAM)).out).toContain("weakest: inferred (2 sourced, 1 stated, 2 inferred, 0 unknown).");
  });

  it("claims built on claims: each names the claims it takes, and the engine prints them and where each claim went", async () => {
    const b = await team();
    const went = (rel: string) => Object.fromEntries(claimTiers(b, rel)!.map((t) => [t.claim.id, t.usedBy!.map((u) => u.replace(P, ""))]));
    // every assumption reaches the client in section 6, and the work goes to the price file
    expect(went(FILES.E)).toEqual({ E1: ["section-6-assumptions.md"], E2: ["section-6-assumptions.md"], E3: ["section-6-assumptions.md"], E4: ["section-6-assumptions.md"], E5: ["price-claims.md"] });
    expect(went(FILES.PR)).toMatchObject({ P4: ["section-1-summary.md", "section-5-price-and-schedule.md"], P5: ["section-1-summary.md", "section-5-price-and-schedule.md"] });
    // the order of the work is taken by a claim in each of two other files and by two sections
    expect(went(FILES.A).A2).toEqual(["argument-claims.md", "price-claims.md", "section-4-approach.md", "section-6-assumptions.md"]);
    expect(went(FILES.T)).toEqual({ T1: ["section-1-summary.md"], T2: ["section-1-summary.md"], T3: ["section-1-summary.md"] });
    const price = await cli("okf", "lineage", FILES.PR, "--instance", TEAM);
    for (const line of [`<- evidence: ${FILES.E}  [claim E5]`, `<- evidence: ${FILES.A}  [claim A2]`, `<- evidence: ${FILES.Q}  [claim Q2]`]) expect(price.out).toContain(line);
    const argued = await cli("okf", "lineage", FILES.T, "--instance", TEAM);
    for (const line of [`<- evidence: ${FILES.C}  [claims C1, C2, C3]`, `<- evidence: ${FILES.C}  [claims C4, C5, C6]`, `<- evidence: ${FILES.Q}  [claims Q1, Q3, Q4]`, `<- evidence: ${FILES.A}  [claims A1, A2, A3]`]) expect(argued.out).toContain(line);
    // what the engine does coarsely today: a claims file taken as a source prints at that file's weakest claim.
    // C1 to C3 are all sourced, and the file they are in holds one stated claim
    expect(claimTiers(b, FILES.T)![0]!.sources.find((s) => s.id === "client")!.tier).toBe("stated");
    expect(claimTiers(b, FILES.C)!.slice(0, 3).map((t) => t.tier)).toEqual(["sourced", "sourced", "sourced"]);
  });

  it("text reused from an old proposal: cited as prior on its own line, never the support", async () => {
    const b = await team();
    const sections = [...claimSectionsOf(getConcept(b, FILES.Q)!), ...claimSectionsOf(getConcept(b, FILES.A)!)];
    const reused = sections.filter((x) => x.otherIds.includes("old-proposal"));
    expect(reused.map((x) => x.id)).toEqual(["Q2", "A1"]);
    // what supports each is a record, not what the firm said last year
    expect(reused.map((x) => x.ids)).toEqual([["team", "rfp"], ["launch", "launch-day"]]);
    const tree = await cli("okf", "lineage", FILES.Q, "--instance", TEAM);
    expect(tree.out).toContain("<- prior: library/2025-port-wren/proposal.md");
    // a sentence copied over with nothing but the old proposal behind it is not a claim yet, and code says so
    const dir = copy();
    const file = path.join(dir, "bundle", FILES.Q);
    const text = readFileSync(file, "utf8");
    const evidence = /- Evidence: Priya's record of the delivery team[\s\S]*?\[\^rfp\]\n/;
    expect(text).toMatch(evidence);
    writeFileSync(file, text.replace(evidence, ""));
    // the message quotes the first sixty characters of the claim
    expect(await validate(dir)).toContain('animamesh/claim-incomplete @ pursuits/2026-larkmoor-website/qualifications-claims.md — claim Q2 ("Fernhill has ten front-end engineers and six content special"): no Evidence line');
  });

  it("challenged: a plan the client would refuse, a date three weeks early, and a claim answered with new evidence", async () => {
    const b = await team();
    // corrected by the person who knew: the season is in the account lead's record and nowhere in the request
    const ae = getConcept(b, REVIEW.AE)!;
    expect(ae.body).toContain("| A1 | fix | R1 | It puts the support section live in week 12, as a trial of the redirect map. Week 12 from 2027-01-11 begins on 2027-03-29, inside the season in which nothing goes live at Larkmoor.[^year]");
    expect(sourcesOf(b, REVIEW.AE).map((s) => s.resource)).toContain("/evidence/nora/larkmoor-year.md");
    expect(getConcept(b, `${P}rfp.md`)!.body).not.toMatch(/March|season/);
    // caught before it went out: a number borrowed with a sentence from last year's proposal
    const qp = getConcept(b, REVIEW.QP)!;
    expect(qp.body).toContain("| P5 | fix | R1 | It divides the content work among nine content specialists and arrives at 25 weeks.");
    const record = getConcept(b, "evidence/priya/delivery-team.md")!;
    expect(record.frontmatter["x-animamesh-history"]).toEqual([{ as_of: "2025-05-01", was: "Fernhill has ten front-end engineers and nine content specialists.", sources: ["roster-2025"] }]);
    // answered with evidence: the reference claim rested on a phone call, and now rests on a record its owner put in
    const q3 = claimTiers(b, FILES.Q)!.find((t) => t.claim.id === "Q3")!;
    expect(q3.tier).toBe("sourced");
    expect(q3.sources.map((s) => s.id)).toEqual(["reference"]);
    expect(qp.body).toContain("| Q3 | fix | R5 | It rests on one person's account of a phone call.");
    // as it stood before she got it in writing: the same claim on her word alone reads stated
    const dir = copy();
    const file = path.join(dir, "bundle", FILES.Q);
    const text = readFileSync(file, "utf8");
    const now = /- Evidence: the head of digital wrote on 2026-10-15[\s\S]*?\[\^reference\]\n/;
    expect(text).toMatch(now);
    writeFileSync(file, text.replace(now, "- Evidence: Priya called the head of digital on 2026-10-09, who agreed\n  to be named.[^reference-call]\n"));
    const before = claimTiers(await loadBundle(path.join(dir, "bundle")), FILES.Q)!.find((t) => t.claim.id === "Q3")!;
    expect(before.tier).toBe("stated");
    // narrowed to what can be shown
    expect(getConcept(b, REVIEW.C)!.body).toContain("| C3 | narrow | R4 | It says the regional sites hold about 5,000 pages.");
    expect(getConcept(b, REVIEW.T)!.body).toContain("| T1 | narrow | R4 | It says Fernhill knows the site better than any other bidder.");
  });

  it("one proposal from three people: whose evidence, whose claims and whose sections", async () => {
    const b = await team();
    // the whole proposal is the six sections in order, and no sentence of its own
    const page = getConcept(b, PROPOSAL)!;
    const sources = page.frontmatter.sources as { id: string; resource: string }[];
    expect(sources.filter((s) => s.resource.startsWith("section-")).map((s) => `${P}${s.resource}`)).toEqual([1, 2, 3, 4, 5, 6].map(SECTION));
    expect(page.body).not.toContain(">");
    const rows = credit(b, PROPOSAL)!;
    expect(rows.filter((r) => r.kind === "person").map((r) => r.actor).sort()).toEqual(["human:nora", "human:priya", "human:tomas"]);
    const wrote = (actor: string) => [...rows.find((r) => r.actor === actor)!.wrote].sort();
    // evidence: every record a person wrote that the proposal rests on is in their own folder, or is last year's
    for (const who of ["nora", "tomas", "priya"]) expect(wrote(`human:${who}`).filter((f) => f.startsWith("evidence/")).every((f) => f.startsWith(`evidence/${who}/`))).toBe(true);
    expect(wrote("human:nora").length).toBe(9);
    expect(wrote("human:tomas").filter((f) => f.startsWith("evidence/")).length).toBe(7);
    expect(wrote("human:priya").filter((f) => f.startsWith("evidence/")).length).toBe(7);
    // claims and what goes out: each agent wrote its owner's claims files and drafted from them
    expect(wrote(AGENT.priya)).toEqual([`${P}addendum-1.md`, FILES.T, `${P}inventory.md`, FILES.PR, PROPOSAL, FILES.Q, `${P}rfp.md`, SECTION(1), SECTION(3), SECTION(5)].sort());
    expect(wrote(AGENT.tomas)).toEqual(["library/2025-port-wren/lessons.md", FILES.A, FILES.E, SECTION(4), SECTION(6)].sort());
    expect(wrote(AGENT.nora)).toEqual([FILES.C, SECTION(2)].sort());
    // the letter to the client is not upstream of the proposal, so it is pinned here: the sales lead's agent drafted it
    expect(writer(b, `${P}questions-to-larkmoor.md`)).toBe(AGENT.priya);
    // one screen: the proposal, its sections, and the claims each took from whose file
    const tree = await cli("okf", "lineage", PROPOSAL, "--depth", "2", "--instance", TEAM);
    for (const line of [
      `  <- evidence: ${SECTION(1)}`,
      `     <- evidence: ${FILES.T}  [claims T1, T2, T3]`,
      `     <- evidence: ${FILES.PR}  [claims P4, P5]`,
      `     <- evidence: ${FILES.C}  [claims C1, C2, C3]`,
      `     <- evidence: ${FILES.Q}  [claims Q1, Q2, Q3, Q4]`,
      `     <- evidence: ${FILES.C}  [claims C4, C5, C6]`,
      `     <- evidence: ${FILES.PR}  [claims P1, P4, P5]`,
      `     <- evidence: ${FILES.E}  [claims E1, E2, E3, E4]`,
      `     <- evidence: ${FILES.A}  [claim A2]`,
    ]) expect(tree.out).toContain(line);
    const roll = await cli("okf", "credit", PROPOSAL, "--instance", TEAM);
    expect(roll.out.split("\n").filter((l) => /^\| (human:|[a-z-]+\/)/.test(l)).length).toBe(6);
    // the price section, back to all three people's folders
    const walk = await cli("okf", "lineage", SECTION(5), "--depth", "4", "--instance", TEAM);
    for (const mine of ["evidence/tomas/port-wren-2025-build-log.md", "evidence/nora/larkmoor-pages-opened.md", "evidence/priya/rate-card.md"]) expect(walk.out).toContain(`<- evidence: ${mine}`);
  });

  it("the client's answer: one fact changed, and the brain names the file, the claims and exactly what was built on it", async () => {
    const b = await team();
    const report = flaggedReport(b);
    expect(report.flagged.map((f) => f.path)).toEqual([FILES.E]);
    const edge = report.flagged[0]!.edges.find((e) => e.target === `${P}inventory.md`)!;
    expect(edge.factChanged).toEqual({ citedAsOf: "2026-10-05", currentAsOf: "2026-10-21", was: "The site is 14,000 pages, 300 web components and 49,000 assets." });
    // the count and the work footnote it; the hours, the share and the rates of work do not
    expect(claimSectionsOf(getConcept(b, FILES.E)!).filter((x) => x.ids.includes("inventory")).map((x) => x.id)).toEqual(["E1", "E5"]);
    // the price file took the work, sections 1 and 5 took the price and the date, section 6 the assumptions, and two
    // reviews read them. The claims about the client, the approach, the experience and what the proposal argues are
    // left alone, and so are sections 2, 3 and 4 and the other two reviews
    expect(report.builtOn.map((x) => x.path).sort()).toEqual([REVIEW.AE, REVIEW.QP, FILES.PR, PROPOSAL, SECTION(1), SECTION(5), SECTION(6)].sort());
    expect(report.builtOn.find((x) => x.path === SECTION(1))!.through).toEqual([SECTION(1), FILES.PR, FILES.E]);
    expect(report.builtOn.find((x) => x.path === PROPOSAL)!.through).toEqual([PROPOSAL, SECTION(6), FILES.E]);
    // the team knew the count was short before the answer came: the account lead's record says so, and the limit is under E1
    expect(getConcept(b, "evidence/nora/larkmoor-regional-sites.md")!.body).toContain("None of the eleven is listed in attachment B of the\nrequest.[^attachment]");
    expect(claimSectionsOf(getConcept(b, FILES.E)!)[0]!.limitsIds).toEqual(["regional"]);
    const all = await cli("okf", "lineage", "--flagged", "--instance", TEAM);
    expect(all.out).toMatch(/^1 flagged edge\(s\) in 1 concept\(s\); 7 built on them; .*; 0 external evidence citation\(s\) with no read date/m);
  });

  it("working the new count through: the price file flags next, one file's sign-offs stop counting, and five files keep theirs", async () => {
    const dir = copy();
    const file = path.join(dir, "bundle", FILES.E);
    let text = readFileSync(file, "utf8");
    // only what the engine reads is changed here; a person would redo the arithmetic in the Evidence lines too
    for (const [old, now] of [
      ['generated: { by: codex/gpt-6, at: "2026-10-15T15:05:00-04:00" }', 'generated: { by: codex/gpt-6, at: "2026-10-22T10:00:00-04:00" }'],
      ["date: 2026-10-15\n", "date: 2026-10-22\n"],
      ["inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05", "inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-21"],
      [', x-animamesh-confirmed: { by: human:tomas, at: "2026-10-15T16:40:00-04:00" }', ""],
      ["## E1. The site is 14,000 pages, 300 web components and 49,000 assets", "## E1. The site is 20,000 pages, 300 web components and 70,000 assets"],
      ["attachment B of the request, counts\n  14,000 pages, 300 web components and 49,000 assets.[^inventory]", "as raised by its addendum of 2026-10-21,\n  counts 20,000 pages, 300 web components and 70,000 assets.[^inventory]"],
      ["- Confirmed: Tomas 2026-10-15\n\n## E2.", "- Confirmed: not yet. Changed 2026-10-22 (was 14,000 pages and 49,000\n  assets, confirmed by Tomas 2026-10-15).\n\n## E2."],
      ["## E5. The work is 900 days of engineering and 294 days of content work", "## E5. The work is 900 days of engineering and 420 days of content work"],
      ["- Confirmed: Tomas 2026-10-15\n\n[^inventory]:", "- Confirmed: not yet. Changed 2026-10-22 (was 294 days of content\n  work).\n\n[^inventory]:"],
    ] as const) {
      expect(text.split(old).length, old).toBe(2);
      text = text.replace(old, now);
    }
    writeFileSync(file, text);
    expect(await validate(dir)).toMatch(/PASS .* 0 error\(s\), 0 warning\(s\)/);
    // a corrected number is not a loss: the shape check passes
    expect((await cli("okf", "claims", "check", FILES.E, "--shape", "--instance", dir)).code).toBe(0);
    const b = await loadBundle(path.join(dir, "bundle"));
    const after = flaggedReport(b);
    // the estimate is current again, and the flag has moved one step: to the file that took the work, and to the
    // section that took the assumptions
    expect(after.flagged.map((f) => f.path)).toEqual([FILES.PR, SECTION(6)]);
    // sections 1 and 5 restate the price and the date, so they wait on the price file; the proposal page waits on its sections
    expect(after.builtOn.map((x) => x.path).sort()).toEqual([REVIEW.QP, PROPOSAL, SECTION(1), SECTION(5)].sort());
    // the estimate was rewritten after its two checks, so neither counts; the other five files are untouched
    expect((await cli("okf", "trust", "--instance", dir)).out).toMatch(/tiers: +5 human-reviewed/);
    // the check of the old sum went with it; the check of the hours for a component, from the build log, still stands
    expect(sourcesOf(b, FILES.E).filter((s) => s["x-animamesh-confirmed"]).map((s) => s.id)).toEqual(["per-component"]);
    // E2 to E4 still carry the confirmations their owner gave: nothing under them changed
    expect(text).toContain("- Confirmed: Tomas 2026-10-15\n\n## E3.");
    expect(text).toContain("- Confirmed: Tomas 2026-10-15; Nora 2026-10-15, for the count of pages\n\n## E4.");
  });

  it("dreaming in the background: last year's notes are one page, and that page and the account lead's record are why the question was asked", async () => {
    const b = await team();
    const lessons = getConcept(b, "library/2025-port-wren/lessons.md")!;
    expect(lessons.frontmatter["memory-layer"]).toBe("semantic");
    for (const note of ["2025-06-20-kickoff-notes.md", "2025-09-05-midpoint-notes.md", "2025-11-18-closeout-call-notes.md"]) {
      expect(getConcept(b, `library/2025-port-wren/${note}`)!.frontmatter).toMatchObject({ status: "deprecated", superseded_by: "lessons.md" });
    }
    const letter = await cli("okf", "lineage", `${P}questions-to-larkmoor.md`, "--depth", "2", "--instance", TEAM);
    expect(letter.out).toContain("<- evidence: evidence/nora/larkmoor-regional-sites.md");
    expect(letter.out).toContain("<- guidance: library/2025-port-wren/lessons.md");
    expect(letter.out).toContain("<- prior: library/2025-port-wren/2025-09-05-midpoint-notes.md");
    // this pursuit's own notes wait: the proposal is still moving
    const out = mkdtempSync(path.join(tmpdir(), "sample-team-dream-"));
    temps.push(out);
    const plan = await cli("okf", "dream", "plan", "--instance", TEAM, "--today", "2026-10-22", "--baseline-out", path.join(out, "copy"));
    expect(plan.out).toMatch(/pursuits\/2026-larkmoor-website\/ \(2 note\(s\), \d+ words\) - recent/);
    expect(plan.out).toContain("1 dream page(s) (memory-layer: semantic)");
  });

  /**
   * docs/proposal-mind-map.svg and .html are drawn from the same figures as
   * the sample. The page carries what it shows for each claim as data, in the
   * words of the files, and that is held to the files here: a picture that
   * drifts from the brain is worse than no picture. The labels on the picture
   * itself are short forms.
   */
  it("the mind map stays true to the sample: each claim on the page, its argument, limits, facts and lines are in the files", async () => {
    const b = await team();
    const html = readFileSync(path.join(ROOT, "docs/proposal-mind-map.html"), "utf8");
    const svg = readFileSync(path.join(ROOT, "docs/proposal-mind-map.svg"), "utf8");
    // one self-contained file each: nothing is fetched from the network
    for (const doc of [html, svg]) {
      expect(doc).not.toMatch(/(?:src|href)=["']https?:/);
      expect(doc).not.toMatch(/\bfetch\(|XMLHttpRequest|@import|url\(/);
    }
    type Shown = { title: string; file: string; evidence: { path: string; fact: string; kind: string }[]; takes: string[]; answers: string[]; argument: string; limits: string; reads: string; sections: string[] };
    const data = JSON.parse(/<script id="sample-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)![1]!) as { meta: { people: Record<string, { facts: number; records: number }>; claims: number; ring: string[]; asks: string[] }; claims: Record<string, Shown> };
    const ids = Object.values(FILES).flatMap((rel) => claimSectionsOf(getConcept(b, rel)!).map((x) => x.id));
    expect(Object.keys(data.claims).sort()).toEqual([...ids].sort());
    expect(data.meta.claims).toBe(26);
    const tiers = new Map(Object.values(FILES).flatMap((rel) => claimTiers(b, rel)!.map((t) => [t.claim.id!, t.tier] as const)));
    const request = getConcept(b, `${P}rfp.md`)!.body;
    for (const [id, shown] of Object.entries(data.claims)) {
      const rel = `${P}${shown.file}`;
      const x = claimSectionsOf(getConcept(b, rel)!).find((s) => s.id === id)!;
      expect(shown.title, id).toBe(x.text);
      expect(squash(shown.argument), id).toBe(squash(x.argument));
      expect(squash(shown.limits), id).toBe(squash(x.limits));
      expect(shown.reads, id).toBe(tiers.get(id));
      // everything under a claim is in the words of the file it names: a line of a person's record, a person's own
      // word as the claims file's source has it, a numbered line of the request, the client's count then and now
      for (const e of shown.evidence) {
        const c = getConcept(b, e.path)!;
        if (e.kind === "word") expect(sourcesOf(b, e.path).some((s) => typeof s.author === "string" && String(s.resource).endsWith(`: ${e.fact}`)), `${id}: ${e.fact}`).toBe(true);
        else if (e.kind === "count") expect((c.frontmatter["x-animamesh-history"] as { was: string }[])[0]!.was, id).toBe(e.fact);
        else expect(squash(c.body), `${id}: ${e.fact}`).toContain(squash(e.fact).replace(/\.$/, ""));
      }
      expect(shown.evidence.every((e) => ["record", "word", "request", "count", "changed"].includes(e.kind)), id).toBe(true);
      // a line into a claim is a claim id named in its Evidence or Argument line
      const named = [...new Set([...`${x.evidence.join(" ")} ${x.argument ?? ""}`.matchAll(/\(([A-Z]\d)\)/g)].map((m) => m[1]!))].filter((n) => n !== id);
      expect(shown.takes, id).toEqual(named);
      // and where a claim is built on another file's claims, that file's source entry names the same ones
      const viaFiles = sourcesOf(b, rel).filter((s) => x.ids.includes(String(s.id)) && s["x-animamesh-claims"]).flatMap((s) => s["x-animamesh-claims"] as string[]);
      for (const t of viaFiles) expect(shown.takes, `${id} takes ${t}`).toContain(t);
      // the asks it answers are its Serves line, and each is a numbered line of the request
      expect(shown.answers, id).toEqual(squash(x.serves).match(/\b[45]\.\d\b/g) ?? []);
      for (const n of shown.answers) expect(request).toContain(`**${n}**`);
      // the sections it goes out in are the ones whose sources name it
      const out = [1, 2, 3, 4, 5, 6].filter((n) => sourcesOf(b, SECTION(n)).some((s) => `${P}${String(s.resource)}` === rel && ((s["x-animamesh-claims"] as string[] | undefined) ?? []).includes(id)));
      expect(shown.sections.map((s) => Number(s.split(" ")[0])), id).toEqual(out);
      expect(svg, id).toContain(`>${id}</tspan>`);
    }
    for (const n of data.meta.asks) expect(request).toContain(`**${n}**`);
    // the five things in the ring are the three things argued, the price and the date
    expect(data.meta.ring).toEqual(["T1", "T2", "T3", "P4", "P5"]);
    // how much each person holds is counted from their folder
    for (const who of ["nora", "tomas", "priya"]) {
      const held = b.concepts.filter((c) => c.relPath.startsWith(`evidence/${who}/`) && !c.relPath.endsWith("index.md"));
      expect(data.meta.people[who], who).toMatchObject({ records: held.length, facts: held.reduce((n, c) => n + (c.body.match(/\[\^[a-z0-9-]+\](?!:)/g) ?? []).length, 0) });
    }
    // the page and the picture are the same drawing
    expect(html).toContain(svg.slice(svg.indexOf("<title>"), svg.indexOf("</svg>")));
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

