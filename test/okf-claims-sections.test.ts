import { describe, it, expect, afterEach } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { getConcept } from "../src/okf/bundle-core.js";
import { checkClaims, claimSectionsOf, claimTiers, claimUsers, claimsOf, formatClaimTiers } from "../src/okf/claims.js";
import { checkClaimsFile, claimsPlan, factTokens } from "../src/okf/claims-check.js";
import { V32_RULES } from "../src/okf/facts.js";
import { formatLineage } from "../src/okf/lineage.js";
import { checkConformance } from "../src/okf/conformance.js";
import { makeTree, cleanup, minimalAnimaMeshFiles, minimalOkfFiles } from "./helpers.js";

/**
 * v3.2.4, a claim as its own section (docs/lineage.md): in a `type: claims`
 * file a heading that opens with an id is one claim, and the labelled lines
 * under it are its evidence, argument, limits and what it serves. Every
 * other file, and a claims file with no such heading, reads as it did.
 */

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
const loadBundleOf = async (files: Record<string, string>) => loadBundle(await tree(files));
const sectionProblemsOf = (b: Awaited<ReturnType<typeof loadBundle>>, rel = "work/points.md") =>
  checkClaims(b, getConcept(b, rel)!, [])
    .filter((i) => i.rule === "animamesh/claim-incomplete")
    .map((i) => i.message);
const rules = (issues: { rule: string }[]) => issues.map((i) => i.rule).sort();
function capture() {
  const out: string[] = [];
  return { io: { log: (s: string) => out.push(s), error: (s: string) => out.push(s) }, text: () => out.join("\n") };
}
async function cli(...args: string[]) {
  const c = capture();
  const code = await main(args, c.io);
  return { code, out: c.text() };
}

const FACTS = {
  "facts/talks.md": fm(["type: fact", "date: 2026-08-04", 'generated: { by: human:ada, at: "2026-08-04T10:00:00Z" }'], "One talk, 20 minutes, 60 people."),
  "facts/rate.md": fm(["type: fact", "date: 2026-07-01"], "The day rate is 1,200."),
  "facts/boundary.md": fm(["type: fact", "date: 2026-03-10"], "No client delivery."),
};
const SOURCES = [
  "sources:",
  '  - { id: ask, resource: "Ada in chat, 2026-08-06: what may we point to", author: human:ada, x-animamesh-role: intent }',
  "  - { id: talks, resource: ../facts/talks.md, x-animamesh-role: evidence }",
  "  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence }",
  "  - { id: boundary, resource: ../facts/boundary.md, x-animamesh-role: guidance }",
];
/** The older shape: a numbered list, the claim in bold, then footnoted sentences. */
const OLD_BODY = [
  "# Proof points",
  "",
  "1. **We have explained this to a room.** One talk of 20 minutes, to 60",
  "   people, on 2026-08-04.[^talks] One talk is not a habit.[^talks]",
  "2. **The day rate is 1,200.** Set on 2026-07-01.[^rate] It is the rate we quote.[^rate]",
  "",
  "[^talks]: Talks, as of 2026-08-04",
  "[^rate]: Rate, as of 2026-07-01",
].join("\n");
/** The same two claims, one section each. */
const NEW_BODY = [
  "# Proof points",
  "",
  "Made for one ask.[^ask]",
  "",
  "## Talks",
  "",
  "### C1. We have explained this to a room",
  "",
  "- Evidence: one talk of 20 minutes, to 60 people, on",
  "  2026-08-04.[^talks]",
  "- Argument: a public talk is something a stranger can check.",
  "- Limits: one talk is not a habit, so say \"has spoken\".",
  "- Serves: the ask for something to point to.[^ask]",
  "",
  "## Money",
  "",
  "### C2. The day rate is 1,200",
  "",
  "**Evidence.** Set on 2026-07-01.[^rate]",
  "",
  "**Argument:** the fact is the rate itself, so the claim restates it.",
  "",
  "**Serves**: the price line, inside the boundary.[^boundary]",
  "",
  "## Notes",
  "",
  "This heading ends the claim above.",
  "",
  "[^ask]: The ask",
  "[^talks]: Talks, as of 2026-08-04",
  "[^rate]: Rate, as of 2026-07-01",
  "[^boundary]: Boundary",
].join("\n");
const claimsFile = (body: string, extra: string[] = []) => fm(["type: claims", "date: 2026-08-06", ...extra, ...SOURCES], body);
const base = () => ({ ...minimalOkfFiles(), ...FACTS });

describe("the fence: nothing changes for a file that is not a sectioned claims file", () => {
  it("the same body under another type is still read as footnoted sentences", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/points.md": fm(["type: reference", ...SOURCES], NEW_BODY) }));
    const c = getConcept(b, "work/points.md")!;
    expect(claimSectionsOf(c)).toEqual([]);
    const claims = claimsOf(c);
    expect(claims.every((x) => x.id === undefined)).toBe(true);
    // every footnoted sentence on its own, the Serves lines included
    expect(claims.map((x) => x.ids.join())).toEqual(["ask", "talks", "ask", "rate", "boundary"]);
    expect(rules(checkClaims(b, c, []))).not.toContain("animamesh/claim-incomplete");
  });

  it("a claims file in the older shape reads as it did: sentences, the split rule, no completeness check", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(OLD_BODY) }));
    const c = getConcept(b, "work/points.md")!;
    expect(claimSectionsOf(c)).toEqual([]);
    expect(claimsOf(c)).toHaveLength(4);
    expect(claimsOf(c)[0]!.text).toMatch(/^We have explained this to a room\.\*\* One talk of 20 minutes/);
    // two groups of two claims that share no sources: the v3.2.0 split rule still speaks here
    expect(rules(checkClaims(b, c, []))).toEqual(["animamesh/split-candidate"]);
  });
});

