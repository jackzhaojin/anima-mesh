import { describe, it, expect, afterEach } from "vitest";
import * as path from "node:path";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { getConcept, type Concept } from "../src/okf/bundle-core.js";
import { checkConformance } from "../src/okf/conformance.js";
import { checkClaims, claimTiers, claimsOf, credit, conceptTier, sentencesOf } from "../src/okf/claims.js";
import { actorIssues, brainConfigProblems, brainIssues } from "../src/brains/core.js";
import { runEditHook } from "../src/okf/edit-hook.js";
import type { InstanceConfig } from "../src/instance/config-core.js";
import { DEFAULT_CONFIG } from "../src/instance/config-core.js";
import { makeTree, cleanup, concept, minimalAnimaMeshFiles, minimalOkfFiles } from "./helpers.js";

/** v3.2 claims and multiplayer (spec section 3; 02, R9, R15, R24): every rule a warning. */

const roots: string[] = [];
async function tree(files: Record<string, string>): Promise<string> {
  const root = await makeTree(files);
  roots.push(root);
  return root;
}
afterEach(async () => {
  while (roots.length) await cleanup(roots.pop()!);
});
const fm = (lines: string[], body = "Body.") => `---\n${lines.join("\n")}\n---\n\n${body}\n`;
const rules = (issues: { rule: string }[]) => issues.map((i) => i.rule).sort();

const FACTS = {
  "facts/rate.md": fm(["type: fact", "date: 2026-12-01", 'generated: { by: human:ada, at: "2026-12-01T10:00:00Z" }'], "Rate 150 per hour."),
  "facts/slot.md": fm(["type: fact", "date: 2026-11-01", 'generated: { by: claude-code/test, at: "2026-11-01T10:00:00Z" }'], "The slot is 20 minutes."),
  "facts/garden.md": fm(["type: fact", "date: 2026-10-01"], "The garden is 40 square meters."),
  "facts/tax.md": fm(["type: fact", "date: 2026-10-01"], "The filing is due in April."),
};

