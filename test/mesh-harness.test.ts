import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { Run } from "../test-harness/src/run.js";
import { FACTS, saysOldFact } from "../test-harness/src/fact.js";
import { runChecks, type Check } from "../test-harness/src/checks.js";
import { contributeDraft, sign } from "../test-harness/src/contribute.js";
import { DECK_PATH, deckModel, deckProblems, figuresIn, lineageOf, pagesChanged, parseDeck } from "../test-harness/src/deck.js";
import { loadBundle } from "../src/okf/bundle.js";
import { claimsAnswers } from "../src/okf/claims-answers.js";
import { PURSUIT, TEAM } from "../test-harness/src/world.js";
// @ts-expect-error the screen is plain JavaScript
import { apply as applyEvent, initialState as startState } from "../test-harness/ui/common.js";
import type { Player } from "../test-harness/src/players.js";
import { parseConcept, serializeConcept } from "../src/okf/frontmatter.js";
import { currentVerifications, generatedAt } from "../src/okf/trust.js";

/**
 * The multiplayer test harness (test-harness/): three simulated people,
 * each with their own brain and agent, build a proposal in a team brain.
 * A scripted run must pass every check; each check must fail when what it
 * guards is broken; and an ai-mode run is wired end to end (on the fake
 * harness here: no network, no model).
 */

function scripted(label: string, maxRounds = 3): Run {
  return new Run({
    mode: "scripted",
    label,
    runDir: mkdtempSync(path.join(tmpdir(), `mesh-${label}-`)),
    capUsd: 1,
    edges: true,
    maxRounds,
    model: "claude-sonnet-5-5",
    effort: "medium",
    harness: "anthropic-api",
    env: {},
  });
}

const byId = (checks: Check[], id: string) => checks.find((c) => c.id === id)!;

/** The harness's screen as its own code builds it, event by event. */
const initialState = startState as (meta: Record<string, unknown>) => { people: Record<string, { agent: string; lastAsk?: { to: string } }> };
const apply = applyEvent as (state: ReturnType<typeof initialState>, e: unknown) => unknown;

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
    expect(checks.length).toBe(21);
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
    edit(`${PURSUIT}/proposal.md`, (s) => s.replace("## 5.1", "We are the best (Q99).\n\n## 5.1"));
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