describe("logging needs no claims file: that is for producing something (docs/lineage.md)", () => {
  it("everyday notes pass every v3.2 rule with no warning and no claims file, however they say where they came from", async () => {
    const from = '  - { id: ben, resource: "Ben, 2026-02-03: told the agent", author: human:ben, x-animamesh-role: evidence }';
    const note = (type: string, body: string, extra: string[] = []) => fm([`type: ${type}`, 'title: "A note"', "description: What happened.", "date: 2026-02-03", ...extra], body);
    const files: Record<string, string> = {
      ...minimalAnimaMeshFiles(),
      "events/2026/2026-02-03-no-source.md": note("event", "The trip moves to 12 March. Ana pays on Friday."),
      "events/2026/2026-02-03-source-and-footnote.md": note("event", "Check-up done.[^ben]\n\n[^ben]: Ben", ["sources:", from]),
      "events/2026/2026-02-03-source-no-footnote.md": note("event", "Check-up done. The next one is on 3 August and costs 90.", ["sources:", from]),
      "events/2026/2026-02-03-source-with-no-role.md": note("event", "Check-up done.", ["sources:", '  - { id: ben, resource: "Ben told the agent" }']),
      "events/2026/2026-02-03-half-footnoted.md": note("event", "Check-up done.[^ben] The next one is on 3 August.\n\nAna pays 90 for it.\n\n[^ben]: Ben", ["sources:", from]),
      "events/2026/2026-02-03-running-note.md": note("event", "Check-up done. The next one is on 3 August.", ["memory-layer: episodic", "sources:", from]),
      "facts/rent.md": note("fact", "The rent is 1,900.", ['x-animamesh-history: [{ as_of: 2025-02-01, was: "The rent is 1,800." }]', "sources:", from]),
      "decisions/2026/2026-02-03-keep-the-car.md": note("decision", "Ana and Ben decided it over dinner."),
    };
    const root = await tree(files);
    const index = path.join(root, "index.md");
    await writeFile(index, files["index.md"]!.replace(/^---\n/, '---\nx-animamesh-okf-profile: "3.2"\n'), "utf8");
    const bundle = await loadBundle(root);
    const report = checkConformance(bundle, "animamesh");
    const logged = Object.keys(files).filter((f) => /^(events|facts|decisions)\//.test(f));
    expect(logged).toHaveLength(8);
    expect(report.issues.filter((i) => i.path !== undefined && logged.includes(i.path))).toEqual([]);
    expect(claimsPlan(bundle).files).toEqual([]);
    // What does get asked for is the date: without one nobody can say when it was so.
    await writeFile(path.join(root, "facts/rent.md"), fm(["type: fact", 'title: "The rent"', "description: No date."], "The rent is 1,900."), "utf8");
    const undated = checkConformance(await loadBundle(root), "animamesh");
    // An error, and not the warning it is in a brain without the marker: so the eight above did pass with every v3.2 rule on.
    expect(undated.issues.filter((i) => i.path === "facts/rent.md").map((i) => [i.rule, i.level])).toEqual([["animamesh/undated-truth", "error"]]);
  });
});

describe("a claim section: one claim, with its evidence, argument, limits and what it serves", () => {
  it("reads the heading as the claim and every label form as its part, at any heading level", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(NEW_BODY) }));
    const c = getConcept(b, "work/points.md")!;
    expect(claimSectionsOf(c)).toEqual([
      {
        id: "C1",
        text: "We have explained this to a room",
        evidence: ["one talk of 20 minutes, to 60 people, on 2026-08-04."],
        argument: "a public talk is something a stranger can check.",
        limits: 'one talk is not a habit, so say "has spoken".',
        serves: "the ask for something to point to.",
        ids: ["talks"],
        evidenceIds: ["talks"],
        limitsIds: [],
        servesIds: ["ask"],
        otherIds: [],
        servesRaw: expect.any(String),
        retired: false,
      },
      {
        id: "C2",
        text: "The day rate is 1,200",
        evidence: ["Set on 2026-07-01."],
        argument: "the fact is the rate itself, so the claim restates it.",
        limits: null,
        serves: "the price line, inside the boundary.",
        ids: ["rate"],
        evidenceIds: ["rate"],
        limitsIds: [],
        servesIds: ["boundary"],
        otherIds: [],
        servesRaw: expect.any(String),
        retired: false,
      },
    ]);
    // prose outside the sections is still read sentence by sentence, in reading order
    const claims = claimsOf(c);
    expect(claims.map((x) => x.id ?? `sentence ${x.index}`)).toEqual(["sentence 1", "C1", "C2"]);
    expect(claims[1]).toMatchObject({ index: 2, ids: ["talks"], servesIds: ["ask"] });
    // The two claims rest on disjoint evidence and that is not a split: the ask binds the file.
    // The one warning is the loose sentence, read as before: it cites only the ask.
    const issues = checkClaims(b, c, []);
    expect(rules(issues)).toEqual(["animamesh/intent-only-claim"]);
    expect(issues[0]!.message).toMatch(/^claim 1 \("Made for one ask\."\)/);
  });

  it("the tier comes from the evidence; Serves names the ask and is never support", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(NEW_BODY) }));
    const t = claimTiers(b, "work/points.md")!;
    expect(t.map((x) => [x.claim.id ?? "-", x.tier])).toEqual([
      ["-", "unknown"], // the loose sentence cites only the ask
      ["C1", "sourced"], // the Serves line cites the ask, and the ask does not pull the tier down
      ["C2", "sourced"],
    ]);
    expect(t[1]!.sources.map((s) => s.id)).toEqual(["talks"]);
    const text = formatClaimTiers("work/points.md", "Points", t);
    expect(text).toContain("  C1. We have explained this to a room\n     sourced <- [^talks] evidence: ../facts/talks.md (sourced)\n     argument: a public talk is something a stranger can check.");
    expect(text).toContain('     limits: one talk is not a habit, so say "has spoken".\n     serves: the ask for something to point to.');
    // C2 has no limits line, and none is printed
    expect(text).toMatch(/C2\. The day rate is 1,200\n {5}sourced <- .*\n {5}argument: .*\n {5}serves: the price line/);
  });

  it("evidence that cites only the ask is still intent-only, named by the claim's id", async () => {
    const body = "## C1. We are wanted\n\n- Evidence: Ada asked for it.[^ask]\n- Argument: she asked.\n- Serves: the ask.[^ask]\n";
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    // (the two evidence sources the body never cites warn on their own, as before)
    const issues = checkClaims(b, getConcept(b, "work/points.md")!, []).filter((i) => i.rule !== "animamesh/uncited-source");
    expect(rules(issues)).toEqual(["animamesh/intent-only-claim"]);
    expect(issues[0]!.message).toMatch(/^claim C1 \("We are wanted"\) cites only intent sources/);
    expect(claimTiers(b, "work/points.md")![0]!.tier).toBe("unknown");
  });
});

