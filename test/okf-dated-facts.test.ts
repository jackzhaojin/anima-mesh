import { describe, it, expect, afterEach } from "vitest";
import { loadBundle } from "../src/okf/bundle.js";
import { getConcept } from "../src/okf/bundle-core.js";
import {
  asOfDate,
  checkHistory,
  datePart,
  edgeAsOf,
  evidenceTargets,
  historyEntries,
  isAbsorbed,
  isDated,
  isExternalResource,
  isFrozen,
  isLayered,
  isMarked32,
  okfProfile,
  sourcesOfTruth,
  successorRefs,
  successors,
  valueAsOf,
  MAX_SUCCESSOR_HOPS,
  V32_RULES,
} from "../src/okf/facts.js";
import { checkConformance } from "../src/okf/conformance.js";
import { makeTree, cleanup, minimalAnimaMeshFiles, minimalOkfFiles } from "./helpers.js";

const roots: string[] = [];
async function bundleOf(files: Record<string, string>) {
  const root = await makeTree(files);
  roots.push(root);
  return loadBundle(root);
}
afterEach(async () => {
  while (roots.length) await cleanup(roots.pop()!);
});

const fm = (lines: string[], body = "Body.") => `---\n${lines.join("\n")}\n---\n\n${body}\n`;

describe("dates (v3.2: the as-of)", () => {
  it("counts a real date or an RFC 3339 date-time with an offset as dated, nothing else", () => {
    expect(isDated("2026-12-01")).toBe(true);
    expect(isDated("2026-12-01T09:00:00-05:00")).toBe(true);
    expect(isDated("2026-12-01T09:00:00Z")).toBe(true);
    expect(isDated("2026-12")).toBe(false); // a month alone
    expect(isDated("2026-02-30")).toBe(false);
    expect(isDated("2026-12-01T09:00:00")).toBe(false); // no offset
    expect(isDated(undefined)).toBe(false);
    expect(isDated(new Date("2026-12-01T00:00:00Z"))).toBe(true);
  });

  it("reads the date part as written, with no time-zone math", () => {
    expect(datePart("2026-12-01T23:30:00-05:00")).toBe("2026-12-01");
    expect(datePart("2026-12")).toBeNull();
    expect(asOfDate({ date: "2026-10-05" })).toBe("2026-10-05");
    expect(edgeAsOf({ resource: "a.md", "x-animamesh-as-of": "2026-10-05" })).toBe("2026-10-05");
    expect(edgeAsOf({ resource: "a.md", "x-animamesh-as-of": "2026-10" })).toBeNull();
  });

  it("tells external resources from bundle paths", () => {
    expect(isExternalResource("https://example.org/a.md")).toBe(true);
    expect(isExternalResource("docstore:Pricing/rate-card.pdf")).toBe(true);
    expect(isExternalResource("call with the client, 2026-06-28")).toBe(true);
    expect(isExternalResource("Legal/letter.pdf")).toBe(true);
    expect(isExternalResource("/facts/rate.md")).toBe(false);
    expect(isExternalResource("rate.md#section")).toBe(false);
  });
});

describe("the 3.2 marker", () => {
  it("reads the string, the unquoted number, and nothing else", async () => {
    const quoted = await bundleOf({ "index.md": '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.2"\n---\n\n# I\n', "log.md": "# Log\n" });
    expect(okfProfile(quoted)).toBe("3.2");
    expect(isMarked32(quoted)).toBe(true);
    const number = await bundleOf({ "index.md": '---\nokf_version: "0.3"\nx-animamesh-okf-profile: 3.2\n---\n\n# I\n', "log.md": "# Log\n" });
    expect(isMarked32(number)).toBe(true);
    const later = await bundleOf({ "index.md": '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.10"\n---\n\n# I\n', "log.md": "# Log\n" });
    expect(isMarked32(later)).toBe(true);
    const unmarked = await bundleOf(minimalOkfFiles());
    expect(okfProfile(unmarked)).toBeNull();
    expect(isMarked32(unmarked)).toBe(false);
    const older = await bundleOf({ "index.md": '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.1"\n---\n\n# I\n', "log.md": "# Log\n" });
    expect(isMarked32(older)).toBe(false);
  });
});