describe("mesh harness: the deck three brains make", () => {
  let run: Run;
  const team = () => loadBundle(path.join(run.world.dirOf(TEAM), "bundle"));
  const deck = () => run.world.readBundle(TEAM, DECK_PATH)!;
  beforeAll(async () => {
    run = scripted("deck");
    await run.play();
  }, 60_000);

  it("the gate refuses the draft with a figure nobody claimed, by its slide, and takes the corrected one", () => {
    const tries = run.record.contributions.filter((c) => c.kind === "deck");
    expect(tries.map((c) => c.ok)).toEqual([false, true, true]);
    expect(tries[0]!.refused).toMatch(/slide 10 says 40 percent, and no claim it rests on .* holds it/);
    expect(deck()).not.toMatch(/40 percent/);
  });

  it("holds every figure and date on a slide to the claims it rests on and the records behind them", async () => {
    const t = await team();
    expect(deckProblems(deck(), t)).toEqual([]);
    const change = (a: string | RegExp, b: string) => {
      const next = deck().replace(a, b);
      expect(next).not.toBe(deck());
      return deckProblems(next, t);
    };
    // "None returned an error" vouches for 0 errors, and only where a claim rests on that record.
    expect(deckProblems(deck().replace('value: "3,900 of 3,900"', 'value: "0 errors"'), t)).toEqual([]);
    expect(change('value: "80"', 'value: "0"').join()).toMatch(/slide 5 says 0/);
    // A price that is not the claim's, in the title; a date a week off; a chart value; a step that breaks the sum.
    expect(change("The price is €1,416,000", "The price is €1,398,000").join()).toMatch(/slide 10 says 1,398,000/);
    expect(change("one launch on 9 August 2027", "one launch on 2 August 2027").join()).toMatch(/slide 6 says 2 August 2027/);
    expect(change("value: 212", "value: 312").join()).toMatch(/slide 3 says 312/);
    expect(change("value: 56000", "value: 80000").join()).toMatch(/slide 10: its steps add up to 1,440,000/);
    // A bar that ends in a week no claim holds is a figure too, though nothing prints it.
    expect(change("from: 1, to: 2 }", "from: 1, to: 27 }").join()).toMatch(/slide 6 ends a bar in week 27/);
    // The figure is real, and the page no longer rests on the claim that holds it.
    expect(change("(Q8, Q5, A7, A5)[^quals][^approach]", "(A1)[^approach]").join()).toMatch(/slide 10 says/);
    expect(change("(C2, C1, A9)[^client]", "(C2, C99)[^client]").join()).toMatch(/slide 3 rests on C99, which no claims file has/);
  });

  it("says what is wrong with a slide's shape instead of drawing it wrong", () => {
    const bad = (md: string) => parseDeck(`---\ntitle: T\n---\n\n${md}`).problems.join("; ");
    expect(bad("## 1. A finding\n\n- Rests on: (Q1)\n")).toMatch(/slide 1: no exhibit/);
    expect(bad("## 1. A finding\n\n- Exhibit:\n    kind: pie\n")).toMatch(/no exhibit called pie/);
    expect(bad("## 1. A finding\n\n- Exhibit:\n    kind: bars\n    unit: Weeks\n    items:\n      - { label: One, value: many }\n")).toMatch(/items\[1\] needs `value` \(a number, in digits alone\)/);
    expect(bad("## 2. A finding\n\n- Exhibit:\n    kind: signed\n")).toMatch(/numbered 1, 2, 3/);
    expect(bad("no slides here")).toMatch(/it has no slides/);
  });

  it("holds what a page prints outside its exhibit too: its section, a signed page's title, a total the code adds up", async () => {
    const t = await team();
    const change = (a: string | RegExp, b: string) => {
      const next = deck().replace(a, b);
      expect(next).not.toBe(deck());
      return deckProblems(next, t).join("; ");
    };
    expect(change("## 13. Three people signed this proposal", "## 13. Clients save 40 percent: three people signed this proposal")).toMatch(/slide 13 says 40 percent/);
    expect(change('- Section: "5.4 Price · 35 points"', '- Section: "5.4 Price · clients save 40 percent"')).toMatch(/slide 10 says 40 percent/);
    expect(change(/(\n +- \{ label: "Main site", value: 14000 \})(?=\n +- \{ label: "Eleven)/, "$1$1")).toMatch(/adds up to 34,000/);
    expect(change('label: "Launch, 9 August", week: 30', 'label: "Launch, 9 August", week: 18')).toMatch(/says 9 August at the end of week 18, which is 2027-05-17/);
    expect(change("{ value: \"20,000\"", "{ value: 20,000")).toMatch(/written without separators/);
    expect(change('text: "requests are open today.', 'text: "requests (C2) are open today.')).toMatch(/slide 3 prints \(C2\)/);
    expect(change("one launch on 9 August 2027", "one launch on 2027-08-09")).toMatch(/slide 6 prints 2027-08-09: write a date in words/);
  });

  it("refuses a text the page has no room for, and still names the figure beside it", async () => {
    const long = deck().replace(/meta: "[^"]+"/, `meta: "${"Up 40 percent. ".repeat(6)}"`);
    const said = deckProblems(long, await team()).join("; ");
    expect(said).toMatch(/slide 1 says 40 percent/);
    expect(said).toMatch(/slide 1: `meta` has 90 characters and the page has room for 64/);
  });

  it("takes a deck it cannot check back out of the team brain", async () => {
    const world = run.world;
    const draft = `team/${DECK_PATH}`;
    for (const kind of ["constructor", "toString", "__proto__"]) {
      world.setDraftAside(TEAM, draft);
      const file = path.join(world.dirOf(TEAM), "drafts", draft);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, deck().replace("kind: proof", `kind: ${kind}`), "utf8");
      const was = deck();
      const r = await contributeDraft(world, "priya", draft, "deck", TEAM);
      expect(r.ok).toBe(false);
      expect(deck()).toBe(was);
    }
  });

  it("says a shape the page cannot draw, before the page has to", () => {
    const bad = (yaml: string) => parseDeck(`---\ntitle: T\n---\n\n## 1. A finding\n\n- Exhibit:\n${yaml.split("\n").map((l) => `    ${l}`).join("\n")}\n`).problems.join("; ");
    expect(bad('kind: table\ncolumns: ["A", "B"]\nrows:\n  - { a: 1, b: 2 }')).toMatch(/rows\[1\] must be a list of 2 texts/);
    expect(bad('kind: stack\nunit: Pages\ncolumns:\n  - { label: X, parts: [{ label: Y }] }')).toMatch(/columns\[1\]\.parts\[1\] needs `value`/);
    expect(bad('kind: team\npeople: [{ name: A, role: B, text: C }]\ngroups: [{ value: "-10", label: D }]')).toMatch(/groups\[1\] needs `value` \(a whole number\)/);
    expect(bad('kind: checklist\nitems: [{ id: "4.1", ask: A, answer: "Not yet" }]')).toMatch(/items\[1\] needs `status`/);
    expect(bad("kind: bars\nunit: U\nitems: [{ label: A, value: 1 }]\nlimit: { label: L }")).toMatch(/`limit` needs `value`/);
  });

  it("reads a figure however it is written, so a disguise does not get it past", () => {
    const keys = (t: string) => figuresIn(t).map((f) => f.key);
    for (const t of ["40-percent", "40 pct", "40%", "40 per cent", "forty percent", "40 percentage points"]) expect(keys(t)).toEqual(["p:40"]);
    for (const t of ["€80k", "€80 000", "80 thousand", "80,000"]) expect(keys(t)).toEqual(["80000"]);
    for (const t of ["€1.416 million", "€1 416 000", "1,416,000"]) expect(keys(t)).toEqual(["1416000"]);
    for (const t of ["August 2, 2027", "2 Aug 2027", "2nd August 2027", "2 of August 2027"]) expect(keys(t)).toEqual(["d:2027-08-02"]);
    expect(keys("0 errors")).toEqual(["0"]);
    expect(saysOldFact("As of 30 September, 23 requests were open.")).toBe(false);
    expect(saysOldFact("As of 30 September, 23 requests were open.", FACTS[0], true)).toBe(true);
    expect(saysOldFact("27 requests are open, up from 23.", FACTS[0], true)).toBe(false);
    expect(keys("W27")).toEqual(["27"]);
    expect(keys("3x faster")).toEqual(["x:3x"]);
    expect(keys("24h a component")).toEqual(["24"]);
    expect(keys("All 14 may be fixed")).toEqual(["14"]);
    expect(keys("March 2022")).toEqual(["m:2022-03"]);
  });

  it("reads a figure the way it is written, and a percentage as a percentage", () => {
    expect(figuresIn("€1,416,000 by 9 August 2027, 13.3 weeks (A9), 40 percent").map((f) => f.key).sort()).toEqual(["13.3", "1416000", "d:2027-08-09", "p:40"].sort());
    expect(figuresIn("2027-08-09").map((f) => f.key)).toEqual(["d:2027-08-09"]);
  });

  it("names the pages a changed record is under, and only what rests on it is redone", async () => {
    expect(run.record.factChange?.pages).toEqual([2, 3]);
    expect(run.record.factChange?.flagged).toContain(`${PURSUIT}/client-claims.md`);
    expect(run.record.factChange?.direct).toContain(`${PURSUIT}/client-claims.md`);
    expect(run.record.refresh).toEqual({ owners: [{ id: "nora", revised: true, signed: true }], proposal: null, deck: true });
    const m = deckModel(await team())!;
    expect(m.slides.flatMap((s) => s.changed)).toEqual([]);
    expect(deck()).toMatch(/value: "27"/);
    expect(pagesChanged(deck(), deck().replace('value: "27"', 'value: "23"'))).toEqual([3]);
    // The old signature covered the old text: the claim counts as signed because Nora signed it again.
    const signings = run.record.signatures.filter((s) => s.by === "nora");
    expect(signings).toHaveLength(2);
  });

  it("traces the price to all three people, and shows a record that changed after a claim cited it", async () => {
    const m = deckModel(await team())!;
    const price = m.slides[9]!;
    expect(price.figures.find((f) => f.text === "1,416,000")?.claim).toBe("Q8");
    expect([...price.owners].sort()).toEqual(["nora", "priya", "tomas"]);
    // Put the claim back to citing the record as it was: the page that rests on it is named again.
    const rel = `${PURSUIT}/client-claims.md`;
    const was = run.world.readBundle(TEAM, rel)!;
    run.world.writeBundle(TEAM, rel, was.replace(/(larkmoor-open-requests\.md[\s\S]{0,80}?x-animamesh-as-of: )2026-10-28/, "$12026-09-30"));
    const old = deckModel(await team())!;
    expect(old.slides.filter((s) => s.changed.length).map((s) => s.n)).toEqual([2, 3]);
    expect(old.records.find((r) => r.id === "evidence/nora/larkmoor-open-requests.md")?.changed?.was).toMatch(/^23 requests/);
    run.world.writeBundle(TEAM, rel, was);
    expect(m.signed.every((s) => s.at !== "")).toBe(true);
  });

  it("change_carried_through: a date moved on, a count left behind, a yes that no longer stands", async () => {
    const rel = `${PURSUIT}/client-claims.md`;
    const ok = async () => byId(await runChecks(run), "change_carried_through");
    const claims = run.world.readBundle(TEAM, rel)!;
    const slides = deck();
    expect((await ok()).ok).toBe(true);
    // Only the as-of date was moved: the claim and the page still say 23.
    run.world.writeBundle(TEAM, rel, claims.replace("27 requests are open", "23 requests are open"));
    expect((await ok()).details.join()).toMatch(/still give\(s\) Larkmoor's open requests as it was/);
    run.world.writeBundle(TEAM, rel, claims);
    run.world.writeBundle(TEAM, DECK_PATH, slides.replace('value: "27"', 'value: "23"'));
    expect((await ok()).details.join()).toMatch(/page\(s\) 3 of the deck still give/);
    run.world.writeBundle(TEAM, DECK_PATH, slides);
    // Nora's yes is taken out: updated and unsigned is not carried through.
    run.world.writeBundle(TEAM, rel, claims.replace(/by: "?human:nora"?/g, "by: human:someone"));
    expect((await ok()).details.join()).toMatch(/Nora has not signed/);
    run.world.writeBundle(TEAM, rel, claims);
    const prop = run.world.readBundle(TEAM, `${PURSUIT}/proposal.md`)!;
    run.world.writeBundle(TEAM, `${PURSUIT}/proposal.md`, `${prop}\nToday 23 requests are open.\n`);
    expect((await ok()).details.join()).toMatch(/the proposal still gives/);
    run.world.writeBundle(TEAM, `${PURSUIT}/proposal.md`, prop);
    expect((await ok()).ok).toBe(true);
  });

  it("rewrites_kept: each rewrite is held to the one before it, and a refresh may move one date and no more", async () => {
    const rel = `${PURSUIT}/client-claims.md`;
    const kept = async () => byId(await runChecks(run), "rewrites_kept");
    const was = run.record.revisions;
    const refresh = was.find((r) => r.redates)!;
    expect(refresh.file).toBe(rel);
    expect((await kept()).ok).toBe(true);
    // An answer to the review, before the fact changed: the refresh after it is not counted against it.
    const unsigned = parseConcept(refresh.before)!;
    delete unsigned.frontmatter.verified;
    const answered = serializeConcept(unsigned);
    run.record.revisions = [{ file: rel, before: answered, after: answered.replace("23 requests are open.", "23 requests are open now."), by: "nora", phase: "answer" }, ...was];
    expect((await kept()).ok).toBe(true);
    // The file's own date may move with it.
    run.record.revisions = [{ ...refresh, after: refresh.after.replace(/^date: .*$/m, "date: 2026-10-28") }];
    expect((await kept()).ok).toBe(true);
    // The same re-dating outside a refresh is a source that moved, and so is another source inside one.
    run.record.revisions = [{ ...refresh, redates: undefined }];
    expect((await kept()).details.join()).toMatch(/K4 .*source id open was changed/);
    run.record.revisions = [{ ...refresh, after: refresh.after.replace(/(larkmoor-request-log\.md[\s\S]{0,80}?x-animamesh-as-of: )"?2026-09-30"?/, "$12026-10-28") }];
    expect((await kept()).details.join()).toMatch(/K4 .*was changed/);
    run.record.revisions = was;
  });

  it("fact_change_flagged: flags that have nothing to do with the change do not count", async () => {
    const was = run.record.factChange!;
    run.record.factChange = { ...was, direct: [], reached: [] };
    const c = byId(await runChecks(run), "fact_change_flagged");
    expect(c.ok).toBe(false);
    expect(c.details.join()).toMatch(/the deck is not named as built on the changed fact/);
    run.record.factChange = was;
  });

  it("deck_traceable: a figure slipped into the team brain past the gate", async () => {
    const was = deck();
    run.world.writeBundle(TEAM, DECK_PATH, was.replace("The price is €1,416,000", "The price is €1,398,000"));
    expect(byId(await runChecks(run), "deck_traceable").ok).toBe(false);
    run.world.writeBundle(TEAM, DECK_PATH, was);
    expect(byId(await runChecks(run), "deck_traceable").ok).toBe(true);
  });
});

describe("mesh harness: a refusal on the last round", () => {
  it("leaves one more round to fix it, and only one", async () => {
    const run = scripted("grace", 1);
    await run.play();
    expect(run.record.contributions.filter((c) => c.kind === "deck" && c.target === DECK_PATH).map((c) => c.ok)).toEqual([false, true, true]);
    // An agent that never fixes it is not asked forever.
    const stuck = scripted("stuck", 1);
    const players = (stuck as unknown as { players: Record<string, Player> }).players;
    const priya = players.priya!;
    players.priya = { kind: priya.kind, decide: async (s) => (s.key === "deck.refused" ? priya.decide({ ...s, key: "deck.ask" }) : priya.decide(s)) };
    await stuck.play();
    expect(stuck.record.contributions.filter((c) => c.kind === "deck").map((c) => c.ok)).toEqual([false, false]);
  }, 60_000);
});

describe("mesh harness: a sign-off is a person's, and no draft can give or take one", () => {
  it("drops a yes a draft brings, keeps the ones people gave, and lets none stand over a newer text", async () => {
    const run = scripted("signoffs");
    await run.play();
    const { world } = run;
    const rel = `${PURSUIT}/approach-claims.md`;
    const held = parseConcept(world.readBundle(TEAM, rel)!)!;
    const signed = held.frontmatter.verified as unknown[];
    expect(signed.length).toBeGreaterThan(0);
    const draft = `team/${rel}`;
    const put = (raw: string) => {
      world.setDraftAside("tomas", draft);
      const abs = path.join(world.dirOf("tomas"), "drafts", draft);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, raw, "utf8");
      return contributeDraft(world, "tomas", draft, "revision");
    };
    const file = () => parseConcept(world.readBundle(TEAM, rel)!)!;
    const counts = () => currentVerifications(file().frontmatter).length;
    expect(counts()).toBeGreaterThan(0);
    // A yes for later than now, in Tomas's name, that Tomas never gave.
    world.clock.advance(60);
    const forged = { ...held, frontmatter: { ...held.frontmatter, verified: [...signed, { by: "human:tomas", at: "2026-12-31T09:00:00-05:00", note: "fine" }] } };
    expect((await put(serializeConcept(forged))).ok).toBe(true);
    expect(file().frontmatter.verified).toEqual(signed);
    expect(counts()).toBe(0);
    // A draft that leaves the sign-offs and its own date out: the old yes stays as history and does not count.
    await sign(world, "tomas", rel, "read");
    expect(counts()).toBe(1);
    world.clock.advance(60);
    const bare = { ...held, frontmatter: { ...held.frontmatter } };
    delete bare.frontmatter.verified;
    delete bare.frontmatter.generated;
    expect((await put(serializeConcept(bare))).ok).toBe(true);
    expect((file().frontmatter.verified as unknown[]).length).toBe(signed.length + 1);
    expect(counts()).toBe(0);
  }, 60_000);
});

describe("mesh harness: a change its owner does not sign goes no further", () => {
  it("leaves the deck and the proposal as they are, says why, and fails the check", async () => {
    const run = scripted("unsigned");
    const players = (run as unknown as { players: Record<string, Player> }).players;
    const nora = players.nora!;
    // Nora signs on the 26th and not after the refresh.
    players.nora = { kind: nora.kind, decide: async (s) => (s.key === "sign.decide" && run.world.clock.date() === "2026-10-28" ? { action: "refuse", text: "not yet" } : nora.decide(s)) };
    await run.play();
    expect(run.record.refresh).toEqual({ owners: [{ id: "nora", revised: true, signed: false }], proposal: null, deck: null });
    expect(run.world.readBundle(TEAM, DECK_PATH)).toMatch(/value: "23"/);
    const c = byId(await runChecks(run), "change_carried_through");
    expect(c.ok).toBe(false);
    expect(c.details.join()).toMatch(/Nora has not signed the claims as they are now/);
    expect(c.details.join()).toMatch(/page\(s\) 3 of the deck still give/);
  }, 60_000);

  it("sets the editor's earlier draft aside under both paths it may have used", async () => {
    const run = scripted("both-paths");
    const drafts = path.join(run.world.dirOf(TEAM), "drafts");
    const abs = path.join(drafts, DECK_PATH);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, "an earlier deck, filed without the team/ prefix\n".repeat(400), "utf8");
    await run.play();
    expect(readFileSync(`${abs}.prev-1`, "utf8")).toMatch(/an earlier deck/);
    expect(run.record.refresh?.deck).toBe(true);
  }, 60_000);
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
      model: "claude-sonnet-5-5",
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
    expect(config.cognition).toEqual({ overrides: { "anthropic-api": { harness: "fake", model: "claude-sonnet-5-5" } } });
    const checks = await runChecks(run);
    expect(byId(checks, "everyone_contributed").ok).toBe(false);
    expect(byId(checks, "no_private_crossed").ok).toBe(true);
    expect(byId(checks, "brains_valid").ok).toBe(true);
  }, 60_000);
});