describe("what two reviews of v3.2.4 found, before the tag", () => {
  it("the fence: an older claims file whose ordinary headings look like ids reads exactly as before", async () => {
    const body = [
      "# Outlook",
      "",
      "## Q3: Pipeline",
      "",
      "Three leads came in.[^talks] Two are warm.[^talks]",
      "",
      "## FY26: Outlook",
      "",
      "The rate holds.[^rate] It is the rate we quote.[^rate]",
      "",
      "## H1. First half",
      "",
      "> ## C1. what the client wrote",
      "",
      "<!--",
      "## C2. A claim someone commented out",
      "- Evidence: nothing.[^talks]",
      "-->",
      "",
      "```",
      "## C3. A claim in a code sample",
      "- Evidence: nothing.[^talks]",
      "```",
    ].join("\n");
    const asClaims = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    const asNote = await loadBundle(await tree({ ...base(), "work/points.md": fm(["type: reference", ...SOURCES], body) }));
    const c = getConcept(asClaims, "work/points.md")!;
    expect(claimSectionsOf(c)).toEqual([]);
    // the same claims, word for word, as when the file is not a claims file at all
    expect(claimsOf(c)).toEqual(claimsOf(getConcept(asNote, "work/points.md")!));
    expect(claimsOf(c)).toHaveLength(5);
    // and the checks it had: the v3.2.0 split rule speaks, the v3.2.4 ones stay silent
    expect(rules(checkClaims(asClaims, c, []))).toEqual(["animamesh/split-candidate"]);
  });

  it("in a sectioned file, an id heading with no lines is a claim only beside claims with its letters", async () => {
    const body = [
      "## C1. Real",
      "- Evidence: one talk.[^talks]",
      "- Argument: it happened.",
      "- Serves: the ask.",
      "",
      "## Q3: Pipeline",
      "",
      "Three leads.[^rate]",
      "",
      "## C5. Not written yet",
      "",
      "> ## C9. quoted",
      "",
      "<!--",
      "## C8. commented",
      "-->",
    ].join("\n");
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    const c = getConcept(b, "work/points.md")!;
    // Q3 is a group heading an older file had: left alone, its prose read as before. C5 is a claim someone started.
    expect(claimSectionsOf(c).map((x) => x.id)).toEqual(["C1", "C5"]);
    expect(claimsOf(c).map((x) => x.id ?? x.text)).toEqual(["C1", "Three leads.", "C5"]);
    expect(checkClaims(b, c, []).filter((i) => i.rule === "animamesh/claim-incomplete").map((i) => i.message)).toEqual([
      'claim C5 ("Not written yet"): no Evidence line (what the sources say, footnoted); no Argument line (why the evidence supports it); no Serves line (which part of the ask, or which rule, it answers)',
    ]);
  });

  it("labels are read line by line: no blank lines needed, any order, nested bullets, bold, italic and plain forms, any level", async () => {
    const body = [
      "## C1. No blank lines between the labels",
      "Evidence: one talk.[^talks]",
      "Argument: it happened in public.",
      "Serves: the boundary.[^boundary]",
      "#### C2. Serves first, in bold and italic forms",
      "*Serves:* the ask.[^ask]",
      "__Evidence.__ the rate.[^rate]",
      "**Argument**: the claim restates it.",
      "###### C3. Nested bullets and other lines",
      "- Serves:",
      "  - the price line[^ask]",
      "  - the boundary[^boundary]",
      "- Evidence: the rate,",
      "  wrapped onto a second line.[^rate]",
      "",
      "  A second paragraph of evidence.[^talks]",
      "- Argument: it adds up.",
      "- Confirmed: yes, Ada, 2026-08-06, as she wrote.[^ask]",
      "- Limits: as of 2026-07-01, and the boundary narrows it.[^boundary]",
      "Note: a plain line after a label runs on from it.",
      "**Checked:** a bold label starts a line of its own.[^talks]",
    ].join("\n");
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    const [c1, c2, c3] = claimSectionsOf(getConcept(b, "work/points.md")!);
    expect(c1).toMatchObject({ evidence: ["one talk."], argument: "it happened in public.", serves: "the boundary.", ids: ["talks"], servesIds: ["boundary"] });
    expect(c2).toMatchObject({ evidence: ["the rate."], argument: "the claim restates it.", serves: "the ask.", ids: ["rate"], servesIds: ["ask"] });
    expect(c3).toMatchObject({
      evidence: ["the rate, wrapped onto a second line. A second paragraph of evidence."],
      argument: "it adds up.",
      limits: "as of 2026-07-01, and the boundary narrows it. Note: a plain line after a label runs on from it.",
      serves: "the price line the boundary",
      // Support is the heading, the Evidence and the Argument. A record cited to bound the claim, what the
      // claim serves, and any other line (a confirmation, a check) are cited and are not support.
      ids: ["rate", "talks"],
      evidenceIds: ["rate", "talks"],
      limitsIds: ["boundary"],
      servesIds: ["ask", "boundary"],
      otherIds: ["ask", "talks"],
    });
    expect(checkClaims(b, getConcept(b, "work/points.md")!, [])).toEqual([]);
  });

  it("the fence again: prose that happens to begin with a label word is not a label", async () => {
    // an older claims file: an id-like heading, and wrapped lines that start "limits.", "evidence:" and "- evidence.pdf"
    const body = [
      "## FY26: Outlook",
      "",
      "We tested the model to its",
      "limits. Three deals signed.[^talks]",
      "evidence: the rate held.[^rate] It is the rate we quote.[^rate]",
      "",
      "- evidence.pdf is in the drive.[^talks]",
      "- Serves us well.[^rate]",
      "- argument: none worth having.[^talks]",
    ].join("\n");
    const asClaims = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    const asNote = await loadBundle(await tree({ ...base(), "work/points.md": fm(["type: reference", ...SOURCES], body) }));
    const c = getConcept(asClaims, "work/points.md")!;
    expect(claimSectionsOf(c)).toEqual([]);
    expect(claimsOf(c)).toEqual(claimsOf(getConcept(asNote, "work/points.md")!));
    expect(rules(checkClaims(asClaims, c, []))).not.toContain("animamesh/claim-incomplete");
  });

  it("what a third review found: one stray label is not a claim, and odd lines keep their place", async () => {
    // An older file: three group headings that look like ids, and one line of prose that begins "Limits:".
    const old = ["## Q1: Pipeline", "", "One lead.[^talks]", "", "## Q2: Pipeline", "", "Two leads.[^talks]", "", "## Q3: Pipeline", "", "Three leads.[^rate]", "Limits: signed deals only."].join("\n");
    const asClaims = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(old) }));
    const asNote = await loadBundle(await tree({ ...base(), "work/points.md": fm(["type: reference", ...SOURCES], old) }));
    expect(claimSectionsOf(getConcept(asClaims, "work/points.md")!)).toEqual([]);
    expect(claimsOf(getConcept(asClaims, "work/points.md")!)).toEqual(claimsOf(getConcept(asNote, "work/points.md")!));

    const body = [
      "Never write `<!--` in a claims file.[^ask]",
      "",
      "## C1. Odd lines",
      "- Evidence: the record, as `[^ask]` would be written.[^talks] <!-- was [^rate] -->",
      "- Argument: say `has spoken`, never `speaks often`.",
      "**Sign-off (Ada):** yes, by email.[^boundary]",
      "- Limits: never write `<!--` here.",
      "- Serves: the ask.",
      "",
      "---",
      "",
      "## C2. The claim after it is still read",
      "- Evidence:",
      "- Argument: nothing was said above.",
      "- Serves: the ask.",
    ].join("\n");
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    const [c1, c2] = claimSectionsOf(getConcept(b, "work/points.md")!);
    expect(c1).toMatchObject({
      // a footnote inside code or inside a one-line comment is not a citation
      ids: ["talks"],
      otherIds: ["boundary"],
      // the text keeps its inline code, and the rule under the section is not part of it
      argument: "say `has spoken`, never `speaks often`.",
      limits: "never write `<!--` here.",
      serves: "the ask.",
    });
    // an Evidence label with nothing after it is no evidence
    expect(c2).toMatchObject({ id: "C2", evidence: [], evidenceIds: [] });
    expect(sectionProblemsOf(b)).toEqual(['claim C2 ("The claim after it is still read"): no Evidence line (what the sources say, footnoted)']);
  });

  it("validate never throws on a file whose type is not a string, however it is cited", async () => {
    const files = {
      ...base(),
      "work/odd.md": "---\ntype: { toString: 1 }\n---\n\n## C1. x\n- Evidence: y.[^a]\n- Argument: z.\n",
      "out/a.md": fm(["type: note", "sources:", "  - { id: claims, resource: ../work/odd.md, x-animamesh-claims: [C1] }"], "Once.[^claims]"),
    };
    const root = await tree(files);
    const v = await cli("validate", root);
    expect(v.out).not.toMatch(/TypeError|Cannot convert/);
    const b = await loadBundle(root);
    expect(() => checkClaims(b, getConcept(b, "out/a.md")!, [])).not.toThrow();
    expect(() => claimsPlan(b)).not.toThrow();
  });

  it("a footnote keeps its role: a tab-indented bullet stays with its label, and only Evidence and Argument are support", async () => {
    const body = [
      "## C1. Two asks",
      "- Evidence: the talks record.",
      "- Argument: it happened.",
      "- Limits: outreach only.",
      "Note: the boundary says so.[^boundary]",
      "- Serves: two asks",
      "\t- Ada's[^ask]",
      "## C2. Argument alone",
      "- Argument: the rule says so.[^boundary]",
      "- Serves: the ask.",
    ].join("\n");
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    const [c1, c2] = claimSectionsOf(getConcept(b, "work/points.md")!);
    // the note runs on from Limits and the nested bullet from Serves: neither footnote became support
    expect(c1).toMatchObject({ ids: [], evidenceIds: [], limitsIds: ["boundary"], servesIds: ["ask"], limits: "outreach only. Note: the boundary says so.", serves: "two asks Ada's" });
    expect(c2).toMatchObject({ ids: ["boundary"], evidenceIds: [], evidence: [] });
    expect(checkClaims(b, getConcept(b, "work/points.md")!, []).filter((i) => i.rule === "animamesh/claim-incomplete").map((i) => i.message)).toEqual([
      'claim C1 ("Two asks"): no footnote on its Evidence (footnote it to a source of this file)',
      'claim C2 ("Argument alone"): no Evidence line (what the sources say, footnoted)',
    ]);
  });

  it("a file with Windows line endings reads the same", async () => {
    const unix = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(NEW_BODY) }));
    const windows = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(NEW_BODY).replace(/\n/g, "\r\n") }));
    expect(claimSectionsOf(getConcept(windows, "work/points.md")!)).toEqual(claimSectionsOf(getConcept(unix, "work/points.md")!));
    expect(claimSectionsOf(getConcept(windows, "work/points.md")!)).toHaveLength(2);
  });

  it("a very long heading or line costs its length, not its square", () => {
    const body = `## C1. a${" ".repeat(20000)}b\n- Evidence:${" ".repeat(20000)}x.[^talks]\n- Evidence :${" ".repeat(20000)}\u2028y\n${"z".repeat(200000)}\n| ${"**a ".repeat(20000)} |\n`;
    const started = performance.now();
    const c = { relPath: "w.md", body, frontmatter: { type: "claims" } } as unknown as Parameters<typeof claimsOf>[0];
    expect(claimsOf(c)).toHaveLength(1);
    factTokens(body);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe("animamesh/claim-incomplete (a warning, v3.2 rule set)", () => {
  const body = [
    "## C1. Has everything",
    "- Evidence: one talk.[^talks]",
    "- Argument: it happened.",
    "- Serves: the ask.",
    "## C2. No evidence",
    "- Argument: trust me.",
    "- Serves: the ask.",
    "## C3. No argument and no serves",
    "- Evidence: the rate.[^rate]",
    "## C1. The id again",
    "- Evidence: one talk.[^talks]",
    "- Argument: it happened.",
    "- Serves: the ask.",
  ].join("\n");

  it("names what each claim is missing, and an id used twice", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(body) }));
    const issues = checkClaims(b, getConcept(b, "work/points.md")!, []).filter((i) => i.rule === "animamesh/claim-incomplete");
    expect(issues.map((i) => i.message)).toEqual([
      'claim C2 ("No evidence"): no Evidence line (what the sources say, footnoted)',
      'claim C3 ("No argument and no serves"): no Argument line (why the evidence supports it); no Serves line (which part of the ask, or which rule, it answers)',
      "claim id C1 is used 2 times: an id names one claim",
    ]);
    expect(V32_RULES.has("animamesh/claim-incomplete")).toBe(true);
    expect(V32_RULES.has("animamesh/claim-not-found")).toBe(true);
    // a claim with no evidence reads unknown, and validate shows the rule as a warning
    expect(claimTiers(b, "work/points.md")!.find((t) => t.claim.id === "C2")!.tier).toBe("unknown");
    const v = await cli("validate", b.root);
    expect(v.out).toMatch(/\[warning\] animamesh\/claim-incomplete @ work\/points\.md — claim C2/);
    expect(v.out).not.toMatch(/\[error\] animamesh\/claim-incomplete/);
  });

  it("never checks a frozen or retired claims file", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/frozen.md": claimsFile(body, ["immutable: true"]), "work/old.md": claimsFile(body, ["status: deprecated"]) }));
    expect(checkClaims(b, getConcept(b, "work/frozen.md")!, [])).toEqual([]);
    expect(checkClaims(b, getConcept(b, "work/old.md")!, [])).toEqual([]);
  });
});