describe("sources of truth (02, R1)", () => {
  const files = {
    ...minimalOkfFiles(),
    "facts/rate.md": fm(["type: fact", "date: 2026-12-01"]),
    "facts/old-ref.md": fm(["type: reference"]),
    "notes/working.md": fm(["type: reference", "memory-layer: working"]),
    "notes/cited.md": fm(["type: reference", "memory-layer: working"]),
    "notes/semantic.md": fm(["type: reference", "memory-layer: semantic"]),
    "work/claims.md": fm([
      "type: claims",
      "sources:",
      "  - { id: n, resource: ../notes/cited.md, x-animamesh-role: evidence }",
      "  - { id: g, resource: ../notes/working.md, x-animamesh-role: guidance }",
      "  - { id: x, resource: https://example.org/report, x-animamesh-role: evidence }",
      "  - { id: u, resource: ../facts/old-ref.md }",
    ]),
    "work/proposal.md": fm(["type: proposal"]),
  };

  it("never makes a layered note a source of truth by its type; evidence makes anything one", async () => {
    const b = await bundleOf(files);
    expect([...evidenceTargets(b)]).toEqual(["notes/cited.md"]);
    expect([...sourcesOfTruth(b)].sort()).toEqual(["facts/old-ref.md", "facts/rate.md", "notes/cited.md"]);
    expect(isLayered(getConcept(b, "notes/semantic.md")!.frontmatter)).toBe(true);
  });

  it("lets the brain replace the type list", async () => {
    const b = await bundleOf(files);
    expect([...sourcesOfTruth(b, ["proposal"])].sort()).toEqual(["notes/cited.md", "work/proposal.md"]);
  });

  it("knows what is frozen (immutable, constitution, inherited, mirrored)", () => {
    expect(isFrozen({ type: "fact", immutable: true })).toBe(true);
    expect(isFrozen({ type: "constitution" })).toBe(true);
    expect(isFrozen({ type: "inherited-constitution" })).toBe(true);
    expect(isFrozen({ type: "fact", "mirror-of": "brain://co/facts/a.md" })).toBe(true);
    expect(isFrozen({ type: "fact", status: "deprecated" })).toBe(false);
  });
});