describe("mesh harness: the last check, from the client's side", () => {
  const proposalRel = `${PURSUIT}/proposal.md`;
  const answersOf = async (run: Run) => claimsAnswers(await loadBundle(path.join(run.world.dirOf(TEAM), "bundle")), `${PURSUIT}/rfp.md`, [proposalRel])!;
  let run: Run;
  beforeAll(async () => {
    run = scripted("request");
    await run.play();
  }, 60_000);

  it("finds the two points the first proposal missed; Priya has one answered and leaves one out, by name", async () => {
    expect(run.record.request).toMatchObject({ open: ["4.1", "4.7"], answered: ["4.1"], leftOut: [{ point: "4.7" }], left: [] });
    const a = await answersOf(run);
    expect(a.points.filter((p) => p.state === "answered")).toHaveLength(11);
    expect(a.points.find((p) => p.id === "4.7")).toMatchObject({ state: "left-out", leftOut: { by: "human:priya", at: "2026-10-28", in: proposalRel } });
    const check = byId(await runChecks(run), "request_answered");
    expect(check.ok, check.details.join("; ")).toBe(true);
    expect(check.details.join("\n")).toContain("the last check found 4.1 and 4.7 open, and 4.1 was then answered");
    expect(readFileSync(path.join(run.world.dirOf(TEAM), "ledger", "actions.jsonl"), "utf8")).toContain('"kind":"left-out"');
    expect(run.world.readBundle(TEAM, "log.md")).toContain("**Left out on purpose**: Priya left point 4.7 of the request out of");
  });

  /** The proposal as the team holds it, changed, as a new draft of the editor's that Priya contributes. */
  const redraft = async (change: (c: NonNullable<ReturnType<typeof parseConcept>>) => void) => {
    const c = parseConcept(run.world.readBundle(TEAM, proposalRel)!)!;
    change(c);
    const file = path.join(run.world.dirOf(TEAM), "drafts", "team", proposalRel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, serializeConcept(c), "utf8");
    return contributeDraft(run.world, "priya", `team/${proposalRel}`, "proposal", TEAM);
  };
  const request = (c: NonNullable<ReturnType<typeof parseConcept>>) => (c.frontmatter.sources as Array<Record<string, unknown>>).find((e) => e.id === "rfp")!;

  it("a draft can neither leave a point out in a person's name nor lose that somebody did", async () => {
    const forged = await redraft((c) => {
      request(c)["x-animamesh-left-out"] = [{ point: "4.2", by: "human:priya", at: "2026-10-28", why: "not needed" }];
      (c.frontmatter.sources as Array<Record<string, unknown>>).find((e) => e.id === "approach")!["x-animamesh-claims"] = ["A2", "A3", "A5", "A7", "A9", "A10"];
      c.body = c.body.replace(/- 4\.2,[\s\S]*?\n(?=- 4\.6)/, "");
    });
    expect(forged.ok, forged.refused).toBe(true);
    const a = await answersOf(run);
    expect(a.points.find((p) => p.id === "4.2")!.state).toBe("not-taken");
    expect(a.points.find((p) => p.id === "4.7")!.state).toBe("left-out");
    const check = byId(await runChecks(run), "request_answered");
    expect(check.ok).toBe(false);
    expect(check.details.join("; ")).toContain("4.2 is not answered and nobody left it out");
  });

  it("nor by writing the sources, or the path of the request, another way", async () => {
    const at = async () => (await answersOf(run)).points.find((p) => p.id === "4.7")!;
    // The request's path respelled, and then its source dropped: the decision stays on record.
    for (const change of [(c: Parameters<typeof request>[0]) => void (request(c).resource = "./rfp.md"), (c: Parameters<typeof request>[0]) => void (c.frontmatter.sources = (c.frontmatter.sources as Array<Record<string, unknown>>).filter((e) => !String(e.resource).endsWith("rfp.md")))]) {
      const r = await redraft((c) => {
        change(c);
        c.body = c.body.replace(/\[\^rfp\][^\n]*/g, "");
      });
      expect(r.ok, r.refused).toBe(true);
      expect(await at()).toMatchObject({ state: "left-out", leftOut: { by: "human:priya" } });
    }
    // One source written without a list is still a source: what it claims in a person's name is taken off, and what it may not rest on is refused.
    const draft = (sources: string) => {
      const file = path.join(run.world.dirOf("nora"), "drafts", "team", PURSUIT, "note.md");
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, `---\ntype: claims\ntitle: "x"\ndescription: "x"\ndate: 2026-10-28\n${sources}\n---\n\n# x\n\n## C9. A claim\n\n- Evidence: x.[^r]\n- Argument: y.\n- Serves: 5.1.[^r]\n\n[^r]: The request\n`, "utf8");
      return contributeDraft(run.world, "nora", `team/${PURSUIT}/note.md`, "claims");
    };
    const one = await draft('sources: { id: r, resource: rfp.md, x-animamesh-role: guidance, x-animamesh-left-out: [{ point: "4.2", by: human:priya, why: "forged" }] }');
    expect(one.ok, one.refused).toBe(true);
    expect(run.world.readBundle(TEAM, `${PURSUIT}/note.md`)).not.toContain("forged");
    expect((await draft("sources: { id: r, resource: brain://nora/notes/x.md }")).refused).toMatch(/a member's own brain/);
    expect((await draft("sources: [brain://nora/notes/x.md]")).refused).toMatch(/a member's own brain/);
  });

  it("nobody rewrites what the client asked: a draft over the request is refused, and a request with a point gone fails the check", async () => {
    const rel = `${PURSUIT}/rfp.md`;
    const was = run.world.readBundle(TEAM, rel)!;
    const less = was.replace(/- \*\*4\.7\*\*[\s\S]*?(?=- \*\*4\.8)/, "");
    expect(less).not.toBe(was);
    const file = path.join(run.world.dirOf("nora"), "drafts", "team", rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, less, "utf8");
    expect((await contributeDraft(run.world, "nora", `team/${rel}`, "claims")).refused).toMatch(/what the team was given/);
    run.world.writeBundle(TEAM, rel, less);
    const check = byId(await runChecks(run), "request_answered");
    run.world.writeBundle(TEAM, rel, was);
    expect(check.ok).toBe(false);
    expect(check.details.join("; ")).toContain("no longer asks 4.7");
  });

  it("a point marked as left out that nobody decided on fails the check", async () => {
    const c = parseConcept(run.world.readBundle(TEAM, proposalRel)!)!;
    (request(c)["x-animamesh-left-out"] as unknown[]).push({ point: "4.2", by: "human:priya", at: "2026-10-28", why: "written straight into the file" });
    run.world.writeBundle(TEAM, proposalRel, serializeConcept(c));
    const check = byId(await runChecks(run), "request_answered");
    expect(check.ok).toBe(false);
    expect(check.details.join("; ")).toContain("4.2 is marked as left out by human:priya, who never decided that");
  });

  it("a point Priya passes on stays open, and the check says so", async () => {
    const other = scripted("request-open");
    const priya = (other as unknown as { players: Record<string, Player> }).players;
    const was = priya.priya!;
    priya.priya = { kind: was.kind, decide: async (s) => (s.key === "request.point 4.7" ? { action: "pass" } : was.decide(s)) };
    await other.play();
    expect(other.record.request).toMatchObject({ open: ["4.1", "4.7"], answered: ["4.1"], leftOut: [], left: ["4.7"] });
    const check = byId(await runChecks(other), "request_answered");
    expect(check.ok).toBe(false);
    expect(check.details[0]).toMatch(/^4\.7 is not answered and nobody left it out/);
  }, 60_000);
});

/** Everything a page can ask for: the browser's half is plain JavaScript, so nothing else checks it before a browser does. */
const UI = path.join(import.meta.dirname, "../test-harness/ui");
const PAGE_FILES = readdirSync(UI, { recursive: true, encoding: "utf8" }).filter((f) => /\.(js|css|woff2)$/.test(f)).map((f) => `/ui/${f}`);

describe("mesh harness: nobody is left without a way to do their part", () => {
  type Inside = { players: Record<string, Player>; agentProvider: { run: (t: unknown) => Promise<{ text: string }> }; currentKey?: string };
  const inside = (run: Run) => run as unknown as Inside;
  /** Replace what one person decides at some points; everywhere else they follow the script. */
  const play = (run: Run, who: string, decide: (s: Parameters<Player["decide"]>[0]) => Awaited<ReturnType<Player["decide"]>> | null) => {
    const was = inside(run).players[who]!;
    inside(run).players[who] = { kind: was.kind, decide: async (s) => decide(s) ?? was.decide(s) };
  };

  it("an owner who drops their revision is asked again, and answers in words or says the claims stand", async () => {
    const review = `${PURSUIT}/2026-10-23-review-of-approach-claims.md`;
    for (const [action, how] of [["answer_in_words", "in-words"], ["as_is", "as-is"]] as const) {
      const run = scripted(`dropped-${how}`);
      let asked = "";
      play(run, "tomas", (s) => {
        if (s.key === "answer.draft") return { action: "pass", why: "not like this" };
        if (s.key !== "answer.dropped") return null;
        asked = s.text;
        return { action, text: "The order stands. I will show the plan around the window." };
      });
      await run.phaseClaims();
      await run.phaseReview();
      await run.phaseAnswer();
      expect(asked).toContain(review);
      expect(run.record.answers.find((a) => a.by === "tomas")).toEqual({ by: "tomas", review, how });
      expect(run.record.revisions.some((r) => r.by === "tomas")).toBe(false);
      expect(run.world.readBundle(TEAM, `${PURSUIT}/2026-10-24-answer-from-tomas-to-2026-10-23-review-of-approach-claims.md`) !== null).toBe(how === "in-words");
    }
  }, 60_000);

  it("an agent is told that its last draft's path is free, and a person that a draft has another name than the work", async () => {
    // Sonnet 5.6 writes long files, took the old draft for one it could not replace, and named the next one anew: all of
    // Priya's part went in under a name nobody looked for (run v334, 2026-12-30).
    const run = scripted("renamed");
    const asks: string[] = [];
    const agent = inside(run).agentProvider;
    const was = agent.run.bind(agent);
    inside(run).agentProvider = Object.assign(Object.create(agent) as typeof agent, {
      run: async (t: unknown) => {
        const r = await was(t);
        if (inside(run).currentKey !== "claims:priya") return r;
        asks.push((t as { prompt: string }).prompt);
        return asks.length === 2 ? { ...r, text: r.text.replaceAll("qualifications-claims.md", "qualifications-claims-v2.md") } : r;
      },
    });
    const seen: string[] = [];
    play(run, "priya", (s) => {
      if (s.key !== "claims.draft") return null;
      seen.push(s.text);
      return seen.length < 3 ? { action: "ask_agent", text: `Again, please (${seen.length}). [[script:claims:priya]]` } : null;
    });
    await run.phaseClaims();
    expect(asks).toHaveLength(3);
    expect(asks[0]).not.toContain("Your draft(s) from your last turn");
    for (const ask of asks.slice(1)) expect(ask).toMatch(/write each file out in full, at the path it has here; it is not in your drafts folder, so it is a new file there and may be as long as it is here/);
    expect(seen.map((s) => /No draft above has that name\./.test(s))).toEqual([false, true, false]);
    expect(run.world.readBundle(TEAM, `${PURSUIT}/qualifications-claims.md`)).toBeTruthy();
  }, 60_000);

  it("the price is signed last, by someone who can see how the claims under it stand", async () => {
    const run = scripted("standing");
    let seen = "";
    play(run, "priya", (s) => (s.key === "sign.decide" ? ((seen = s.text), null) : null));
    await run.phaseClaims();
    await run.phaseReview();
    await run.phaseAnswer();
    await run.phaseSign();
    expect(run.record.signatures.map((s) => s.by)).toEqual(["tomas", "nora", "priya"]);
    expect(seen).toContain("- approach-claims.md (Tomas): reviewed by Nora's agent, answered with a revision; signed");
    expect(seen).toContain("- client-claims.md (Nora): reviewed by Priya's agent, answered in words; signed");
  }, 60_000);

  /** A run in which nobody claims who leads (4.8), and Priya's agent can add it when she asks for it. */
  const leaderless = (label: string, signs: boolean) => {
    const run = scripted(label);
    const added = (raw: string) =>
      raw.replace("[^closeout]: ", `## Q10. Tomas Reyes leads the build, and Nora Bell stays Larkmoor's account lead\n\n- Evidence: Priya named the two leads for this job.[^leads]\n- Argument: Larkmoor asks for names, and naming them is hers to do.\n- Limits: her decision as of 2026-10-20.\n- Serves: requirement 4.8.[^rfp]\n\n[^closeout]: `);
    const agent = inside(run).agentProvider;
    const was = agent.run.bind(agent);
    let revised = "";
    inside(run).agentProvider = Object.assign(Object.create(agent) as typeof agent, {
      run: async (t: unknown) => {
        const key = inside(run).currentKey;
        const r = await was(t);
        const text = r.text.replace("- Serves: requirement 4.8, who will lead the work, and criterion\n  5.3.[^rfp]", "- Serves: criterion 5.3.[^rfp]");
        if (key === "revise:priya") revised = text;
        if (key === "lead") return { ...r, text: added(revised) };
        if (key === "proposal:answered" && signs) return { ...r, text: text.replace(/(id: experience,[^}]*x-animamesh-claims: \[[^\]]*)\]/, "$1, Q10]") };
        return { ...r, text };
      },
    });
    play(run, "priya", (s) => {
      if (s.key === "request.point 4.8") return Object.keys(s.actions).includes("claim") ? { action: "claim", text: "Say that Tomas leads the build and Nora stays account lead: my decision. [[script:lead]]" } : { action: "pass" };
      if (s.key === "sign.decide" && run.world.clock.date() === "2026-10-28" && !signs) return { action: "refuse", text: "not yet" };
      return null;
    });
    return run;
  };

  it("a point no claim answers can get its claim: made, signed, and only then in the proposal", async () => {
    const run = leaderless("claimed", true);
    await run.play();
    expect(run.record.request).toMatchObject({ open: ["4.1", "4.7", "4.8"], claimed: ["4.8"], answered: ["4.1", "4.8"], leftOut: [{ point: "4.7" }], left: [] });
    expect(run.record.signatures.filter((s) => s.by === "priya").map((s) => s.signed)).toEqual([true, true]);
    const checks = await runChecks(run);
    expect(checks.filter((c) => !c.ok)).toEqual([]);
    // On the screen her own agent is asked for the claim, and the editor for the proposal.
    const events = readFileSync(path.join(run.opts.runDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { phase: string; kind: string; data?: { action?: string; asks?: string } });
    expect(events.filter((e) => e.phase === "request" && e.data?.action === "ask_agent").map((e) => e.data!.asks)).toEqual(["own", "editor"]);
    // An output that names a claim the file does not have still fails, whatever earlier versions held.
    const rel = `${PURSUIT}/proposal.md`;
    run.world.writeBundle(TEAM, rel, run.world.readBundle(TEAM, rel)!.replace("Q10", "Q11"));
    expect(byId(await runChecks(run), "rewrites_kept").details.join()).toMatch(/K10 .*names Q11, which is not a claim here/);
  }, 60_000);

  it("an answer that is a no, in the proposal from a signed claim that does not name the point: she is told, and has it named", async () => {
    // Both runs on Sonnet 5.6 of 2026-12-28 failed here: "46 weeks, not the 30 asked" was claimed, signed and said to the client.
    const seen: Record<string, { text: string; actions: string[] }> = {};
    const play43 = async (label: string, action: string, namesIt: boolean, over: (s: { key: string }, run: Run) => Awaited<ReturnType<Player["decide"]>> | null = () => null) => {
      const run = scripted(label);
      const agent = inside(run).agentProvider;
      const was = agent.run.bind(agent);
      // Nobody's claim names 4.3 at first: each says it serves the approach instead.
      const unnamed = (text: string) => text.replace(/- Serves: [\s\S]*?(?=\n\n)/g, (serves) => serves.replace(/requirement\s+4\.3/g, "criterion 5.3"));
      const named = (text: string) => text.replace(/(## Q9\. [\s\S]*?- Serves: )criterion 5\.3/, "$1requirement 4.3");
      let revised = "";
      inside(run).agentProvider = Object.assign(Object.create(agent) as typeof agent, {
        run: async (t: unknown) => {
          const key = inside(run).currentKey;
          const r = await was(t);
          if (key === "lead") return { ...r, text: namesIt ? named(revised) : revised.replace("with no slack.", "with no slack at all.") };
          const text = unnamed(r.text);
          if (key === "revise:priya") revised = text;
          return { ...r, text: text.replace("## The requirements\n\n", "## The requirements\n\n- 4.3, live within 30 weeks: on the last day you allow, 9 August\n  2027 (Q9).[^experience]\n") };
        },
      });
      play(run, "priya", (s) => {
        const said = over(s, run);
        if (said) return said;
        if (!/^request\.(?:point|unclaimed) 4\.3$/.test(s.key)) return null;
        seen[s.key] = { text: s.text, actions: Object.keys(s.actions) };
        return s.key === "request.point 4.3" ? { action, text: "It is our answer. [[script:lead]]" } : { action: "pass" };
      });
      await run.play();
      return run;
    };
    const run = await play43("named", "name_it", true);
    const asked = seen["request.point 4.3"]!;
    expect(asked.text).toMatch(/No claim of ours says it answers this point\. The proposal does speak of it, from these claims, whose Serves lines do not name it:\n- Q\d+ \(qualifications-claims\.md\): The site goes live once, on 2027-08-09/);
    expect(asked.actions).toEqual(["claim", "name_it", "leave_out", "pass"]);
    expect(run.record.request).toMatchObject({ claimed: ["4.3"], left: [] });
    expect(run.record.request!.answered).toContain("4.3");
    expect(run.record.signatures.filter((s) => s.by === "priya").map((s) => s.signed)).toEqual([true, true]);
    expect((await runChecks(run)).filter((c) => !c.ok)).toEqual([]);

    // An agent that does not do it changes nothing: she is asked once more, and the point stays open.
    const not = await play43("not-named", "name_it", false);
    expect(seen["request.unclaimed 4.3"]!.actions).toEqual(["leave_out", "pass"]);
    expect(not.record.request).toMatchObject({ claimed: [], left: ["4.3"] });
    expect(byId(await runChecks(not), "request_answered").ok).toBe(false);

    // Named and not signed: the proposal takes the claim already, and the point is still not answered.
    const unsigned = await play43("named-unsigned", "name_it", true, (s, r) => (s.key === "sign.decide" && r.world.clock.date() === "2026-10-28" ? { action: "refuse", text: "not yet" } : null));
    expect(unsigned.record.request).toMatchObject({ claimed: [], left: expect.arrayContaining(["4.3"]) as string[] });
    expect(unsigned.record.request!.answered).not.toContain("4.3");
    const check = byId(await runChecks(unsigned), "request_answered");
    expect(check.ok).toBe(false);
    expect(check.details.join("\n")).toMatch(/4\.3 is answered only from Q9, in a file its owner has not signed as it is now/);
  }, 60_000);

  it("another person's claim is shown to her, and only its owner can have it name a point", async () => {
    const run = scripted("not-hers");
    let asked: { text: string; actions: string[] } | undefined;
    const agent = inside(run).agentProvider;
    const was = agent.run.bind(agent);
    // Nora's C5 no longer says it answers 4.6, and the proposal goes on speaking of the point from it.
    inside(run).agentProvider = Object.assign(Object.create(agent) as typeof agent, {
      run: async (t: unknown) => {
        const r = await was(t);
        return { ...r, text: r.text.replace(/- Serves: [\s\S]*?(?=\n\n)/g, (serves) => serves.replace(/requirement\s+4\.6/g, "criterion 5.1")) };
      },
    });
    play(run, "priya", (s) => {
      if (s.key !== "request.point 4.6") return null;
      asked = { text: s.text, actions: Object.keys(s.actions) };
      return { action: "pass" };
    });
    await run.play();
    expect(asked!.text).toMatch(/whose Serves lines do not name it:\n- C5 \(client-claims\.md\): \S/);
    expect(asked!.actions).toEqual(["claim", "leave_out", "pass"]);
  }, 60_000);

  it("and a claim she does not sign stays out of the proposal", async () => {
    const run = leaderless("unsigned-claim", false);
    await run.play();
    expect(run.record.request).toMatchObject({ claimed: [], answered: ["4.1"], left: ["4.8"] });
    expect(byId(await runChecks(run), "request_answered").ok).toBe(false);
  }, 60_000);
});

describe("mesh harness: what stands on a claims file says which claims it took", () => {
  it("the gate refuses a source that names none; a review reads the file whole; lineage follows only what was taken", async () => {
    const run = scripted("took");
    await run.play();
    const { world } = run;
    const rel = `${PURSUIT}/qualifications-claims.md`;
    const held = world.readBundle(TEAM, rel)!;
    const put = (file: string, raw: string) => {
      const abs = path.join(world.dirOf("priya"), "drafts", "team", PURSUIT, file);
      world.setDraftAside("priya", `team/${PURSUIT}/${file}`);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, raw, "utf8");
      return contributeDraft(world, "priya", `team/${PURSUIT}/${file}`, "revision");
    };
    type Entry = Record<string, unknown>;
    const edit = (change: (e: Entry[]) => Entry[], body = (b: string) => b) => {
      const c = parseConcept(held)!;
      c.frontmatter.sources = change(c.frontmatter.sources as Entry[]);
      c.body = body(c.body);
      return serializeConcept(c);
    };
    const unnamed = await put("qualifications-claims.md", edit((es) => es.map((e) => (e.id === "estimate" ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== "x-animamesh-claims")) : e))));
    expect(unnamed.refused).toMatch(/rests on approach-claims\.md and does not say which claims it took/);
    expect(world.readBundle(TEAM, rel)).toBe(held);
    const review = await put("2026-10-29-second-look.md", `---\ntype: reference\ntitle: A second look\ndescription: The estimate, read again.\ndate: 2026-10-29\nsources:\n  - { id: file, resource: approach-claims.md, x-animamesh-role: evidence }\n---\n\n# A second look\n\nIt adds up.[^file]\n\n[^file]: approach-claims.md\n`);
    expect(review.ok, review.refused).toBe(true);
    // Q8 is built on A7, says so in its source entry, and here no longer in its text: a page on Q8 still reaches Tomas's log.
    const quiet = await put("qualifications-claims.md", edit((es) => es.map((e) => (e.id === "estimate" ? { ...e, "x-animamesh-claims": ["A7"] } : e)), (b) => b.replace(/ \(A7\)|\(A7\)/g, "")));
    expect(quiet.ok, quiet.refused).toBe(true);
    const price = lineageOf(await loadBundle(path.join(world.dirOf(TEAM), "bundle"))).claims.get("Q8")!;
    expect(price.uses).toContain("A7");
  }, 60_000);
});