describe("one file, one lineage: the checks (warnings, scoped)", () => {
  it("never flags older prose with sources and no footnotes", async () => {
    const b = await loadBundle(await tree({ ...minimalOkfFiles(), ...FACTS, "notes/prose.md": fm(["type: reference", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }]"], "We charge by the hour.") }));
    expect(checkClaims(b, getConcept(b, "notes/prose.md")!, [])).toEqual([]);
  });

  it("a claim's tier never depends on which claim was asked first (a citation cycle is cut the same way)", async () => {
    const cyc = (order: string[]) =>
      tree({
        ...minimalOkfFiles(),
        "notes/a.md": fm(["type: reference", "sources:", "  - { id: b, resource: b.md, x-animamesh-role: evidence }", "  - { id: i, resource: an interview with the client, x-animamesh-role: evidence }"], "A."),
        "notes/b.md": fm(["type: reference", "sources:", "  - { id: a, resource: a.md, x-animamesh-role: evidence }"], "B."),
        "out/o.md": fm(["type: claims", "sources:", "  - { id: a, resource: ../notes/a.md, x-animamesh-role: evidence }", "  - { id: b, resource: ../notes/b.md, x-animamesh-role: evidence }"], order.join(" ")),
      });
    for (const order of [["First on A.[^a]", "Then on B.[^b]"], ["Then on B.[^b]", "First on A.[^a]"]]) {
      const b = await loadBundle(await cyc(order));
      const t = claimTiers(b, "out/o.md")!;
      expect(t.find((x) => x.claim.text.startsWith("Then on B"))!.tier).toBe("unknown");
      expect(t.find((x) => x.claim.text.startsWith("First on A"))!.tier).toBe("unknown");
    }
  });

  it("a footnote written as an example in code is not a citation", async () => {
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "notes/how.md": fm(["type: reference", "sources: [{ id: spec, resource: https://example.org/spec }]"], "End each sentence with `[^id]`.\n\n```\nThe rate is 150.[^r]\n```\n"),
      }),
    );
    expect(checkClaims(b, getConcept(b, "notes/how.md")!, [])).toEqual([]);
  });

  it("footnote-no-sources: footnotes in a file that declares no ids; okf/footnote-source stays as in v3.1", async () => {
    const b = await loadBundle(
      await tree({
        ...minimalAnimaMeshFiles(),
        ...FACTS,
        "work/a.md": fm(["type: claims"], "The rate is 150.[^r]"),
        "work/b.md": fm(["type: claims", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }]"], "The rate is 150.[^r] And more.[^nope]"),
      }),
    );
    const r = checkConformance(b, "animamesh");
    expect(rules(r.issues.filter((i) => i.path === "work/a.md"))).toEqual(["animamesh/footnote-no-sources"]);
    expect(rules(r.issues.filter((i) => i.path === "work/b.md"))).toEqual(["okf/footnote-source"]);
  });

  it("uncited-source: an evidence source no footnote cites; intent and guidance are exempt", async () => {
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        ...FACTS,
        "work/c.md": fm(
          [
            "type: claims",
            "sources:",
            "  - { id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }",
            "  - { id: s, resource: ../facts/slot.md, x-animamesh-role: evidence }",
            '  - { id: ask, resource: "the ask, 2026-12-01", x-animamesh-role: intent }',
            "  - { id: style, resource: ../facts/garden.md, x-animamesh-role: guidance }",
          ],
          "The rate is 150.[^r]",
        ),
      }),
    );
    const issues = checkClaims(b, getConcept(b, "work/c.md")!, []);
    expect(issues.map((i) => i.rule)).toEqual(["animamesh/uncited-source"]);
    expect(issues[0]!.message).toMatch(/`s` \(evidence\)/);
  });

  it("uncited-source: a source a history entry names counts as cited", async () => {
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        ...FACTS,
        "work/h.md": fm(
          [
            "type: claims",
            "date: 2026-12-01",
            "x-animamesh-history:",
            "  - { as_of: 2026-11-01, was: Rate 130, sources: [old] }",
            "sources:",
            "  - { id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }",
            "  - { id: old, resource: ../facts/slot.md, x-animamesh-role: prior }",
          ],
          "The rate is 150.[^r]",
        ),
      }),
    );
    expect(checkClaims(b, getConcept(b, "work/h.md")!, [])).toEqual([]);
  });

  it("split-candidate: groups of claims that share no lineage; linked sources stay one group", async () => {
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        ...FACTS,
        "work/mixed.md": fm(
          ["type: claims", "sources:", "  - { id: g, resource: ../facts/garden.md, x-animamesh-role: evidence }", "  - { id: t, resource: ../facts/tax.md, x-animamesh-role: evidence }"],
          "The garden is 40 square meters.[^g] It needs new beds.[^g] The filing is due in April.[^t] Receipts go in the box.[^t]",
        ),
        "notes/talk.md": fm(["type: reference", "memory-layer: working", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }, { id: s, resource: ../facts/slot.md }]"]),
        "work/one-topic.md": fm(
          ["type: claims", "sources:", "  - { id: n, resource: ../notes/talk.md, x-animamesh-role: evidence }", "  - { id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }", "  - { id: s, resource: ../facts/slot.md, x-animamesh-role: evidence }"],
          "The rate is 150.[^r] It is billed hourly.[^r] The slot is 20 minutes.[^s] Plan for 18.[^s] Notes agree.[^n]",
        ),
      }),
    );
    expect(checkClaims(b, getConcept(b, "work/mixed.md")!, []).map((i) => i.rule)).toEqual(["animamesh/split-candidate"]);
    expect(checkClaims(b, getConcept(b, "work/one-topic.md")!, [])).toEqual([]);
  });

  it("split-candidate on the dream page shape: a one-topic page stays quiet, a merged two-topic page warns", async () => {
    const note = (topic: string, n: number, src?: string) =>
      fm(["type: reference", "memory-layer: working", "status: deprecated", `superseded_by: ../../topics/${topic}.md`, "date: 2026-11-0" + n, ...(src ? [`sources: [{ id: f, resource: ${src}, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }]`] : [])]);
    const page = (priors: string[], evidence: string[], body: string) =>
      fm(
        [
          "type: reference",
          "memory-layer: semantic",
          "date: 2026-11-04",
          "sources:",
          ...priors.map((p) => `  - { id: ${path.basename(p, ".md")}, resource: ${p}, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-0${p.slice(-4, -3)} }`),
          ...evidence.map((e) => `  - { id: ${path.basename(e, ".md")}, resource: ${e}, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }`),
        ],
        body,
      );
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        ...FACTS,
        // one topic: four notes that cite nothing in common, each footnoted twice
        "notes/talk/n1.md": note("talk", 1),
        "notes/talk/n2.md": note("talk", 2),
        "notes/talk/n3.md": note("talk", 3),
        "notes/talk/n4.md": note("talk", 4),
        "topics/talk.md": page(
          ["../notes/talk/n1.md", "../notes/talk/n2.md", "../notes/talk/n3.md", "../notes/talk/n4.md"],
          [],
          "A.[^n1] B.[^n1] C.[^n2] D.[^n2] E.[^n3] F.[^n3] G.[^n4] H.[^n4]",
        ),
        // two topics merged on one page: garden notes on the garden fact, tax notes on the tax fact
        "notes/mix/n1.md": note("mixed", 1, "../../facts/garden.md"),
        "notes/mix/n2.md": note("mixed", 2, "../../facts/garden.md"),
        "notes/mix/n3.md": note("mixed", 3, "../../facts/tax.md"),
        "notes/mix/n4.md": note("mixed", 4, "../../facts/tax.md"),
        "topics/mixed.md": page(
          ["../notes/mix/n1.md", "../notes/mix/n2.md", "../notes/mix/n3.md", "../notes/mix/n4.md"],
          ["../facts/garden.md", "../facts/tax.md"],
          "The garden is 40 square meters.[^n1][^garden] It needs beds.[^n2][^garden] The filing is due in April.[^n3][^tax] Receipts go in the box.[^n4][^tax]",
        ),
        // a record listing several facts with a document each is one topic: never a split candidate
        "facts/memberships.md": fm(
          ["type: fact", "date: 2026-10-01", "sources:", "  - { id: club, resource: https://example.org/club }", "  - { id: gym, resource: https://example.org/gym }"],
          "Club member since 2019.[^club] Club tier is gold.[^club] Gym renews in May.[^gym] Gym is paid yearly.[^gym]",
        ),
      }),
    );
    expect(checkClaims(b, getConcept(b, "topics/talk.md")!, [])).toEqual([]);
    expect(checkClaims(b, getConcept(b, "topics/mixed.md")!, []).map((i) => i.rule)).toEqual(["animamesh/split-candidate"]);
    expect(checkClaims(b, getConcept(b, "facts/memberships.md")!, [])).toEqual([]);
  });

  it("never checks a frozen or retired file: it can never be fixed", async () => {
    const body = "The rate is 150.[^r]";
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "records/old.md": fm(["type: record", "immutable: true"], body),
        "notes/retired.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "x-animamesh-retired-reason: nothing to keep"], body),
        "notes/live.md": fm(["type: reference", "memory-layer: working"], body),
      }),
    );
    expect(checkClaims(b, getConcept(b, "records/old.md")!, [])).toEqual([]);
    expect(checkClaims(b, getConcept(b, "notes/retired.md")!, [])).toEqual([]);
    expect(checkClaims(b, getConcept(b, "notes/live.md")!, []).map((i) => i.rule)).toEqual(["animamesh/footnote-no-sources"]);
  });

  it("unsourced-output: an outward output with no sources, or no footnotes", async () => {
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        ...FACTS,
        "out/bare.md": fm(["type: proposal"], "We can start Monday."),
        "out/unfootnoted.md": fm(["type: proposal", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }]"], "We charge 150 an hour."),
        "out/good.md": fm(["type: proposal", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }]"], "We charge 150 an hour.[^r]"),
      }),
    );
    const outward = ["proposal"];
    expect(checkClaims(b, getConcept(b, "out/bare.md")!, outward).map((i) => i.rule)).toEqual(["animamesh/unsourced-output"]);
    expect(checkClaims(b, getConcept(b, "out/unfootnoted.md")!, outward).map((i) => i.rule)).toEqual(["animamesh/unsourced-output"]);
    expect(checkClaims(b, getConcept(b, "out/good.md")!, outward)).toEqual([]);
    expect(checkClaims(b, getConcept(b, "out/bare.md")!, [])).toEqual([]); // not outward unless configured
  });

  it("intent-only-claim: an ask is not support; the claim's tier reads unknown", async () => {
    const b = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "work/d.md": fm(["type: claims", 'sources: [{ id: ask, resource: "the ask in chat, 2026-12-01", x-animamesh-role: intent }]'], "We will cut the price.[^ask]"),
      }),
    );
    expect(checkClaims(b, getConcept(b, "work/d.md")!, []).map((i) => i.rule)).toEqual(["animamesh/intent-only-claim"]);
    expect(claimTiers(b, "work/d.md")![0]!.tier).toBe("unknown");
  });
});

