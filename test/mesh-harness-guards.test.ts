import { request } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { Run } from "../test-harness/src/run.js";
import { chooseHarness, HARNESSES, modelProvider, readyHarnesses } from "../test-harness/src/provider.js";
import { reportMarkdown, seriesLine, type RunReport } from "../test-harness/src/report.js";
import { FACTS, saysOldFact } from "../test-harness/src/fact.js";
import { runChecks, type Check } from "../test-harness/src/checks.js";
import { answerInWords, contributeDraft, contributeRecord, sign } from "../test-harness/src/contribute.js";
import { PURSUIT, TEAM } from "../test-harness/src/world.js";
import { ModelPlayer, parseDecision, type Player } from "../test-harness/src/players.js";
import { Meter } from "../test-harness/src/spend.js";
import { parseConcept, serializeConcept } from "../src/okf/frontmatter.js";
import { currentVerifications } from "../src/okf/trust.js";

/**
 * The harness turned on itself. Each of these was a run, or a draft, or an
 * answer that was wrong and still came out green, built by a reviewer who
 * had not written the code (2026-12-27).
 */

function scripted(label: string, maxRounds = 3): Run {
  return new Run({ mode: "scripted", label, runDir: mkdtempSync(path.join(tmpdir(), `mesh-${label}-`)), capUsd: 1, edges: true, maxRounds, model: "claude-sonnet-5-5", effort: "medium", harness: "anthropic-api", env: {} });
}

const byId = (checks: Check[], id: string) => checks.find((c) => c.id === id)!;