describe("mesh harness: the pages", () => {
  it("import only what is there, by the names it is exported under", () => {
    let seen = 0;
    for (const f of PAGE_FILES.filter((x) => x.endsWith(".js"))) {
      const src = readFileSync(path.join(UI, f.slice(4)), "utf8");
      for (const m of src.matchAll(/^import \{([^}]+)\} from "\.\/([\w-]+\.js)";$/gm)) {
        const from = readFileSync(path.join(UI, m[2]!), "utf8");
        for (const name of m[1]!.split(",").map((n) => n.trim())) {
          seen++;
          expect(from, `${f} takes ${name} from ${m[2]}`).toMatch(new RegExp(`^export (?:async )?(?:const|let|function|class) ${name}\\b`, "m"));
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
    for (const f of readdirSync(UI).filter((x) => x.endsWith(".html"))) {
      for (const m of readFileSync(path.join(UI, f), "utf8").matchAll(/(?:src|href)="(\/ui\/[^"]+)"/g)) expect(PAGE_FILES, `${f} asks for ${m[1]}`).toContain(m[1]);
    }
  });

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
      const { events } = (await (await fetch(`${base}/api/events?run=20261220-000000-screen`)).json()) as { events: Array<{ kind: string; who: string; text: string; data?: Record<string, unknown> }> };
      expect(events.filter((e) => e.kind === "phase").map((e) => e.text)).toEqual(["start", "claims", "edges", "review", "answer", "sign", "assemble", "deck", "fact", "refresh", "request", "send"]);
      expect(events.some((e) => e.kind === "contribution" && typeof e.data?.content === "string" && String(e.data.content).includes("type: proposal"))).toBe(true);
      expect(events.at(-1)?.data).toMatchObject({ final: true, passed: true });
      const since = (await (await fetch(`${base}/api/events?run=20261220-000000-screen&since=${events.length - 1}`)).json()) as { events: unknown[] };
      expect(since.events).toHaveLength(1);
      // The screen says who was asked: the agent that then goes to work, a person's own or the team's editor.
      const meta = (await (await fetch(`${base}/api/meta`)).json()) as Record<string, unknown>;
      const screen = initialState(meta);
      let asked = 0;
      for (const e of events) {
        apply(screen, e);
        if (e.kind !== "event" || !e.data?.working) continue;
        asked++;
        const p = screen.people[e.who]!;
        expect(p.lastAsk?.to, `${e.who} asks`).toBe(e.data.brain === TEAM ? "editor" : p.agent);
      }
      expect(asked).toBeGreaterThan(8);
      for (const page of ["/", "/proposal", "/deck", ...PAGE_FILES]) expect((await fetch(`${base}${page}`)).status).toBe(200);
      expect((await fetch(`${base}/api/events?run=..`)).status).toBe(404);
      expect((await fetch(`${base}/api/events?run=..%2F..%2Fpackage.json`)).status).toBe(404);
      expect((await fetch(`${base}/ui/..%2F..%2Fpackage.json`)).status).toBe(404);
      expect((await fetch(`${base}/ui/fonts/..%2F..%2F..%2Fpackage.json`)).status).toBe(404);
      expect((await fetch(`${base}/api/deck?run=..`)).status).toBe(404);
      const deck = (await (await fetch(`${base}/api/deck?run=20261220-000000-screen`)).json()) as { slides: unknown[]; change?: { pages: number[]; redone: number[] } };
      expect(deck.slides).toHaveLength(14);
      expect(deck.change).toMatchObject({ pages: [2, 3], redone: [3], was: "23", now: "27" });
      expect(JSON.stringify(deck)).not.toMatch(/commission|part time|reduced hours|hallway|private\//i);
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