describe("sentences (v3.2.1): a stop inside quotes does not end one", () => {
  const texts = (body: string) => claimsOf({ body } as Concept).map((c) => c.text);

  it("keeps a quoted form label whole, so the claim does not start mid-label", () => {
    const unit = 'Q5 "Where is your studio? (Town, Region)" (short text); Q6 "What do you make?" (short text).[^form]';
    expect(sentencesOf(unit)).toEqual([unit]);
    expect(texts(`- ${unit}`)).toEqual(['Q5 "Where is your studio? (Town, Region)" (short text); Q6 "What do you make?" (short text).']);
  });

  it("does the same inside curly quotes", () => {
    expect(sentencesOf("The form asks “Why join? Tell us more.” in full.[^form] Next one.[^b]")).toEqual([
      "The form asks “Why join? Tell us more.” in full.[^form]",
      "Next one.[^b]",
    ]);
  });

  it("still ends sentences outside quotes, footnote markers kept with their sentence", () => {
    expect(sentencesOf('Rate 150.[^r] The "slot" is 20 minutes![^s] Why? Nobody said.')).toEqual([
      "Rate 150.[^r]",
      'The "slot" is 20 minutes![^s]',
      "Why?",
      "Nobody said.",
    ]);
  });

  it("an unpaired quote protects nothing, so a stray inch mark never swallows the paragraph", () => {
    expect(sentencesOf('A 5" screen. It ships in May.[^r] The case is extra.[^c]')).toEqual([
      'A 5" screen.',
      "It ships in May.[^r]",
      "The case is extra.[^c]",
    ]);
  });
});