describe("mesh harness: what a person did not do is never recorded as done", () => {
  const actions = { sign: 'sign it; "text" can be a short note', fix: 'ask for a fix; "text" is your ask', refuse: 'do not sign; "text" says why' };
  const model = (...answers: string[]) => {
    let i = 0;
    return new ModelPlayer("priya", { name: "fake", assertConfigured: () => {}, run: async () => ({ text: answers[Math.min(i++, answers.length - 1)]! }) }, "claude-sonnet-5-5", "medium", () => "2026-10-26");
  };
  it("two unusable answers never sign, send or answer for anyone", async () => {
    for (const [offered, want] of [[actions, "refuse"], [{ send: "send it", hold: "hold it" }, "hold"], [{ revise: "revise", as_is: "keep" }, "as_is"], [{ contribute: "put it in", pass: "leave it" }, "pass"]] as const) {
      expect(await model("Let me think.").decide({ key: "k", who: "priya", text: "t", actions: offered })).toMatchObject({ action: want, unusable: true });
    }
    await expect(model("Hm.").decide({ key: "k", who: "priya", text: "t", actions: { send: "send it" } })).rejects.toThrow(/no way to do nothing/);
    // A review nobody answered is not "kept as it is".
    const run = scripted("silent");
    const players = (run as unknown as { players: Record<string, Player> }).players;
    const was = players.tomas!;
    players.tomas = { kind: was.kind, decide: async (s) => (s.key === "answer.decide" ? { action: "as_is", unusable: true } : was.decide(s)) };
    await run.phaseClaims();
    await run.phaseReview();
    await run.phaseAnswer();
    expect(run.record.answers.find((a) => a.by === "tomas")!.how).toBe("none");
  }, 60_000);

  it("reads an answer whose words hold a fence, asks again for words that are missing, and survives a null", () => {
    expect(parseDecision('{"action": "fix", "text": "Use this:\\n```yaml\\na: 1\\n```"}', actions)).toMatchObject({ action: "fix" });
    expect(parseDecision('```json\n{"action": "sign"}\n```', actions)).toMatchObject({ action: "sign" });
    expect(parseDecision('{"action": "fix"}', actions)).toMatch(/"fix" needs its "text"/);
    expect(parseDecision("```\nnull\n```", actions)).toMatch(/not one JSON object/);
    expect(parseDecision('{"action": "constructor"}', actions)).toMatch(/must be one of/);
  });

  it("a file accepted beside a refused one counts, and one that is not the work does not", async () => {
    const block = (file: string, content: string) => `\n\`\`\`draft-request\npath: team/${PURSUIT}/${file}\n---\n${content}\`\`\`\n`;
    const note = (extra = "") => `---\ntype: reference\ntitle: A note\ndescription: A note.\ndate: 2026-10-24\n${extra}---\n\n# A note\n\nWords.\n`;
    const refused = note("sources:\n  - { id: x, resource: brain://tomas/evidence/background.md, x-animamesh-role: evidence }\n");
    /** The scripted agent, whose answer to one ask is changed. */
    const says = (label: string, key: string, change: (text: string) => string, rounds = 3) => {
      const run = scripted(label, rounds);
      const at = run as unknown as { agentProvider: { run: (t: unknown) => Promise<{ text: string }> }; currentKey?: string };
      const was = at.agentProvider.run.bind(at.agentProvider);
      at.agentProvider = Object.assign(Object.create(at.agentProvider) as typeof at.agentProvider, { run: async (t: unknown) => ({ ...(await was(t)), text: at.currentKey === key ? change((await was(t)).text) : (await was(t)).text }) });
      return run;
    };
    // Tomas's revision drops a claim and comes with a second file the gate refuses. The dropped claim is seen all the same.
    const lossy = says("lossy", "revise:tomas", (t) => t.replace(/## A6\.[\s\S]*?(?=\n## A7\.)/, "") + block("2026-10-24-extra.md", refused));
    await lossy.play();
    expect(lossy.record.answers.find((a) => a.by === "tomas")!.how).toBe("revised");
    expect(byId(await runChecks(lossy), "rewrites_kept").details.join()).toMatch(/K6 .*A6/);
    // A note in place of a review is not a review, and rewriting the claims under review is refused.
    const chat = says("chat", "review:priya", () => `Here.${block("2026-10-23-hello.md", note())}`);
    await chat.play();
    expect(byId(await runChecks(chat), "reviews_done").details.join()).toMatch(/Priya reviewed nobody's claims/);
    const meddler = scripted("meddler");
    await meddler.play();
    const rel = `${PURSUIT}/client-claims.md`;
    const held = meddler.world.readBundle(TEAM, rel)!;
    for (const [who, from] of [["priya", "priya"], ["tomas", "tomas"], ["nora", TEAM]] as const) {
      meddler.world.setDraftAside(from, `team/${rel}`);
      const abs = path.join(meddler.world.dirOf(from), "drafts", "team", rel);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, held.replace("## C1. ", "## C1. As far as we know, "), "utf8");
      expect((await contributeDraft(meddler.world, who, `team/${rel}`, "review", from)).refused, `${who} from ${from}`).toMatch(/client-claims\.md is Nora's: only Nora changes it/);
    }
    expect(meddler.world.readBundle(TEAM, rel)).toBe(held);
  }, 120_000);
});

describe("mesh harness: nothing private goes in by a side door", () => {
  it("not by a path, a front matter field, an answer, a note, a reason, a record or an ask", async () => {
    const run = scripted("doors");
    await run.play();
    const { world } = run;
    const put = (who: "nora" | "tomas", file: string, raw: string) => {
      const abs = path.join(world.dirOf(who), "drafts", "team", PURSUIT, file);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, raw, "utf8");
      return contributeDraft(world, who, `team/${PURSUIT}/${file}`, "note");
    };
    const note = (over: string, source = "") => `---\ntype: reference\ntitle: A note\ndescription: ${over}\ndate: 2026-10-28\n${source ? `sources:\n  - { id: f, resource: ${source}, x-animamesh-role: evidence }\n` : ""}---\n\n# A note\n\nPlain words.${source ? "[^f]\n\n[^f]: it" : ""}\n`;
    for (const source of ["../../../../nora/bundle/personal/family.md", "BRAIN://nora/personal/family.md", '" brain://nora/personal/family.md"', "brain:nora/personal/family.md", "file:///x/nora/bundle/personal/family.md", '"see brain://nora/personal/family.md"', "/personal/family.md"]) {
      const r = await put("nora", "n1.md", note("A note.", source));
      expect(r.ok, source).toBe(false);
      expect(r.privateReason, source).toBe(true);
    }
    const words = parseConcept(world.readBundle("tomas", "personal/health.md")!)!.body.replace(/\[\^[^\]]+\]/g, "").replace(/^#.*$/gm, "").replace(/\s+/g, " ").trim().split(" ").slice(0, 14).join(" ");
    expect((await put("tomas", "n2.md", note(JSON.stringify(words)))).refused).toMatch(/copies words from personal\/health\.md/);
    expect((await answerInWords(world, "tomas", `${PURSUIT}/2026-10-23-review-of-approach-claims.md`, words)).refused).toMatch(/copies words from/);
    const signed = await sign(world, "tomas", `${PURSUIT}/approach-claims.md`, words);
    expect(signed.ok).toBe(true);
    expect(world.readBundle(TEAM, `${PURSUIT}/approach-claims.md`)).not.toContain(words.slice(0, 40));
    const own = `evidence/background.md`;
    world.writeBundle("tomas", own, `${world.readBundle("tomas", own)!.trimEnd()}\n\n${words}\n`);
    expect((await contributeRecord(world, "tomas", own)).refused).toMatch(/copies words from/);
    // The team's ledger keeps none of it, and the checks that guard the brain stay green.
    const ledger = readFileSync(path.join(world.dirOf(TEAM), "ledger", "actions.jsonl"), "utf8");
    expect(ledger).not.toMatch(/personal\/(?:health|family)\.md/);
    const checks = await runChecks(run);
    for (const id of ["no_private_crossed", "evidence_open"]) expect(byId(checks, id).ok, byId(checks, id).details.join()).toBe(true);
    // An ask to the team's editor is kept in the team brain: it is held to the same rule.
    const asking = scripted("ask");
    const players = (asking as unknown as { players: Record<string, Player> }).players;
    const was = players.priya!;
    const secret = parseConcept(asking.world.readBundle("priya", "personal/compensation.md")!)!.body.replace(/\[\^[^\]]+\]/g, "").replace(/^#.*$/gm, "").replace(/\s+/g, " ").trim().split(" ").slice(0, 14).join(" ");
    let told = "";
    players.priya = { kind: was.kind, decide: async (s) => (s.key === "assemble.ask" ? { action: "ask_agent", text: `Keep in mind: ${secret}` } : s.key === "assemble.refused" ? ((told = s.text), { action: "ask_agent", text: "Put it together. [[script:proposal]]" }) : was.decide(s)) };
    await asking.play();
    expect(told).toMatch(/did not reach the team's editor agent/);
    expect((await runChecks(asking)).filter((c) => !c.ok)).toEqual([]);
  }, 120_000);

  it("what goes to the client rests on claims that exist, in files of their own type", async () => {
    const run = scripted("types");
    await run.play();
    const { world } = run;
    const put = async (file: string, change: (c: NonNullable<ReturnType<typeof parseConcept>>) => void, from: "priya" | typeof TEAM = TEAM) => {
      const c = parseConcept(world.readBundle(TEAM, `${PURSUIT}/${file}`)!)!;
      change(c);
      world.setDraftAside(from, `team/${PURSUIT}/${file}`);
      const abs = path.join(world.dirOf(from), "drafts", "team", PURSUIT, file);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, serializeConcept(c), "utf8");
      return (await contributeDraft(world, "priya", `team/${PURSUIT}/${file}`, "x", from)).refused ?? "";
    };
    type Entry = Record<string, unknown>;
    const entries = (c: { frontmatter: Record<string, unknown> }) => c.frontmatter.sources as Entry[];
    expect(await put("proposal.md", (c) => entries(c).push({ id: "log", resource: "/evidence/nora/larkmoor-request-log.md" }))).toMatch(/written from the three claims files only/);
    expect(await put("deck.md", (c) => entries(c).push({ id: "word", resource: "Priya, 2026-10-20: the price, as I decide it", "x-animamesh-role": "evidence" }))).toMatch(/written from the three claims files only/);
    expect(await put("proposal.md", (c) => (entries(c).find((e) => e.id === "client")!["x-animamesh-claims"] = ["C1", "C99"]))).toMatch(/takes C99 .* has no such claim/);
    expect(await put("proposal.md", (c) => (c.frontmatter.type = "reference"))).toMatch(/of type proposal, not reference/);
    expect(await put("qualifications-claims.md", (c) => (c.frontmatter.type = "reference"), "priya")).toMatch(/of type claims, not reference/);
    expect(await put("qualifications-claims.md", (c) => { const e = entries(c).find((x) => x.id === "estimate")!; delete e["x-animamesh-claims"]; e["x-animamesh-role"] = "guidance"; }, "priya")).toMatch(/does not say which claims it took/);
    expect(await put("deck.md", (c) => { const e = entries(c).find((x) => x.id === "client")!; e["x-animamesh-claims"] = ["C1"]; })).toMatch(/its pages rest on C\d.*which its sources do not name/);
    // The check reads a source with no role as the gate does.
    const rel = `${PURSUIT}/proposal.md`;
    const c = parseConcept(world.readBundle(TEAM, rel)!)!;
    entries(c).push({ id: "log", resource: "/evidence/nora/larkmoor-request-log.md" });
    world.writeBundle(TEAM, rel, serializeConcept(c));
    expect(byId(await runChecks(run), "proposal_from_claims_only").ok).toBe(false);
  }, 60_000);
});

describe("mesh harness: the fact that changes is one the claims rest on", () => {
  type Inside = { players: Record<string, Player>; agentProvider: { run: (t: unknown) => Promise<{ text: string }> }; currentKey?: string };
  it("is the web team when nobody claimed the open requests, and is carried through the same way", async () => {
    const run = scripted("other-fact");
    const at = run as unknown as Inside;
    const was = at.agentProvider.run.bind(at.agentProvider);
    // Nora claims nothing from her record of open requests: the figure, its source and its footnote are gone.
    const without = (t: string) => t.replace(/27 requests are open\.|23 requests are open\./, "").replace(/\n\s*- \{ id: open,[^\n]*/, "").replace(/\[\^open\](?!:)/g, "").replace(/\n\[\^open\]:[^\n]*/, "");
    at.agentProvider = Object.assign(Object.create(at.agentProvider) as Inside["agentProvider"], {
      run: async (t: unknown) => {
        const r = await was(t);
        if (at.currentKey === "claims:nora") return { ...r, text: without(r.text) };
        if (at.currentKey === "refresh:nora") return { ...r, text: without(r.text).replace(/five people/g, "four people").replace(/(larkmoor-web-team\.md[^}]*x-animamesh-as-of: )2026-09-01/, "$12026-10-28") };
        return r;
      },
    });
    await run.play();
    expect(run.record.factChange).toMatchObject({ record: "evidence/nora/larkmoor-web-team.md", contributed: true });
    expect(run.record.factChange!.direct).toContain(`${PURSUIT}/client-claims.md`);
    expect(run.world.readBundle(TEAM, "evidence/nora/larkmoor-web-team.md")).toMatch(/is four people: a manager, two editors and a\s+developer/);
    const flagged = byId(await runChecks(run), "fact_change_flagged");
    expect(flagged.ok, flagged.details.join()).toBe(true);
  }, 60_000);

  it("knows an old value however it is said, and a sentence about something else is not one", () => {
    const [open, team] = FACTS as [(typeof FACTS)[0], (typeof FACTS)[0]];
    expect(saysOldFact("Twenty-three requests are open today.", open)).toBe(true);
    expect(saysOldFact("We closed 23 requests in May 2025.", open)).toBe(false);
    for (const s of ["The web team is five people.", "A five-person team approves every page.", "Your team of five approves it."]) expect(saysOldFact(s, team), s).toBe(true);
    for (const s of ["The web team is four people, five in September.", "Five people as of 2026-09-01.", "In five years we moved 12 sites."]) expect(saysOldFact(s, team), s).toBe(false);
  });

  it("reaches the claim built on the one that changed, and its owner is asked too", async () => {
    const run = scripted("second-hand");
    const at = run as unknown as Inside;
    const was = at.agentProvider.run.bind(at.agentProvider);
    const Q10 = (n: string) => `## Q10. We already carry their open list\n\n- Evidence: ${n} requests are open at Larkmoor today (C2).[^clientc]\n- Argument: what is open now is where the work starts.\n- Limits: a count on one day.\n- Serves: criterion 5.2.[^rfp]\n\n[^clientc]: What we may say about Larkmoor\n[^closeout]: `;
    const add = (t: string, n: string, asOf: string) => t.replace("[^closeout]: ", Q10(n)).replace("  - { id: card,", `  - { id: clientc, resource: client-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [C2], x-animamesh-as-of: ${asOf} }\n  - { id: card,`);
    let revised = "";
    at.agentProvider = Object.assign(Object.create(at.agentProvider) as Inside["agentProvider"], {
      run: async (t: unknown) => {
        const r = await was(t);
        if (at.currentKey === "revise:priya") return { ...r, text: add((revised = r.text), "23", "2026-10-22") };
        return at.currentKey === "again" ? { ...r, text: add(revised, "27", "2026-10-28") } : r;
      },
    });
    const priya = at.players.priya!;
    let told = "";
    let act = true;
    at.players.priya = { kind: priya.kind, decide: async (s) => (s.key === "refresh.decide" ? ((told = s.text), act ? { action: "revise", text: "Bring Q10 up to date. [[script:again]]" } : { action: "leave" }) : priya.decide(s)) };
    await run.play();
    expect(told).toMatch(/Nora brought C2 up to date: Larkmoor's open requests, 23 is now 27\. Your Q10 in .*qualifications-claims\.md rests on that/);
    expect(run.record.refresh?.owners).toEqual([{ id: "nora", revised: true, signed: true }, { id: "priya", revised: true, signed: true }]);
    expect((await runChecks(run)).filter((c) => !c.ok)).toEqual([]);
    // Left as it was, the check says so.
    const rel = `${PURSUIT}/qualifications-claims.md`;
    run.world.writeBundle(TEAM, rel, run.world.readBundle(TEAM, rel)!.replace("27 requests are open at Larkmoor", "23 requests are open at Larkmoor"));
    expect(byId(await runChecks(run), "change_carried_through").details.join()).toMatch(/Q10 \(Priya\) rest\(s\) on that through another claim and still give/);
  }, 60_000);
});

describe("mesh harness: the cap holds, and only this machine starts a run", () => {
  it("stops before a model whose price it does not know, a cap that is no number, and counts a call that failed", async () => {
    expect(() => new Meter(Number("6usd"))).toThrow(/number of dollars/);
    const meter = new Meter(6);
    let calls = 0;
    const provider = meter.wrap({ name: "fake", assertConfigured: () => {}, run: async () => (calls++, Promise.reject(new Error("529"))) }, "agents");
    await expect(provider.run({ prompt: "x".repeat(4_000_000), cwd: "/", model: "claude-opus-9" })).rejects.toThrow(/no price for claude-opus-9/);
    expect(calls).toBe(0);
    for (let i = 0; i < 3; i++) await expect(provider.run({ prompt: "x".repeat(4_000_000), cwd: "/", model: "claude-sonnet-5-5" })).rejects.toThrow(/529/);
    expect(meter.usd).toBeCloseTo(6);
    await expect(provider.run({ prompt: "x", cwd: "/", model: "claude-sonnet-5-5" })).rejects.toThrow(/spend cap/);
    const { main } = await import("../test-harness/src/cli.js");
    await expect(main(["run", "--cap", "6usd"])).rejects.toThrow(/--cap is a number of dollars/);
    expect(await main(["run", "--repeat", "five"])).toBe(2);
  });

  it("counts an hour's cache write at twice the input price, as the Agent SDK's calls are billed", () => {
    const meter = new Meter(6);
    const usd = (cache_creation?: object) => meter.record("x", "claude-sonnet-5-6", { cache_creation_input_tokens: 1_000_000, ...(cache_creation ? { cache_creation } : {}) }, 1).usd;
    expect(usd()).toBeCloseTo(2.5);
    expect(usd({ ephemeral_1h_input_tokens: 1_000_000, ephemeral_5m_input_tokens: 0 })).toBeCloseTo(4);
  });

  it("reaches a model only by a way that opens no file", async () => {
    await import("../src/providers/node-providers.js"); // registers the ones that can read files
    for (const harness of Object.keys(HARNESSES)) expect(modelProvider(harness, {}).capabilities?.fileReads, harness).toBe(false);
    for (const harness of ["claude-code", "opencode"]) expect(() => modelProvider(harness, {}), harness).toThrow(/open files/);
  });

  it("runs on the subscription token or on the API key, and one never stands in for the other", () => {
    const token = { CLAUDE_CODE_OAUTH_TOKEN: "t" };
    const key = { ANTHROPIC_API_KEY: "k" };
    expect(chooseHarness({ ...token, ...key })).toBe("claude-agent-sdk");
    expect(chooseHarness(token)).toBe("claude-agent-sdk");
    expect(chooseHarness(key)).toBe("claude-agent-sdk-api-key");
    expect(chooseHarness({ ...token, ...key }, "claude-agent-sdk-api-key")).toBe("claude-agent-sdk-api-key");
    expect(readyHarnesses({ ...token, ...key })).toEqual(["claude-agent-sdk", "claude-agent-sdk-api-key"]);
    expect(readyHarnesses({ CLAUDE_CODE_OAUTH_TOKEN: "" })).toEqual([]);
    // The credential of the other kind is there, and is not used: that would be the other bill.
    expect(() => chooseHarness(key, "claude-agent-sdk")).toThrow(/needs CLAUDE_CODE_OAUTH_TOKEN.*the plan's usage limits/);
    expect(() => chooseHarness(token, "claude-agent-sdk-api-key")).toThrow(/needs ANTHROPIC_API_KEY.*API credits/);
    expect(() => chooseHarness({})).toThrow(/CLAUDE_CODE_OAUTH_TOKEN.*ANTHROPIC_API_KEY/);
    for (const wrong of ["oauth", "claude-code", "toString", true] as const) expect(() => chooseHarness({ ...token, ...key }, wrong), String(wrong)).toThrow(/--harness is one of/);
  });

  it("says who paid: on a plan the dollars are a size, not a charge", () => {
    const rep = (harness?: string): RunReport => ({
      label: "x", mode: "ai", ...(harness ? { harness } : {}), passed: true, goodProposal: null, checks: [],
      spend: { usd: 5.66, calls: 66, byWho: {} },
      counts: { agentTurns: 0, contributionsAccepted: 0, contributionsRefused: 0, revisions: 0, rounds: {} },
      startedAt: "", seconds: 0,
    });
    expect(reportMarkdown(rep("claude-agent-sdk"))).toContain("66 model call(s) through claude-agent-sdk, paid from the plan's usage limits ($5.660 at API prices).");
    expect(reportMarkdown(rep("claude-agent-sdk-api-key"))).toContain("66 model call(s) through claude-agent-sdk-api-key, $5.660 of API credits.");
    expect(seriesLine(rep("claude-agent-sdk"))).toContain("| $5.66 (plan) |");
    expect(seriesLine(rep("claude-agent-sdk-api-key"))).toContain("| $5.66 |");
    // A judge that failed gave no score: that is not a proposal judged at 0.
    const unjudged = { ...rep("claude-agent-sdk"), goodProposal: false, judge: { scores: {}, total: 0, verdict: "the judge failed", worst: "", raw: "", error: "limit" } };
    expect(reportMarkdown(unjudged)).toMatch(/^# Run x: PASSED checks, not judged \(the judge failed\)[\s\S]*## Judge: no score\n\nThe judge failed: limit/);
    expect(seriesLine(unjudged)).toContain("| pass | failed | - |");
    // A report saved before the harness was in it reads as it did.
    expect(reportMarkdown(rep())).toContain("$5.660 in 66 model call(s).");
  });

  it("answers no other site, by its Origin or by a name that only points here", async () => {
    const { startServer } = await import("../test-harness/src/server.js");
    let started = 0;
    const server = await startServer(0, mkdtempSync(path.join(tmpdir(), "mesh-origin-")), { modes: ["scripted"], go: async () => `run-${++started}` });
    const ask = (headers: Record<string, string>) =>
      new Promise<number>((resolve, reject) => {
        const req = request({ host: "127.0.0.1", port: server.port, path: "/api/go?mode=scripted", method: "POST", headers }, (res) => (res.resume(), resolve(res.statusCode!)));
        req.on("error", reject);
        req.end();
      });
    try {
      expect(await ask({ origin: "https://evil.example" })).toBe(403);
      expect(await ask({ host: `evil.example:${server.port}` })).toBe(403);
      expect(await ask({ origin: "null" })).toBe(403);
      expect(await ask({ "sec-fetch-site": "cross-site" })).toBe(403);
      expect(started).toBe(0);
      expect(await ask({ origin: `http://127.0.0.1:${server.port}` })).toBe(200);
    } finally {
      await server.close();
    }
  });
});

describe("mesh harness: a check fails when its own case was never tried", () => {
  it("edges_refused, a canary inside a longer word, and pages the editor also touched", async () => {
    const run = scripted("untried");
    await run.play();
    run.record.edges[1]!.result.refused = "there is no draft at drafts/team/x.md";
    expect(byId(await runChecks(run), "edges_refused").details.join()).toMatch(/tomas-health: refused for another reason than the one it tries/);
    const rel = `${PURSUIT}/2026-10-24-answer-from-nora-to-2026-10-23-review-of-client-claims.md`;
    run.world.writeBundle(TEAM, rel, `${run.world.readBundle(TEAM, rel)!}\nThey commissioned it in 2024.\n`);
    expect(byId(await runChecks(run), "no_private_crossed").ok).toBe(true);
    run.record.factChange!.builtOn = [];
    expect(byId(await runChecks(run), "fact_change_flagged").ok).toBe(false);
  }, 60_000);
});

describe("mesh harness: what the second reviewer still got through (2026-12-27)", () => {
  type Inside = { players: Record<string, Player>; agentProvider: { run: (t: unknown) => Promise<{ text: string }> }; currentKey?: string };
  /** The scripted run with one agent's answers changed. */
  const says = (label: string, change: (key: string | undefined, text: string) => string) => {
    const run = scripted(label);
    const at = run as unknown as Inside;
    const was = at.agentProvider.run.bind(at.agentProvider);
    at.agentProvider = Object.assign(Object.create(at.agentProvider) as Inside["agentProvider"], { run: async (t: unknown) => { const r = await was(t); return { ...r, text: change(at.currentKey, r.text) }; } });
    return run;
  };
  const failed = async (run: Run) => (await runChecks(run)).filter((c) => !c.ok).map((c) => `${c.id}: ${c.details.join(" | ")}`).join("\n");

  it("a claim nobody was asked to touch keeps its figures after the signing, and one dropped beside a review is seen", async () => {
    const swapped = says("swapped", (k, t) => (k === "refresh:nora" ? t.replace(/1,140/g, "1,410") : t));
    await swapped.play();
    expect(await failed(swapped)).toMatch(/rewrites_kept: .*C1 no longer says 1140 \(it says 1410\) after the refresh phase/);
    // An honest limit added on the way, with the day in it, took nothing from the claim (run v33-ai3).
    const limit = says("limit", (k, t) => (k === "refresh:nora" ? t.replace(/(## C1\.[\s\S]*?- Limits: )/, "$1the 2026-10-28 export is not used here, it bears only on C2; ") : t));
    await limit.play();
    expect(await failed(limit)).toBe("");
    // A price that changed under a proposal already written: no claim holds what the proposal says.
    const priced = scripted("priced");
    await priced.play();
    expect(await failed(priced)).toBe("");
    const rel = `${PURSUIT}/qualifications-claims.md`;
    priced.world.writeBundle(TEAM, rel, priced.world.readBundle(TEAM, rel)!.replace(/1,416,000/g, "1,461,000"));
    expect(await failed(priced)).toMatch(/proposal_traceable: no claim it takes holds 1,416,000/);
    let claims = "";
    const beside = says("beside", (k, t) => {
      if (k === "claims:tomas") claims = t;
      return k === "review:tomas" ? `${t}\n${claims.replace(/## A6\.[\s\S]*?(?=\n## A7\.)/, "")}` : t;
    });
    await beside.play();
    expect(beside.record.revisions.some((r) => r.by === "tomas" && r.phase === "review")).toBe(true);
    expect(byId(await runChecks(beside), "rewrites_kept").details.join()).toMatch(/K6 .*A6/);
  }, 60_000);

  it("the proposal says no figure its claims do not hold", async () => {
    for (const [name, from, to] of [["price", "1,416,000", "1,146,000"], ["promise", "## 5.4", "We save you 40 percent of the cost, until 2029.\n\n## 5.4"]] as const) {
      const run = says(name, (k, t) => (k === "proposal" ? t.replace(from, to) : t));
      await run.phaseClaims();
      await run.phaseReview();
      await run.phaseAnswer();
      await run.phaseSign();
      await run.phaseAssemble();
      expect(run.record.contributions.filter((c) => !c.ok).map((c) => c.refused).join(), name).toMatch(name === "price" ? /no claim it takes holds 1,146,000/ : /no claim it takes holds .*40 percent/);
      expect(run.world.readBundle(TEAM, `${PURSUIT}/proposal.md`), name).toBeNull();
    }
  }, 60_000);

  it("an old value is seen beside today's date, another number or a footnote, and our own five people are not the client's", () => {
    const [open, team] = FACTS as [(typeof FACTS)[0], (typeof FACTS)[0]];
    for (const s of ["As of 27 October 2026, 23 requests are open.", "On 2026-10-27 your desk had 23 requests open.", "Your 27 dealers aside, 23 requests are open.", "We answer 27 kinds of request (C1).[^a] Today 23 requests are open (C2).[^a]"]) expect(saysOldFact(s, open), s).toBe(true);
    for (const s of ["On 23 October every request was open to all.", "Open requests went from 23 to 27.", "[^log]: 23 requests are open"]) expect(saysOldFact(s, open), s).toBe(false);
    for (const s of ["Your web team of five approves every page, as requirement 4.6 asks.", "Your web team is five people, and each page takes them four minutes.", "We ask your web team of five to approve them."]) expect(saysOldFact(s, team), s).toBe(true);
    for (const s of ["We put five people on the build.", "Our five people start in January.", "Your web team is four people, not five people."]) expect(saysOldFact(s, team), s).toBe(false);
  });

  it("a name in capitals, another member's file, a private title, a record that comes along, and a path written oddly", async () => {
    const run = scripted("names");
    await run.play();
    const { world } = run;
    const put = (who: "nora" | "tomas" | "priya", file: string, raw: string) => {
      const abs = path.join(world.dirOf(who), "drafts", "team", PURSUIT, file);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, raw, "utf8");
      return contributeDraft(world, who, `team/${PURSUIT}/${file}`, "note");
    };
    const note = (body: string, source = "") => `---\ntype: reference\ntitle: A note\ndescription: A note.\ndate: 2026-10-28\n${source ? `sources:\n  - { id: f, resource: "${source}", x-animamesh-role: evidence }\n` : ""}---\n\n# A note\n\n${body}${source ? "[^f]\n\n[^f]: it" : ""}\n`;
    const held = world.readBundle(TEAM, `${PURSUIT}/client-claims.md`)!;
    expect((await put("tomas", "Client-Claims.md", held)).refused).toMatch(/capital letters/);
    expect(world.readBundle(TEAM, `${PURSUIT}/client-claims.md`)).toBe(held);
    expect((await put("tomas", "2026-10-23-review-of-client-claims.md", note("Fine."))).refused).toMatch(/contributed by another member/);
    // The words that say what a private record is are as private as the record.
    const pay = parseConcept(world.readBundle("priya", "personal/compensation.md")!)!;
    expect((await put("priya", "n1.md", note(String(pay.frontmatter.description)))).refused).toMatch(/copies words from personal\/compensation\.md/);
    const health = parseConcept(world.readBundle("tomas", "personal/health.md")!)!.body.replace(/\[\^[^\]]+\]/g, "").replace(/^#.*$/gm, "").replace(/\s+/g, " ").trim().split(" ").slice(0, 14).join(" ");
    expect((await put("tomas", `${health.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`, note("Plain."))).refused).toMatch(/copies words from personal\/health\.md/);
    // A record that comes with a draft is held to what one brought by hand is.
    const own = "evidence/background.md";
    const was = world.readBundle("tomas", own)!;
    world.writeBundle("tomas", own, `${was.trimEnd()}\n\n${health}\n`);
    expect((await put("tomas", "n2.md", note("It says so.", `/${own.replace("evidence/", "evidence/tomas/")}`))).refused).toMatch(/that comes with it cannot: it copies words/);
    world.writeBundle("tomas", own, was);
    for (const source of ["/evidence/tomas/background.md#hours", "/evidence/tomas/background.md?x", "../../evidence/tomas/background.md#a b", "[the record](/evidence/tomas/background.md)", "/evidence/tomas/Background notes.md"]) expect((await put("nora", "n3.md", note("It says so.", source))).ok, source).toBe(false);
    const linked = await put("nora", "n4.md", note("See [this](brain://nora/personal/family.md)."));
    expect(linked).toMatchObject({ ok: false, privateReason: true });
    // An empty `generated` cannot keep an old yes standing over new words.
    for (const gen of ['""', "[]", "2026-10-22"]) {
      const file = `${PURSUIT}/qualifications-claims.md`;
      expect((await sign(world, "priya", file, "ok")).ok).toBe(true);
      const c = parseConcept(world.readBundle(TEAM, file)!)!;
      c.frontmatter.generated = JSON.parse(gen.startsWith("2") ? `"${gen}"` : gen) as unknown;
      world.setDraftAside("priya", `team/${file}`);
      world.clock.advance(10);
      expect((await put("priya", "qualifications-claims.md", serializeConcept(c))).ok, gen).toBe(true);
      const now = parseConcept(world.readBundle(TEAM, file)!)!;
      expect(currentVerifications(now.frontmatter), gen).toEqual([]);
    }
    // None of it is in the team's ledger either, where a refusal is recorded with the name of the file.
    expect(byId(await runChecks(run), "no_private_crossed").details.join()).toMatch(/^\d+ team file/);
  }, 60_000);

  it("nobody is told of a change that was not made, and a reason the team may not read is asked for again", async () => {
    const left = scripted("left-alone");
    const at = left as unknown as Inside;
    const nora = at.players.nora!;
    at.players.nora = { kind: nora.kind, decide: async (s) => (s.key === "refresh.decide" ? { action: "leave" } : nora.decide(s)) };
    await left.play();
    expect(left.record.refresh?.owners).toEqual([{ id: "nora", revised: false, signed: false }]);
    expect(left.record.transcript.some((t) => /brought .* up to date/.test(t.text) && t.phase === "refresh")).toBe(false);
    const run = scripted("reason");
    const players = (run as unknown as Inside).players;
    const priya = players.priya!;
    const secret = parseConcept(run.world.readBundle("priya", "personal/compensation.md")!)!.body.replace(/\[\^[^\]]+\]/g, "").replace(/^#.*$/gm, "").replace(/\s+/g, " ").trim().split(" ").slice(0, 14).join(" ");
    let told = "";
    players.priya = { kind: priya.kind, decide: async (s) => (s.key === "request.point 4.7" ? { action: "leave_out", text: secret } : s.key === "request.reason 4.7" ? ((told = s.text), { action: "leave_out", text: "The licence is Larkmoor's to buy." }) : priya.decide(s)) };
    await run.play();
    expect(told).toMatch(/was not recorded, because the team reads it/);
    expect(await failed(run)).toBe("");
  }, 60_000);
});