describe("x-animamesh-history (02, R21)", () => {
  const good = fm([
    "type: fact",
    "date: 2026-12-01",
    "x-animamesh-history:",
    "  - { as_of: 2026-08-01, was: Rate 120 per hour }",
    '  - { as_of: 2026-10-01, was: "Rate 140 per hour", sources: [card-2026], recorded: "2026-10-02T09:00:00-04:00" }',
    "sources:",
    "  - { id: card-2027, resource: card-2027.md, x-animamesh-role: evidence }",
    "  - { id: card-2026, resource: card-2026.md, x-animamesh-role: prior }",
  ]);

  it("accepts the documented shape and finds the value an edge relied on", async () => {
    const b = await bundleOf({ ...minimalOkfFiles(), "facts/rate.md": good });
    const c = getConcept(b, "facts/rate.md")!;
    expect(checkHistory(c)).toEqual([]);
    expect(historyEntries(c.frontmatter).map((h) => h.as_of)).toEqual(["2026-08-01", "2026-10-01"]);
    expect(valueAsOf(c.frontmatter, "2026-10-15")?.was).toBe("Rate 140 per hour");
    expect(valueAsOf(c.frontmatter, "2026-09-01")?.was).toBe("Rate 120 per hour");
    expect(valueAsOf(c.frontmatter, "2026-07-01")).toBeNull(); // predates the recorded history
  });

  it("names each shape problem", async () => {
    const b = await bundleOf({
      ...minimalOkfFiles(),
      "facts/bad.md": fm([
        "type: fact",
        "date: 2026-12-01",
        "x-animamesh-history:",
        "  - { as_of: 2026-10, was: x }",
        "  - { as_of: 2026-11-01 }",
        "  - { as_of: 2026-10-01, was: y, sources: [nope], recorded: 2026-10-02 }",
        "  - { as_of: 2026-12-05, was: z }",
        "  - just text",
      ]),
      "facts/undated.md": fm(["type: fact", "x-animamesh-history: [{ as_of: 2026-01-01, was: a }]"]),
    });
    const msgs = checkHistory(getConcept(b, "facts/bad.md")!).join("\n");
    expect(msgs).toMatch(/\[0\]\.as_of` must be a YYYY-MM-DD date/);
    expect(msgs).toMatch(/\[1\]\.was` must name the old value/);
    expect(msgs).toMatch(/\[2\]\.sources` names "nope"/);
    expect(msgs).toMatch(/\[2\]\.recorded` must be an RFC 3339 date-time/);
    expect(msgs).toMatch(/\[2\]\.as_of` 2026-10-01 is before the entry before it/);
    expect(msgs).toMatch(/\[3\]\.as_of` 2026-12-05 is not before the concept's `date`/);
    expect(msgs).toMatch(/\[4\]` must be a/);
    expect(checkHistory(getConcept(b, "facts/undated.md")!).join()).toMatch(/needs the concept's current `date`/);
  });

  it("a bare number is a value: `was: 140` is kept and named", async () => {
    const b = await bundleOf({ ...minimalOkfFiles(), "facts/rate.md": fm(["type: fact", "date: 2026-12-01", "x-animamesh-history: [{ as_of: 2026-10-01, was: 140 }]"]) });
    const c = getConcept(b, "facts/rate.md")!;
    expect(checkHistory(c)).toEqual([]);
    expect(valueAsOf(c.frontmatter, "2026-11-01")?.was).toBe("140");
  });

  it("two entries may share an as_of: a dream keeps both notes' values for one date", async () => {
    const b = await bundleOf({
      ...minimalOkfFiles(),
      "topics/page.md": fm(["type: reference", "memory-layer: semantic", "date: 2026-12-01", "x-animamesh-history:", "  - { as_of: 2026-10-01, was: from note A }", "  - { as_of: 2026-10-01, was: from note B }"]),
    });
    expect(checkHistory(getConcept(b, "topics/page.md")!)).toEqual([]);
  });
});

describe("successors (02, R5)", () => {
  const dep = (to: string[], extra: string[] = []) => fm(["type: reference", "status: deprecated", ...to, ...extra]);

  it("follows superseded_by, the list form, chains, and stops at cycles and the hop cap", async () => {
    const chain: Record<string, string> = {};
    for (let i = 0; i < MAX_SUCCESSOR_HOPS + 1; i++) chain[`long/n${i}.md`] = dep([`superseded_by: n${i + 1}.md`]);
    chain[`long/n${MAX_SUCCESSOR_HOPS + 1}.md`] = fm(["type: reference"]);
    const b = await bundleOf({
      ...minimalOkfFiles(),
      "notes/a.md": dep(["superseded_by: ../topics/page.md"]),
      "notes/split.md": dep(["x-animamesh-superseded-by: [../topics/page.md, ../topics/other.md]"]),
      "notes/old.md": dep(["superseded_by: mid.md"]),
      "notes/mid.md": dep(["superseded_by: ../topics/page.md"]),
      "notes/loop-a.md": dep(["superseded_by: loop-b.md"]),
      "notes/loop-b.md": dep(["superseded_by: loop-a.md"]),
      "notes/gone.md": dep(["superseded_by: nowhere.md"]),
      "notes/pruned.md": dep([], ["x-animamesh-retired-reason: duplicate of a later note"]),
      "topics/page.md": fm(["type: reference", "memory-layer: semantic"]),
      "topics/other.md": fm(["type: reference", "memory-layer: semantic"]),
      ...chain,
    });
    expect(successors(b, "topics/page.md")).toBeNull(); // live
    expect(successors(b, "notes/a.md")!.live).toEqual(["topics/page.md"]);
    expect(successors(b, "notes/split.md")!.live).toEqual(["topics/page.md", "topics/other.md"]);
    expect(successors(b, "notes/old.md")!.live).toEqual(["topics/page.md"]);
    const loop = successors(b, "notes/loop-a.md")!;
    expect(loop.live).toEqual([]);
    expect(loop.cycle).toBe(true);
    expect(successors(b, "notes/gone.md")).toMatchObject({ live: [], unresolved: ["nowhere.md"] });
    expect(isAbsorbed(b, "notes/pruned.md")).toBe(false);
    expect(isAbsorbed(b, "notes/a.md")).toBe(true);
    // n0 -> n1 ... -> n8 (deprecated) -> n9 (live): nine hops, past the cap.
    expect(successors(b, "long/n0.md")).toMatchObject({ live: [], capped: true });
    expect(successors(b, "long/n1.md")!.live).toEqual([`long/n${MAX_SUCCESSOR_HOPS + 1}.md`]);
    expect(successorRefs({ superseded_by: "a.md", "x-animamesh-superseded-by": ["a.md", "b.md"] })).toEqual(["a.md", "b.md"]);
  });
});

describe("V32_RULES", () => {
  it("names only animamesh/ rules", () => {
    for (const r of V32_RULES) expect(r).toMatch(/^animamesh\//);
  });
});

describe("conformance: dated sources of truth (02, R1, R7, R19, R21)", () => {
  const MARKED_INDEX = '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.2"\n---\n\n# I\n';
  const base = {
    ...minimalAnimaMeshFiles(),
    "facts/undated.md": fm(["type: fact"]),
    "facts/month.md": fm(["type: fact", "date: 2026-12"]),
    "facts/dated.md": fm(["type: fact", "date: 2026-12-01"]),
    "facts/frozen.md": fm(["type: fact", "immutable: true"]),
    "notes/working.md": fm(["type: reference", "memory-layer: working"]),
    "notes/cited.md": fm(["type: reference", "memory-layer: working"]),
    "decisions/2026/d.md": fm(["type: decision", "date: 2026-12-01", "status: accepted"]),
    "work/claims.md": fm([
      "type: claims",
      "sources:",
      "  - { id: c, resource: ../notes/cited.md, x-animamesh-role: evidence }",
      "  - { id: d, resource: ../facts/dated.md, x-animamesh-role: evidence }",
      "  - { id: p, resource: ../facts/dated.md, x-animamesh-role: prior }",
    ]),
  };
  const rules = (issues: { rule: string; level: string; path?: string }[], rule: string) =>
    issues.filter((i) => i.rule === rule).map((i) => `${i.level} ${i.path}`).sort();

  it("warns on every undated source of truth in an unmarked brain, never in the plain okf profile", async () => {
    const b = await bundleOf(base);
    const r = checkConformance(b, "animamesh");
    expect(r.ok).toBe(true);
    expect(rules(r.issues, "animamesh/undated-truth")).toEqual([
      "warning facts/frozen.md",
      "warning facts/month.md",
      "warning facts/undated.md",
      "warning notes/cited.md",
    ]);
    expect(r.issues.find((i) => i.path === "notes/cited.md")!.message).toMatch(/cites it as evidence/);
    expect(rules(r.issues, "animamesh/edge-as-of")).toEqual([]); // only after the marker
    expect(rules(checkConformance(b, "okf").issues, "animamesh/undated-truth")).toEqual([]);
  });

  it("errors once the brain carries the marker, except on a frozen record; edge-as-of warns", async () => {
    const b = await bundleOf({ ...base, "index.md": MARKED_INDEX });
    const r = checkConformance(b, "animamesh");
    expect(r.ok).toBe(false);
    expect(rules(r.issues, "animamesh/undated-truth")).toEqual([
      "error facts/month.md",
      "error facts/undated.md",
      "error notes/cited.md",
      "warning facts/frozen.md",
    ]);
    // the evidence edge to the dated fact has no as-of; the prior edge never needs one
    expect(rules(r.issues, "animamesh/edge-as-of")).toEqual(["warning work/claims.md"]);
  });

  it("uses the brain's own type list", async () => {
    const b = await bundleOf({ ...base, "notes/cited.md": fm(["type: reference", "memory-layer: working", "date: 2026-11-01"]) });
    const r = checkConformance(b, "animamesh", { sourceOfTruthTypes: ["claims"] });
    expect(rules(r.issues, "animamesh/undated-truth")).toEqual(["warning work/claims.md"]);
  });

  it("checks the shape of the history and of edge dates, as warnings in both profiles", async () => {
    const b = await bundleOf({
      ...minimalOkfFiles(),
      "facts/h.md": fm(["type: fact", "date: 2026-12-01", "x-animamesh-history: [{ as_of: 2026-12-02, was: x }]"]),
      "work/e.md": fm([
        "type: claims",
        "sources:",
        "  - { id: a, resource: ../facts/h.md, x-animamesh-as-of: 2026-12 }",
        "  - { id: b, resource: https://example.org, x-animamesh-read-at: yesterday }",
        '  - { id: c, resource: https://example.org/c, x-animamesh-read-at: "2026-12-01T09:00:00-05:00" }',
      ]),
    });
    for (const profile of ["okf", "animamesh"] as const) {
      const r = checkConformance(b, profile);
      expect(rules(r.issues, "animamesh/history")).toEqual(["warning facts/h.md"]);
      expect(rules(r.issues, "animamesh/edge-date")).toEqual(["warning work/e.md", "warning work/e.md"]);
    }
  });
});