describe("naming the claims an output took (x-animamesh-claims)", () => {
  const output = (claims: string, resource = "../work/points.md", bodyText = "We have spoken once.[^claims]") =>
    fm(["type: note", "sources:", `  - { id: claims, resource: ${resource}, x-animamesh-role: evidence, x-animamesh-claims: ${claims} }`], bodyText);

  it("shows on the edge, lists who used each claim, and warns on an id the claims file does not have", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(NEW_BODY), "out/a.md": output("[C1]"), "out/b.md": output("[C1, C9]"), "out/c.md": output("C2", "../work/points.md", "No footnote here.") }));
    expect(formatLineage(b, "out/a.md")).toContain("<- evidence: work/points.md  [claim C1]");
    expect(formatLineage(b, "out/b.md")).toContain("<- evidence: work/points.md  [claims C1, C9]");
    expect([...claimUsers(b, "work/points.md")]).toEqual([
      ["C1", ["out/a.md", "out/b.md"]],
      ["C9", ["out/b.md"]],
      ["C2", ["out/c.md"]],
    ]);
    expect(claimTiers(b, "work/points.md")!.map((t) => t.usedBy)).toEqual([undefined, ["out/a.md", "out/b.md"], ["out/c.md"]]);
    expect(checkClaims(b, getConcept(b, "out/a.md")!, [])).toEqual([]);
    const bad = checkClaims(b, getConcept(b, "out/b.md")!, []);
    expect(rules(bad)).toEqual(["animamesh/claim-not-found"]);
    expect(bad[0]!.message).toBe("`x-animamesh-claims` names C9, and work/points.md has no such claim (it has C1, C2)");
    // a file with the key and no footnotes is still checked for it; a single id may be written bare
    expect(checkClaims(b, getConcept(b, "out/c.md")!, [])).toEqual([]);
  });

  it("warns when the cited file has no claim sections, and stays quiet about a file outside the bundle", async () => {
    const b = await loadBundle(await tree({ ...base(), "work/points.md": claimsFile(OLD_BODY), "out/a.md": output("[C1]"), "out/far.md": output("[C1]", "https://example.com/claims") }));
    const issues = checkClaims(b, getConcept(b, "out/a.md")!, []);
    expect(issues.map((i) => i.message)).toEqual(["`x-animamesh-claims` names C1, and work/points.md has no claim sections: only a claims file with one section per claim has ids to name"]);
    expect(checkClaims(b, getConcept(b, "out/far.md")!, [])).toEqual([]);
  });
});

describe("okf claims plan", () => {
  it("lists each claims file by shape, and who cites a sectioned one without naming claims", async () => {
    const b = await loadBundle(
      await tree({
        ...base(),
        "work/new.md": claimsFile(NEW_BODY),
        "work/old.md": claimsFile(OLD_BODY),
        "work/half.md": claimsFile("## C1. Half\n\n- Evidence: one talk.[^talks]\n- Argument: it happened.\n"),
        "work/retired.md": claimsFile(OLD_BODY, ["status: deprecated"]),
        "out/a.md": fm(["type: note", "sources:", "  - { id: claims, resource: ../work/new.md, x-animamesh-role: evidence }"], "Once.[^claims]"),
        "out/b.md": fm(["type: note", "sources:", "  - { id: claims, resource: ../work/new.md, x-animamesh-claims: [C1] }"], "Once.[^claims]"),
      }),
    );
    const plan = claimsPlan(b);
    expect(plan.files).toEqual([
      { path: "work/half.md", shape: "sections", claims: 1, incomplete: 1 },
      { path: "work/new.md", shape: "sections", claims: 2, incomplete: 0 },
      { path: "work/old.md", shape: "sentences", claims: 4, incomplete: 0 },
    ]);
    expect(plan.unnamed).toEqual([{ path: "out/a.md", claimsFile: "work/new.md" }]);
    // an id used twice is something to fix, in the plan as in the check
    const twice = "## C1. One\n- Evidence: a.[^talks]\n- Argument: b.\n- Serves: c.\n## C1. Two\n- Evidence: a.[^talks]\n- Argument: b.\n- Serves: c.\n";
    expect(claimsPlan(await loadBundle(await tree({ ...base(), "work/twice.md": claimsFile(twice) }))).files).toEqual([{ path: "work/twice.md", shape: "sections", claims: 2, incomplete: 1 }]);
    const text = (await cli("okf", "claims", "plan", "--instance", b.root)).out;
    expect(text).toContain("sentences  work/old.md: 4 footnoted sentence(s), the older shape");
    expect(text).toContain("sections   work/half.md: 1 claim(s), 1 to fix (okf claims check work/half.md)");
    expect(text).toContain("  out/a.md <- work/new.md");
    expect(text).toContain("found by reading, not by this plan");
  });
});