describe("derived tiers and credit (spec section 3)", () => {
  const files = {
    ...minimalOkfFiles(),
    ...FACTS,
    "work/inferred.md": fm(["type: claims", 'sources: [{ id: len, resource: "inferred from slot and run sheet", x-animamesh-premises: [slot, runsheet] }]'], "The talk runs 18 minutes.[^len]"),
    "out/note.md": fm(
      [
        "type: proposal",
        'generated: { by: claude-code/test, at: "2026-12-02T10:00:00Z" }',
        "sources:",
        '  - { id: call, resource: "call with Bo Lin, 2026-11-28", author: human:bo, x-animamesh-role: evidence }',
        "  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence }",
        '  - { id: len, resource: "inferred from slot and run sheet", x-animamesh-premises: [slot, runsheet], x-animamesh-confirmed: { by: human:ada, at: "2026-12-02T11:00:00Z" } }',
        "  - { id: built, resource: ../work/inferred.md, x-animamesh-role: evidence }",
      ],
      "Bo wants the long version.[^call] We charge 150 an hour.[^rate] The talk runs 18 minutes.[^len] The demo fits.[^built]",
    ),
  };

  it("shows stated, sourced and inferred, a confirmed inferred claim, and weakest-tier propagation", async () => {
    const b = await loadBundle(await tree(files));
    const t = claimTiers(b, "out/note.md")!;
    expect(t.map((x) => x.tier)).toEqual(["stated", "sourced", "inferred", "inferred"]);
    expect(t[2]!.confirmedBy).toEqual(["human:ada"]);
    // the fourth claim cites a concept whose own claim is inferred: the weakest tier propagates
    expect(conceptTier(b, "work/inferred.md")).toBe("inferred");
    const out: string[] = [];
    expect(await main(["okf", "lineage", "--claims", "out/note.md", "--instance", b.root], { log: (s) => out.push(s), error: (s) => out.push(s) })).toBe(0);
    expect(out.join("\n")).toMatch(/inferred \(confirmed by human:ada\)/);
    expect(out.join("\n")).toMatch(/weakest: inferred/);
  });

  it("okf credit rolls up people and agents from the bundle alone", async () => {
    const b = await loadBundle(await tree(files));
    const rows = credit(b, "out/note.md")!;
    const by = Object.fromEntries(rows.map((r) => [r.actor, r]));
    expect(by["human:bo"]).toMatchObject({ kind: "person", footnotes: 1, authored: 1 });
    expect(by["human:ada"]).toMatchObject({ kind: "person", footnotes: 1 });
    expect(by["claude-code/test"]!.kind).toBe("agent");
    expect(rows.filter((r) => r.kind === "person").length).toBe(2);
    const out: string[] = [];
    expect(await main(["okf", "credit", "out/note.md", "--instance", b.root], { log: (s) => out.push(s), error: (s) => out.push(s) })).toBe(0);
    expect(out.join("\n")).toMatch(/\| human:bo \| person \| 1 \|/);
  });
});