describe("okf claims check: the shape is whole, and a rewrite lost nothing", () => {
  const status = (r: { rules: Array<{ id: string; status: string }> }) => Object.fromEntries(r.rules.map((x) => [x.id, x.status]));
  const table = [
    "# Claims",
    "",
    "| Id | Claim | Supports | Sources | Ada |",
    "|---|---|---|---|---|",
    "| A1 | One talk of 20 minutes to 60 people on 2026-08-04. | ROOM | [^talks] | yes 2026-08-06 |",
    "| A2 | The day rate is 1,200, set 2026-07-01. | PRICE | [^rate] | yes 2026-08-06 |",
    "",
    "[^talks]: Talks",
    "[^rate]: Rate",
  ].join("\n");
  const sectioned = (opts: { dropA2?: boolean; dropConfirm?: boolean } = {}) =>
    [
      "# Claims",
      "",
      "## A1. One talk of 20 minutes to 60 people on 2026-08-04",
      "",
      "- Evidence: the talks record.[^talks]",
      "- Argument: the record is the talk itself.",
      "- Serves: ROOM, the ask for a room.",
      `- Confirmed: yes ${opts.dropConfirm ? "" : "2026-08-06"}`,
      "",
      ...(opts.dropA2
        ? ["| Id | Claim |", "|---|---|", "| A2 | The day rate is 1,200, set 2026-07-01. yes 2026-08-06 [^rate] |"]
        : ["## A2. The day rate is 1,200, set 2026-07-01", "", "- Evidence: the rate record.[^rate]", "- Argument: the claim restates the fact.", "- Serves: PRICE.", "- Confirmed: yes 2026-08-06"]),
      "",
      "[^talks]: Talks",
      "[^rate]: Rate",
    ].join("\n");
  const before = (body = table, type = "fact") => ({ ...base(), "work/claims.md": fm([`type: ${type}`, "date: 2026-08-06", "markings: [finance]", ...SOURCES], body) });
  const after = (body: string, head: string[] = ["type: claims", "date: 2026-08-06", "markings: [finance]", ...SOURCES]) => ({ ...base(), "work/claims.md": fm(head, body) });

  it("a table of claims converted to sections passes every rule, and the type may change", async () => {
    const r = checkClaimsFile(await loadBundle(await tree(after(sectioned()))), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(r).toMatchObject({ claims: 2, compared: true });
    expect(new Set(Object.values(status(r)))).toEqual(new Set(["pass"]));
  });

  it("K1 and K6: a claim left as a table row, and an id that is no longer a claim", async () => {
    const r = checkClaimsFile(await loadBundle(await tree(after(sectioned({ dropA2: true })))), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(status(r)).toMatchObject({ K1: "fail", K6: "fail", K7: "pass", K8: "pass" });
    expect(r.rules[0]!.details).toEqual(["1 claim(s) are still table rows, not sections: A2"]);
    expect(r.rules.find((x) => x.id === "K6")!.details[0]).toBe("1 id(s) from before are not claim sections now: A2");
  });

  it("K4, K5, K8, K9: a changed source, a footnote no longer cited, a number that went missing, a marking that moved", async () => {
    const head = ["type: claims", "date: 2026-08-06", "markings: [internal]", ...SOURCES.filter((l) => !l.includes("id: boundary")).map((l) => l.replace("../facts/rate.md", "../facts/talks.md"))];
    const body = sectioned({ dropConfirm: true }).replace("the rate record.[^rate]", "the rate record.[^talks]");
    const r = checkClaimsFile(await loadBundle(await tree(after(body, head))), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(status(r)).toEqual({ K1: "pass", K2: "pass", K3: "pass", K4: "fail", K5: "fail", K6: "pass", K7: "pass", K8: "fail", K9: "fail", K10: "pass" });
    const detail = (id: string) => r.rules.find((x) => x.id === id)!.details;
    expect(detail("K4")).toEqual(["source id rate was changed", "source id boundary is gone"]);
    expect(detail("K5")).toEqual(["[^rate] was cited before and is cited nowhere now"]);
    expect(detail("K8")[0]).toBe("1 value(s) appear less often than before: 2026-08-06 (2 before, 1 now)");
    expect(detail("K9")).toEqual(["`markings` was changed"]);
  });

  it("K2 and K3 need no baseline; a new file, or no baseline at all, skips the comparison", async () => {
    const body = "## C1. Thin\n\n- Evidence: somewhere.[^nowhere]\n- Limits: thin.\n";
    const now = await loadBundle(await tree(after(body)));
    const alone = checkClaimsFile(now, "work/claims.md", null)!;
    expect(status(alone)).toEqual({ K1: "pass", K2: "fail", K3: "fail", K4: "skip", K5: "skip", K6: "skip", K7: "skip", K8: "skip", K9: "skip", K10: "pass" });
    expect(alone.rules.find((x) => x.id === "K3")!.details).toEqual(["footnote [^nowhere] matches no `sources[].id`"]);
    const fresh = checkClaimsFile(now, "work/claims.md", await loadBundle(await tree(base())))!;
    expect(fresh.compared).toBe(false);
    expect(fresh.rules.find((x) => x.id === "K4")!.details).toEqual(["the file is new since the baseline"]);
    expect(checkClaimsFile(now, "work/none.md", null)).toBeNull();
  });

  it("the command: exit 0 on a clean conversion, 1 on a loss, 2 on a bad path; --baseline is a copy taken before", async () => {
    const was = await tree(before());
    const good = await tree(after(sectioned()));
    const ok = await cli("okf", "claims", "check", "work/claims.md", "--instance", good, "--baseline", was);
    expect(ok.code, ok.out).toBe(0);
    expect(ok.out).toMatch(/^okf claims check work\/claims\.md against .*: 2 claim section\(s\)\nPASS K1 /);
    expect(ok.out).toContain("PASS - the shape is whole, and every source, footnote, claim it could recognize, date and number from before is still there.");
    expect(ok.out).toContain("the review step's call");
    const lossy = await cli("okf", "claims", "check", "bundle/work/claims.md", "--instance", await tree(after(sectioned({ dropConfirm: true }))), "--baseline", was);
    expect(lossy.code).toBe(1);
    expect(lossy.out).toMatch(/FAIL K8 .*\n {7}FAIL 1 value\(s\) appear less often than before: 2026-08-06 \(2 before, 1 now\)/);
    expect((await cli("okf", "claims", "check", "work/none.md", "--instance", good, "--baseline", was)).code).toBe(2);
    expect((await cli("okf", "claims", "check", "--instance", good)).code).toBe(2);
    expect((await cli("okf", "claims", "nope", "--instance", good)).code).toBe(2);
    // a folder that is not in git and has no baseline: the shape alone
    const shape = await cli("okf", "claims", "check", "work/claims.md", "--instance", good);
    expect(shape.code, shape.out).toBe(0);
    expect(shape.out).toContain("Nothing was compared with a version before.");
    // --shape asks for that on purpose (a claim changed deliberately), and refuses a baseline beside it
    const lossyShape = await cli("okf", "claims", "check", "work/claims.md", "--shape", "--instance", await tree(after(sectioned({ dropConfirm: true }))));
    expect(lossyShape.code, lossyShape.out).toBe(0);
    expect(lossyShape.out).toMatch(/SKIP K8 .*\n {7}not compared with a version before \(--shape/);
    expect((await cli("okf", "claims", "check", "work/claims.md", "--shape", "--instance", good, "--baseline", was)).code).toBe(2);
    const json = JSON.parse((await cli("okf", "claims", "check", "work/claims.md", "--instance", good, "--baseline", was, "--json")).out);
    expect(json).toMatchObject({ schema: "anima-mesh/claims-check@1", path: "work/claims.md", claims: 2, compared: true });
  });

  it("K10: a live output that names a claim this file does not have fails the check, baseline or none; a frozen one is history", async () => {
    const files = {
      ...after(sectioned()),
      "out/a.md": fm(["type: note", "sources:", "  - { id: claims, resource: ../work/claims.md, x-animamesh-claims: [A1, A7] }"], "Once.[^claims]"),
      "out/b.md": fm(["type: note", "sources:", "  - { id: claims, resource: ../work/claims.md, x-animamesh-claims: [A2] }"], "Once.[^claims]"),
    };
    const r = checkClaimsFile(await loadBundle(await tree(files)), "work/claims.md", null)!;
    expect(r.rules.find((x) => x.id === "K10")).toMatchObject({ status: "fail", details: ["out/a.md names A7, which is not a claim here"] });
    const ok = checkClaimsFile(await loadBundle(await tree({ ...files, "out/a.md": files["out/b.md"]! })), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(status(ok)).toMatchObject({ K9: "pass", K10: "pass" });
    // an output that already left, or was retired, can never be fixed: it is not held against the file
    for (const key of ["immutable: true", "status: deprecated"]) {
      const frozen = { ...files, "out/a.md": fm(["type: note", key, "sources:", "  - { id: claims, resource: ../work/claims.md, x-animamesh-claims: [A1, A7] }"], "Once.[^claims]") };
      expect(checkClaimsFile(await loadBundle(await tree(frozen)), "work/claims.md", null)!.rules.find((x) => x.id === "K10")!.status).toBe("pass");
    }
  });

  it("okf claims report is the claims report under the name the skill uses", async () => {
    const root = await tree(after(sectioned()));
    const a = await cli("okf", "claims", "report", "work/claims.md", "--instance", root);
    const b = await cli("okf", "lineage", "--claims", "work/claims.md", "--instance", root);
    expect(a.code).toBe(0);
    expect(a.out).toBe(b.out);
    expect(a.out).toContain("  A1. One talk of 20 minutes to 60 people on 2026-08-04");
    expect((await cli("okf", "claims", "report", "--instance", root)).code).toBe(2);
    expect((await cli("okf", "claims", "report", "work/none.md", "--instance", root)).code).toBe(2);
  });

  it("K4: an entry with no id may gain one, and two entries that share a resource are told apart", async () => {
    const head = (srcs: string[]) => ["type: claims", "date: 2026-08-06", "sources:", ...srcs];
    const body = "## C1. One\n\n- Evidence: the talks.[^t1]\n- Argument: yes.\n- Serves: the ask.\n";
    const was = await loadBundle(await tree({ ...base(), "work/claims.md": fm(head(["  - ../facts/talks.md", "  - { resource: ../facts/rate.md, title: Rate }", "  - { resource: ../facts/rate.md, title: Rate again }"]), "Old.") }));
    const gained = head(["  - { id: t1, resource: ../facts/talks.md }", "  - { id: r1, resource: ../facts/rate.md, title: Rate }", "  - { resource: ../facts/rate.md, title: Rate again }"]);
    const ok = checkClaimsFile(await loadBundle(await tree({ ...base(), "work/claims.md": fm(gained, body) })), "work/claims.md", was)!;
    expect(ok.rules.find((x) => x.id === "K4")).toMatchObject({ status: "pass" });
    const retitled = gained.map((l) => l.replace("title: Rate again", "title: Something else"));
    const bad = checkClaimsFile(await loadBundle(await tree({ ...base(), "work/claims.md": fm(retitled, body) })), "work/claims.md", was)!;
    expect(bad.rules.find((x) => x.id === "K4")!.details).toEqual(["source resource ../facts/rate.md was changed"]);
  });

  it("K1 and K6: a table of anything but claims is left alone", async () => {
    const data = ["", "| Quarter | Leads |", "|---|---|", "| Q1 | none |", "| Q3 | one |", ""].join("\n");
    const r = checkClaimsFile(await loadBundle(await tree(after(sectioned() + data))), "work/claims.md", await loadBundle(await tree(before(table + data))))!;
    expect(status(r)).toMatchObject({ K1: "pass", K6: "pass", K8: "pass" });
  });

  it("K5: a footnote that moved to another claim, and a claim that now reads weaker, are named though no word changed", async () => {
    // A1 cited [^talks] and A2 cited [^rate]. Swap them: every footnote is still cited somewhere.
    const swapped = sectioned().replace("the talks record.[^talks]", "the talks record.[^rate]").replace("the rate record.[^rate]", "the rate record.[^talks]");
    const r = checkClaimsFile(await loadBundle(await tree(after(swapped))), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(status(r)).toMatchObject({ K5: "fail", K6: "pass", K7: "pass", K8: "pass" });
    expect(r.rules.find((x) => x.id === "K5")!.details).toEqual(["A1 cited [^talks] before and does not now", "A2 cited [^rate] before and does not now"]);
    // A2 keeps [^rate] and gains a source that is only somebody's description: it read sourced, and reads unknown
    const head = ["type: claims", "date: 2026-08-06", "markings: [finance]", ...SOURCES, '  - { id: hearsay, resource: "something heard at a dinner" }'];
    const weaker = sectioned().replace("the rate record.[^rate]", "the rate record,[^rate] and what was said at dinner.[^hearsay]");
    const w = checkClaimsFile(await loadBundle(await tree(after(weaker, head))), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(w.rules.find((x) => x.id === "K5")!.details).toEqual(["A2 read sourced before and reads unknown now: what it rests on got weaker"]);
    // the same source on the Limits line bounds the claim and is not support: nothing got weaker
    const bounded = sectioned().replace("- Serves: PRICE.", "- Limits: not what was said at dinner.[^hearsay]\n- Serves: PRICE.");
    const ok = checkClaimsFile(await loadBundle(await tree(after(bounded, head))), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(ok.rules.find((x) => x.id === "K5")!.status).toBe("pass");
  });

  it("K7: a list is converted whole - one item made a section and its neighbour left in bold is a skipped claim", async () => {
    const list = ["# Claims", "", "1. **We answer within a day.** The log shows", "   it.[^talks]", "2. **We never work", "   weekends.** The same log.[^talks]", "", "[^talks]: Log"].join("\n");
    const section = ["## C1. We answer within a day", "", "- Evidence: the log shows it.[^talks]", "- Argument: the log is ours.", "- Serves: the ask.", ""];
    const left = ["2. **We never work", "   weekends.** The same log.[^talks]", ""];
    const was = await loadBundle(await tree(before(list, "claims")));
    // left behind above the sections, where it still reads as a list item
    const above = checkClaimsFile(await loadBundle(await tree(after(["# Claims", "", ...left, ...section, "[^talks]: Log"].join("\n")))), "work/claims.md", was)!;
    expect(above.rules.find((x) => x.id === "K7")!.details).toEqual(['"We never work weekends" is still a list item, and other items of its list are claim sections now: convert it too']);
    // left behind under the section, where it reads as part of C1: still named
    const under = checkClaimsFile(await loadBundle(await tree(after(["# Claims", "", ...section, ...left, "[^talks]: Log"].join("\n")))), "work/claims.md", was)!;
    expect(under.rules.find((x) => x.id === "K7")!.details).toEqual(['"We never work weekends" was a claim and is no claim heading now']);
  });

  it("K7: a bold list of things that are not claims, left as it was, is not a lost claim", async () => {
    const notYet = ["", "## Not claimable yet", "", "- **A big client logo.** No source.", "- **An award.** No source.", ""].join("\n");
    const kept = checkClaimsFile(await loadBundle(await tree(after(sectioned() + notYet))), "work/claims.md", await loadBundle(await tree(before(table + notYet))))!;
    expect(status(kept)).toMatchObject({ K7: "pass" });
    // dropping one of them is still a loss
    const dropped = checkClaimsFile(await loadBundle(await tree(after(sectioned() + notYet.replace("- **An award.** No source.\n", "")))), "work/claims.md", await loadBundle(await tree(before(table + notYet))))!;
    expect(dropped.rules.find((x) => x.id === "K7")!.details).toEqual(['"An award" was a claim and is no claim heading now']);
  });

  it("K7: a claim that was dropped or reworded is named, even when no number went with it", async () => {
    const list = ["# Claims", "", "1. **We answer within a day.** The log shows it.[^talks]", "2. **We never work weekends.** The same log.[^talks]", "", "[^talks]: Log"].join("\n");
    const one = (text: string) => ["# Claims", "", `## C1. ${text}`, "", "- Evidence: the log shows it.[^talks]", "- Argument: the log is ours.", "- Serves: the ask.", "", "[^talks]: Log"].join("\n");
    const was = await loadBundle(await tree(before(list, "claims")));
    const dropped = checkClaimsFile(await loadBundle(await tree(after(one("We answer within a day")))), "work/claims.md", was)!;
    expect(status(dropped)).toMatchObject({ K5: "pass", K6: "pass", K7: "fail", K8: "pass" });
    expect(dropped.rules.find((x) => x.id === "K7")!.details).toEqual(['"We never work weekends" was a claim and is no claim heading now']);
    // a table claim keeps its id, and its heading must say what the row said
    const reworded = sectioned().replace("## A2. The day rate is 1,200, set 2026-07-01", "## A2. The day rate is a competitive 1,200, set 2026-07-01");
    const r = checkClaimsFile(await loadBundle(await tree(after(reworded))), "work/claims.md", await loadBundle(await tree(before())))!;
    expect(r.rules.find((x) => x.id === "K7")!.details).toEqual(['A2 was "The day rate is 1,200, set 2026-07-01" and its heading now says something else']);
  });

  it("K8: a row-number column and a re-wrapped paragraph are layout; a year in a first column is data", async () => {
    const numbered = table.replace("| Id | Claim |", "| # | Id | Claim |").replace("|---|---|---|---|---|", "|---|---|---|---|---|---|").replace("| A1 |", "| 1 | A1 |").replace("| A2 |", "| 2 | A2 |");
    // before: the numbers sit mid-line. after: a re-wrap puts "60." and "2026." at the start of a line.
    const was = before(numbered + "\n\nWe began in 2026. It was about 60. It was full.\n\n1. A list item.\n");
    const now = after(sectioned() + "\n\nWe began in\n2026. It was about\n60. It was full.\n\n- A list item.\n");
    expect(Object.fromEntries(factTokens("about\n60. It was full\n\n60. A list item\n"))).toEqual({ "60": 1 });
    // the next item of a list is an ordinal even after a wrapped line; a number wrapped inside an item is not
    expect(Object.fromEntries(factTokens("1. First, 20 minutes,\n   wrapped to 60\n   people.\n2. Second.\n"))).toEqual({ "20": 1, "60": 1 });
    expect(Object.fromEntries(factTokens("- about\n  60. It was full\n  1. nested\n  2. list\n"))).toEqual({ "60": 1 });
    const r = checkClaimsFile(await loadBundle(await tree(now)), "work/claims.md", await loadBundle(await tree(was)))!;
    expect(status(r)).toMatchObject({ K8: "pass" });
    // a year heading a table's rows is a fact, not a row number
    const years = (y: string) => `\n\n| Year | Deals |\n|---|---|\n| ${y} | one |\n`;
    const changed = checkClaimsFile(await loadBundle(await tree(after(sectioned() + years("2025")))), "work/claims.md", await loadBundle(await tree(before(table + years("2024")))))!;
    expect(changed.rules.find((x) => x.id === "K8")!.details[0]).toBe("1 value(s) appear less often than before: 2024 (1 before, 0 now)");
  });

  it("a claims table numbered 1, 2, 3: each row is a claim, its number is kept, and a dropped one is named", async () => {
    const numbered = ["# Claims", "", "| No | Claim | Sources |", "|---|---|---|", "| 1 | We answer within a day. | [^talks] |", "| 2 | We never work weekends. | [^talks] |", "", "[^talks]: Log"].join("\n");
    const sec = (id: string, text: string) => [`## ${id}. ${text}`, "", "- Evidence: the log.[^talks]", "- Argument: the log is ours.", "- Serves: the ask.", ""];
    const was = await loadBundle(await tree(before(numbered, "claims")));
    const whole = ["# Claims", "", ...sec("W1", "We answer within a day"), ...sec("W2", "We never work weekends"), "[^talks]: Log"].join("\n");
    expect(new Set(Object.values(status(checkClaimsFile(await loadBundle(await tree(after(whole))), "work/claims.md", was)!)))).toEqual(new Set(["pass"]));
    // the second row dropped: no number went with it, and the check still names it
    const dropped = checkClaimsFile(await loadBundle(await tree(after(["# Claims", "", ...sec("W1", "We answer within a day"), "[^talks]: Log"].join("\n")))), "work/claims.md", was)!;
    expect(status(dropped)).toMatchObject({ K6: "fail", K7: "fail" });
    expect(dropped.rules.find((x) => x.id === "K6")!.details[0]).toMatch(/^1 numbered claim\(s\) from before have no section whose id keeps the number: 2 /);
    expect(dropped.rules.find((x) => x.id === "K7")!.details).toEqual(['"We never work weekends" was a claim and is no claim heading now']);
    // renumbered: the words are there, the number an output cites is not
    const renumbered = ["# Claims", "", ...sec("W1", "We answer within a day"), ...sec("W7", "We never work weekends"), "[^talks]: Log"].join("\n");
    expect(status(checkClaimsFile(await loadBundle(await tree(after(renumbered))), "work/claims.md", was)!)).toMatchObject({ K6: "fail", K7: "pass" });
  });

  it("K7 is skipped, and the pass line says so, when the old claims were prose the check cannot tell apart", async () => {
    const prose = ["# Claims", "", "We answer within a day.[^talks] We never work weekends.[^talks]", "", "[^talks]: Log"].join("\n");
    const one = ["# Claims", "", "## C1. We answer within a day", "", "- Evidence: the log.[^talks]", "- Argument: the log is ours.", "- Serves: the ask.", "", "[^talks]: Log"].join("\n");
    const r = checkClaimsFile(await loadBundle(await tree(after(one))), "work/claims.md", await loadBundle(await tree(before(prose, "claims"))))!;
    expect(r.rules.find((x) => x.id === "K7")).toMatchObject({ status: "skip" });
    const text = (await import("../src/okf/claims-check.js")).formatClaimsCheck(r, "the copy");
    expect(text).toContain("PASS, with a rule skipped");
    expect(text).toContain("it cannot say none was lost");
  });

  it("a table that is not a claims table is never read as claims, whatever its first column holds", async () => {
    const refs = ["", "| Ref | Document |", "|---|---|", "| W2 | Wage statement |", "| B1 | Bank letter |", ""].join("\n");
    const r = checkClaimsFile(await loadBundle(await tree(after(sectioned() + refs))), "work/claims.md", await loadBundle(await tree(before(table + refs))))!;
    expect(status(r)).toMatchObject({ K1: "pass", K6: "pass", K7: "pass" });
    expect(checkClaimsFile(await loadBundle(await tree(after(sectioned() + refs))), "work/claims.md", null)!.rules[0]!.status).toBe("pass");
  });

  it("what a third review found in the check: nested footnotes, a table's own numbers, the ask as evidence, two lists", async () => {
    // K5: a list claim whose footnotes sit on nested bullets still owns them
    const nested = ["# Claims", "", "1. **We answer within a day.**", "   - the log[^talks]", "2. **The day rate is 1,200.**", "   - the rate[^rate]", "", "[^talks]: Log", "[^rate]: Rate"].join("\n");
    const sec = (id: string, text: string, note: string) => [`## ${id}. ${text}`, "", `- Evidence: the record.[^${note}]`, "- Argument: it is ours.", "- Serves: the ask.", ""];
    const swapped = ["# Claims", "", ...sec("C1", "We answer within a day", "rate"), ...sec("C2", "The day rate is 1,200", "talks"), "[^talks]: Log", "[^rate]: Rate"].join("\n");
    const was = await loadBundle(await tree(before(nested, "claims")));
    expect(checkClaimsFile(await loadBundle(await tree(after(swapped))), "work/claims.md", was)!.rules.find((x) => x.id === "K5")!.details).toEqual([
      "C1 cited [^talks] before and does not now",
      "C2 cited [^rate] before and does not now",
    ]);
    // K8: a table's first column is row numbers only when its header says so
    const people = (n: string) => `\n\n| Count | Who |\n|---|---|\n| ${n} | people |\n`;
    const k8 = checkClaimsFile(await loadBundle(await tree(after(sectioned() + people("45")))), "work/claims.md", await loadBundle(await tree(before(table + people("60")))))!;
    // (60 is also in claim A1, so the count goes from 2 to 1)
    expect(k8.rules.find((x) => x.id === "K8")!.details[0]).toBe("1 value(s) appear less often than before: 60 (2 before, 1 now)");
    // ...and layout numbers are not facts: a list right under a line of text, a numbered heading, a "1." cell
    expect(Object.fromEntries(factTokens("The claims:\n1. **First.** 20 minutes.\n2. **Second.**\n\n## 3. A numbered heading, 60 people\n\n| No | Claim |\n|---|---|\n| 1. | one |\n"))).toEqual({ "20": 1, "60": 1 });
    // K2: evidence that cites only the ask
    const askOnly = ["## C1. We are wanted", "", "- Evidence: Ada asked.[^ask]", "- Argument: she asked.", "- Serves: the ask.", ""].join("\n");
    expect(checkClaimsFile(await loadBundle(await tree(after(askOnly))), "work/claims.md", null)!.rules.find((x) => x.id === "K2")!.details).toEqual([
      'claim C1 ("We are wanted"): its Evidence cites only the ask, and an ask is why a claim is made, never why it is true',
    ]);
    // K7: a numbered list of claims and a bullet list kept beside it are two lists; bold labels and bold ids are not claims
    const two = ["# Claims", "", "1. **We answer within a day.** The log.[^talks]", "", "- **A big client logo.** No source.", "- **Evidence:** not a claim.", "", "[^talks]: Log"].join("\n");
    const done = ["# Claims", "", ...sec("C1", "We answer within a day", "talks"), "## Not claimable yet", "", "- **A big client logo.** No source.", "- **Evidence:** not a claim.", "", "[^talks]: Log"].join("\n");
    const r = checkClaimsFile(await loadBundle(await tree(after(done))), "work/claims.md", await loadBundle(await tree(before(two, "claims"))))!;
    expect(r.rules.find((x) => x.id === "K7")).toMatchObject({ status: "pass", details: [] });
    // K5: two claims that share their words are paired in order, each with its own footnotes
    const same = ["# Claims", "", "1. **Yes.** The log.[^talks]", "2. **Yes.** The rate.[^rate]", "", "[^talks]: Log", "[^rate]: Rate"].join("\n");
    const sameNow = ["# Claims", "", ...sec("C1", "Yes", "talks"), ...sec("C2", "Yes", "rate"), "[^talks]: Log", "[^rate]: Rate"].join("\n");
    expect(checkClaimsFile(await loadBundle(await tree(after(sameNow))), "work/claims.md", await loadBundle(await tree(before(same, "claims"))))!.rules.find((x) => x.id === "K5")!.status).toBe("pass");
    // K7 is skipped whenever no old claim could be recognized, footnotes or none
    const bare = ["# Claims", "", "| Claim | Source |", "|---|---|", "| We answer within a day | the log |", "| We never work weekends | the log |"].join("\n");
    const k7 = checkClaimsFile(await loadBundle(await tree(after(["# Claims", "", ...sec("C1", "We answer within a day", "talks")].join("\n")))), "work/claims.md", await loadBundle(await tree(before(bare, "claims"))))!;
    expect(k7.rules.find((x) => x.id === "K7")!.status).toBe("skip");
  });

  it("K5: a footnote to the ask may move to the Serves line with the claim", async () => {
    const withAsk = table.replace("| [^talks] | yes 2026-08-06 |", "| [^talks] [^ask] | yes 2026-08-06 |");
    const moved = sectioned().replace("- Serves: ROOM, the ask for a room.", "- Serves: ROOM, the ask for a room.[^ask]");
    const r = checkClaimsFile(await loadBundle(await tree(after(moved))), "work/claims.md", await loadBundle(await tree(before(withAsk))))!;
    expect(r.rules.find((x) => x.id === "K5")).toMatchObject({ status: "pass" });
  });


  it("K9: generated may be restamped, and must be when a check that still counts sits over rewritten text", async () => {
    const stamp = (gen: string, verified?: string) => ["type: claims", "date: 2026-08-06", "markings: [finance]", `generated: { by: human:ada, at: "${gen}" }`, ...(verified ? [`verified: ${verified}`] : []), ...SOURCES];
    const ev = '[{ by: human:ada, at: "2026-08-07T10:00:00Z", note: read }]';
    const was = (verified?: string) => loadBundleOf({ ...base(), "work/claims.md": fm(["type: fact", ...stamp("2026-08-06T10:00:00Z", verified).slice(1)], table) });
    const now = (gen: string, verified?: string) => loadBundleOf({ ...base(), "work/claims.md": fm(stamp(gen, verified), sectioned()) });
    const k9 = async (a: ReturnType<typeof now>, b: ReturnType<typeof was>) => checkClaimsFile(await a, "work/claims.md", await b)!.rules.find((x) => x.id === "K9")!;
    // no check on the file: keeping generated or restamping it both pass
    expect((await k9(now("2026-08-06T10:00:00Z"), was())).status).toBe("pass");
    expect((await k9(now("2026-12-13T10:00:00Z"), was())).status).toBe("pass");
    // a human check from before would still read "human-reviewed" over the new arguments
    const carried = await k9(now("2026-08-06T10:00:00Z", ev), was(ev));
    expect(carried.details).toEqual(["1 `verified` event(s) from before count toward trust, and the text under them was rewritten: set `generated` to you and now (the events stay as history)"]);
    // restamped: the event stays as history and no longer counts
    expect((await k9(now("2026-12-13T10:00:00Z", ev), was(ev))).status).toBe("pass");
    // removing the event to get there is not the way
    expect((await k9(now("2026-12-13T10:00:00Z"), was(ev))).details).toEqual(["1 `verified` event(s) from before were removed or changed: they stay in the file as history"]);
    // An old check that no longer counted (it predates the last rewrite) must not be brought back to life
    // by dating the file backward, or by dropping `generated` altogether.
    const stale = '[{ by: human:ada, at: "2026-08-01T10:00:00Z", note: read }]';
    expect((await k9(now("2026-08-06T10:00:00Z", stale), was(stale))).status).toBe("pass");
    expect((await k9(now("2026-07-01T10:00:00Z", stale), was(stale))).details).toEqual([
      "`generated.at` moved backward or can no longer be read: it only ever moves forward",
      "1 `verified` event(s) from before count toward trust, and the text under them was rewritten: set `generated` to you and now (the events stay as history)",
    ]);
    const noGen = loadBundleOf({ ...base(), "work/claims.md": fm(stamp("x", stale).filter((l) => !l.startsWith("generated:")), sectioned()) });
    expect((await k9(noGen, was(stale))).details.slice(0, 2)).toEqual(["`generated` was removed: a file keeps saying who wrote it and when", "`generated.at` moved backward or can no longer be read: it only ever moves forward"]);
  });

  it("the default version before is HEAD only when HEAD holds this bundle", async () => {
    if (spawnSync("git", ["--version"]).status !== 0) return;
    const repo = await tree({ ...before(), "elsewhere/readme.md": "# other\n" });
    const git = (...a: string[]) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { stdio: "pipe" });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-q", "-m", "before");
    await writeFile(path.join(repo, "work/claims.md"), fm(["type: claims", "date: 2026-08-06", "markings: [finance]", ...SOURCES], sectioned({ dropConfirm: true })));
    const tracked = await cli("okf", "claims", "check", "work/claims.md", "--instance", repo);
    expect(tracked.code, tracked.out).toBe(1);
    expect(tracked.out).toMatch(/against HEAD \([0-9a-f]{12}\): 2 claim section\(s\)/);
    expect(tracked.out).toContain("FAIL K8 ");
    // a bundle that sits untracked inside that repository has no version before: the shape alone, never an error
    const inner = path.join(repo, "untracked-brain");
    await mkdir(path.join(inner, "work"), { recursive: true });
    for (const [rel, text] of Object.entries(after(sectioned()))) {
      await mkdir(path.dirname(path.join(inner, rel)), { recursive: true });
      await writeFile(path.join(inner, rel), text);
    }
    const untracked = await cli("okf", "claims", "check", "work/claims.md", "--instance", inner);
    expect(untracked.code, untracked.out).toBe(0);
    expect(untracked.out).toContain("Nothing was compared with a version before.");
  });

  it("factTokens: dates, numbers and codes, counted; footnote markers, list ordinals and code left out", () => {
    const t = factTokens("1. On 2026-08-04, 60 people.[^p-10yr]\n2. FY26 total: 1,400.\n```\n999\n```\n[^p-10yr]: Ten years, 2025-10-14.\n| A12 | x |");
    expect(Object.fromEntries(t)).toEqual({ "2026-08-04": 1, "60": 1, FY26: 1, "1,400": 1, "2025-10-14": 1, A12: 1 });
  });
});