describe("the actor check (02, R15)", () => {
  const cfg = (identity: Record<string, unknown>): InstanceConfig => ({ ...DEFAULT_CONFIG, identity: { principal: { name: "Ada Moss" }, ...identity } } as InstanceConfig);
  const files = {
    ...minimalAnimaMeshFiles(),
    "agents/hub.md": fm(["type: agent", "name: hub", "level: L1", "harness: anthropic-api", "model: test-model"]),
    "facts/a.md": fm(["type: fact", "date: 2026-12-01", 'generated: { by: human:mallory, at: "2026-12-01T10:00:00Z" }']),
    "facts/b.md": fm(["type: fact", "date: 2026-12-01", 'generated: { by: human:ada-m, at: "2026-12-01T10:00:00Z" }']),
    "facts/c.md": fm(["type: fact", "date: 2026-12-01", 'generated: { by: rogue-bot/1, at: "2026-12-01T10:00:00Z" }']),
    "facts/d.md": fm(["type: fact", "date: 2026-12-01", 'generated: { by: anthropic-api/test-model, at: "2026-12-01T10:00:00Z" }', 'verified: { by: anima-mesh/3.2.0, at: "2026-12-01T11:00:00Z" }']),
  };

  it("says nothing when neither members nor agents are declared", async () => {
    const b = await loadBundle(await tree(files));
    expect(actorIssues(b, cfg({}))).toEqual([]);
  });

  it("members: a non-member human warns; a member alias is fine", async () => {
    const b = await loadBundle(await tree(files));
    const issues = actorIssues(b, cfg({ members: [{ id: "ada", name: "Ada Moss", role: "owner", aliases: ["ada-m"] }] }));
    expect(issues.map((i) => i.path)).toEqual(["facts/a.md"]);
    expect(issues[0]!.message).toMatch(/human:mallory, who is not a member/);
  });

  it("agents: an agent matching no pattern warns; the roster's cognition and the engine are always allowed", async () => {
    const b = await loadBundle(await tree(files));
    const issues = actorIssues(b, cfg({ agents: ["claude-code/*"] }));
    expect(issues.map((i) => i.path)).toEqual(["facts/c.md"]);
  });

  it("a malformed okf type list is a warning and is ignored: never a crash, never a substring match", async () => {
    const root = await tree({
      "animamesh.config.json": JSON.stringify({ bundle: "bundle", okf: { sourceOfTruthTypes: { fact: true }, outwardTypes: "proposal, offer" } }),
      ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`bundle/${k}`, v])),
      "bundle/work/pro.md": fm(["type: pro", "title: Not an outward output"], "Plain text."),
    });
    const out: string[] = [];
    const code = await main(["validate", "--instance", root], { log: (x) => out.push(x), error: (x) => out.push(x) });
    const text = out.join("\n");
    expect(text).not.toMatch(/is not a function/);
    expect(text).toMatch(/okf\.sourceOfTruthTypes must be a list of type names/);
    expect(text).toMatch(/okf\.outwardTypes must be a list of type names/);
    expect(text).not.toMatch(/work\/pro\.md.*unsourced-output/);
    expect(code).toBe(0);
  });

  it("a malformed member or pattern never crashes the check, and an advisory typo never blocks linked brains", async () => {
    const b = await loadBundle(await tree(files));
    const bad = cfg({ members: [{ name: "Ada", role: "owner" }, null, { id: "bo", name: "Bo", role: "approver", aliases: [42] }], agents: "claude-code/*" });
    expect(() => brainIssues(b, bad)).not.toThrow();
    const issues = brainIssues(b, bad);
    expect(issues.some((i) => i.rule === "brains/config" && /members\[0\]\.id/.test(i.message))).toBe(true);
    expect(issues.filter((i) => i.rule === "animamesh/actor-member" && /aliases must be a list|identity\.agents must be a list/.test(i.message))).toHaveLength(2);
    // the advisory keys are not config errors: linked-brain reads and exports keep working
    expect(brainConfigProblems(cfg({ agents: "claude-code/*", members: [{ id: "ada", name: "Ada", role: "owner", aliases: [42] }] }))).toEqual([]);
  });

  it("the edit hook warns in a marked brain and stays as v3.1.0 in an unmarked one", async () => {
    const config = JSON.stringify({ identity: { principal: { name: "Ada Moss" }, members: [{ id: "ada", name: "Ada Moss", role: "owner" }] } });
    const brainFiles = (index?: string) => {
      const out: Record<string, string> = { "animamesh.config.json": config };
      for (const [rel, text] of Object.entries({ ...minimalAnimaMeshFiles(), ...(index ? { "index.md": index } : {}), "facts/a.md": files["facts/a.md"] })) out[`bundle/${rel}`] = text;
      return out;
    };
    const run = async (root: string) => {
      const err: string[] = [];
      const code = await runEditHook(JSON.stringify({ tool_input: { file_path: path.join(root, "bundle/facts/a.md") } }), { error: (s) => err.push(s) });
      return { code, err: err.join("\n") };
    };
    expect(await run(await tree(brainFiles()))).toEqual({ code: 0, err: "" });
    const marked = await run(await tree(brainFiles('---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.2"\n---\n\n# I\n')));
    expect(marked.code).toBe(2);
    expect(marked.err).toContain("[warning] animamesh/actor-member");
  });
});
