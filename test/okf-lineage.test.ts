import { describe, it, expect, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { loadBundle } from "../src/okf/bundle.js";
import { checkConformance } from "../src/okf/conformance.js";
import { upstream, downstream, flaggedReport, formatFlagged, formatLineage, resolvePathField } from "../src/okf/lineage.js";
import { main } from "../src/cli.js";
import { migrateBundle, migrateFile } from "../src/okf/migrate.js";
import { getConcept } from "../src/okf/bundle-core.js";
import { OKF_VERSION } from "../src/okf/trust.js";
import { diskLinkChecker } from "../src/okf/conformance-fs.js";
import { makeTree, cleanup, concept, minimalOkfFiles, minimalAnimaMeshFiles } from "./helpers.js";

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

describe("medium lineage (x-animamesh-role)", () => {
  const files = {
    ...minimalOkfFiles(),
    "work/brief.md": fm(["type: fact", "title: Brief", 'generated: { by: human:ada, at: "2026-07-01T09:00:00Z" }']),
    "work/facts.md": fm(["type: fact", "title: Facts", 'generated: { by: a/b, at: "2026-07-20T09:00:00Z" }']),
    "work/draft.md": fm([
      "type: proposal",
      "status: deprecated",
      "superseded_by: final.md",
      'generated: { by: a/b, at: "2026-07-02T09:00:00Z" }',
      "sources:",
      "  - { id: brief, resource: brief.md, x-animamesh-role: intent }",
    ]),
    "work/final.md": fm([
      "type: proposal",
      'generated: { by: human:ada, at: "2026-07-03T09:00:00Z" }',
      "sources:",
      "  - { id: brief, resource: brief.md, x-animamesh-role: intent }",
      '  - { id: facts, resource: /work/facts.md, x-animamesh-role: evidence, last_modified: "2026-07-01T00:00:00Z" }',
      "  - { id: prior, resource: draft.md, x-animamesh-role: prior }",
      '  - { id: call, resource: "call with the client, 2026-06-28", author: human:ada, x-animamesh-role: evidence }',
    ]),
  };

  it("types the backward edges and computes downstream; never stores it", async () => {
    const bundle = await loadBundle(await tree(files));
    const edges = upstream(bundle, getConcept(bundle, "work/final.md")!);
    expect(edges.map((e) => [e.role, e.target])).toEqual([
      ["intent", "work/brief.md"],
      ["evidence", "work/facts.md"],
      ["prior", "work/draft.md"],
      ["evidence", null],
    ]);
    expect(downstream(bundle, "work/brief.md").map((d) => d.relPath).sort()).toEqual(["work/draft.md", "work/final.md"]);
    expect(checkConformance(bundle, "okf").issues).toEqual([]);
  });

  it("flags upstream changes against the per-edge snapshot, and stays quiet for prior versions", async () => {
    const bundle = await loadBundle(await tree(files));
    const edges = upstream(bundle, getConcept(bundle, "work/final.md")!);
    // facts.md was rewritten (07-20) after the snapshot the edge recorded (07-01).
    expect(edges.find((e) => e.id === "facts")!.upstreamChanged).toBe(true);
    // brief.md has no snapshot: compared with final's own generated.at (07-03 > 07-01).
    expect(edges.find((e) => e.id === "brief")!.upstreamChanged).toBe(false);
    // The deprecated draft never flags its replacement.
    expect(edges.find((e) => e.id === "prior")!.upstreamChanged).toBe(false);
    const text = formatLineage(bundle, "work/final.md");
    expect(text).toMatch(/<- evidence: work\/facts.md {2}\[upstream changed since\]/);
    expect(text).toMatch(/<- prior: work\/draft.md/);
    expect(text).toMatch(/<- evidence: call with the client, 2026-06-28 {2}\[described, not a path\]/);
  });

  it("is cycle-safe (draft -> final via superseded_by, final -> draft via sources)", async () => {
    const bundle = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "a.md": fm(["type: fact", "sources: [{ resource: b.md }]"]),
        "b.md": fm(["type: fact", "sources: [{ resource: a.md }]"]),
      }),
    );
    expect(formatLineage(bundle, "a.md", 10)).toMatch(/cycle/);
  });

  it("resolves path fields by v0.3 rules, with the §12.1 root fallback only for v0.2 bundles", async () => {
    const layout = { "x/a.md": concept("fact", {}, "A"), "a.md": concept("fact", {}, "Root A"), "x/b.md": concept("fact", {}, "B"), "y/c.md": concept("fact", {}, "C") };
    const v3 = await loadBundle(await tree({ ...minimalOkfFiles(), ...layout }));
    expect(resolvePathField(v3, "x/b.md", "a.md")).toBe("x/a.md");
    expect(resolvePathField(v3, "x/b.md", "/a.md")).toBe("a.md");
    expect(resolvePathField(v3, "x/b.md", "y/c.md")).toBeNull();
    expect(resolvePathField(v3, "x/b.md", "https://x/y.md")).toBeNull();
    const v2 = await loadBundle(await tree({ ...minimalOkfFiles(), "index.md": '---\nokf_version: "0.2"\n---\n\n# I\n', ...layout }));
    expect(resolvePathField(v2, "x/b.md", "y/c.md")).toBe("y/c.md");
  });
});

describe("okf migrate v0.2 -> v0.3", () => {
  const v2Index = '---\nokf_version: "0.2"\ntitle: Acme brain\nx-acme-owner: ops\n---\n\n# Acme\n';

  it("keeps root bundle metadata, prefixes root-only bare paths, and reports trust instead of repairing it", () => {
    const files = new Map(
      Object.entries({
        "index.md": v2Index,
        "facts/a.md": fm(["type: fact", "sources:", "  - { id: s, resource: facts/b.md, title: B }"]),
        "facts/b.md": fm([
          "type: fact",
          'generated: { by: a/b, at: "2026-07-02T00:00:00Z" }',
          'verified: { by: human:ada, at: "2026-07-01T00:00:00Z" }',
        ]),
      }),
    );
    const r = migrateBundle(files);
    expect(r.files.get("index.md")).toBe(`---\nokf_version: "${OKF_VERSION}"\ntitle: Acme brain\nx-acme-owner: ops\n---\n\n# Acme\n`);
    expect(r.files.get("facts/a.md")).toContain("resource: /facts/b.md, title: B");
    expect(r.files.has("facts/b.md")).toBe(false); // trust is never edited
    expect(r.leftovers.map((l) => l.rule)).toEqual(["verified-before-change"]);
  });

  it("holds the version at 0.2 while a bare path is still ambiguous, so the §12.1 fallback keeps working", () => {
    const files = new Map(
      Object.entries({
        "index.md": v2Index,
        "x/a.md": fm(["type: fact", "sources: [{ id: s, resource: b.md }]"]),
        "x/b.md": fm(["type: fact"]),
        "b.md": fm(["type: fact"]),
      }),
    );
    const r = migrateBundle(files);
    expect(r.leftovers.map((l) => l.rule)).toContain("path-ambiguous");
    expect(r.files.has("index.md")).toBe(false);
    expect(r.leftovers.map((l) => l.rule)).toContain("version-held");
  });

  it("never edits immutable, constitution, or mirrored files - it reports them", () => {
    const files = new Map(
      Object.entries({
        "index.md": v2Index,
        "gov/constitution.md": fm(["type: constitution", "immutable: true", "sources: [{ id: s, resource: facts/b.md }]"]),
        "facts/m.md": fm(["type: fact", "mirror-of: brain://co/facts/m.md", "sources: [{ id: s, resource: facts/b.md }]"]),
        "facts/b.md": fm(["type: fact"]),
      }),
    );
    const r = migrateBundle(files);
    expect(r.files.has("gov/constitution.md")).toBe(false);
    expect(r.files.has("facts/m.md")).toBe(false);
    expect(r.leftovers.filter((l) => l.rule === "path-root").map((l) => l.path).sort()).toEqual(["facts/m.md", "gov/constitution.md"]);
  });

  it("never forges or edits: frozen files untouched, prose untouched, unsafe rewrites reported", () => {
    const files = new Map(
      Object.entries({
        "index.md": v2Index,
        "facts/a.md": fm(["type: fact"]),
        "gov/law.md": fm(["type: constitution", "immutable: true", "status: active"]),
        "crm/prose.md": fm(["type: fact", "description: |", "  resource: facts/a.md is where it lives", "sources:", "  - { id: s, resource: facts/a.md }"]),
        "crm/trap.md": fm(["type: fact", "description: |", "  resource: facts/a.md", "sources:", "  - { id: s, resource: facts/a.md }"]),
        "crm/folded.md": fm(["type: fact", "sources:", "  - id: s", "    resource: >-", "      facts/a.md"]),
        "crm/dot.md": fm(["type: fact", "sources: [{ id: s, resource: ./facts/a.md }]"]),
      }),
    );
    const r = migrateBundle(files);
    expect(r.files.has("gov/law.md")).toBe(false);
    expect(r.leftovers.some((l) => l.path === "gov/law.md" && l.rule === "frozen")).toBe(true);
    // Prose that mentions a path key is left alone; the real value is rewritten.
    expect(r.files.get("crm/prose.md")).toContain("  resource: facts/a.md is where it lives\n");
    expect(r.files.get("crm/prose.md")).toContain("{ id: s, resource: /facts/a.md }");
    // A prose line that looks exactly like a key: the post-condition sees the
    // description would change and refuses the whole rewrite.
    expect(r.files.has("crm/trap.md")).toBe(false);
    expect(r.leftovers.some((l) => l.path === "crm/trap.md" && l.rule === "path-root")).toBe(true);
    // A value on the next line cannot be rewritten in place: reported, and the version holds.
    expect(r.files.has("crm/folded.md")).toBe(false);
    expect(r.leftovers.some((l) => l.path === "crm/folded.md" && l.rule === "path-root")).toBe(true);
    expect(r.files.has("index.md")).toBe(false);
    // ./ is normalized: the rewrite is /facts/a.md, which resolves.
    const dot = migrateBundle(new Map([["index.md", v2Index], ["facts/a.md", fm(["type: fact"])], ["crm/dot.md", fm(["type: fact", "sources: [{ id: s, resource: crm/../facts/a.md }]"])]]));
    expect(dot.files.get("crm/dot.md")).toContain("resource: /facts/a.md }");
  });

  it("rewrites a path in a file an earlier step already changed", () => {
    const r = migrateBundle(
      new Map([
        ["index.md", v2Index],
        ["facts/a.md", fm(["type: fact"])],
        ["ops/cal.md", fm(["type: calendar", "status: active", "sources: [{ id: s, resource: facts/a.md }]"])],
      ]),
    );
    expect(r.files.get("ops/cal.md")).not.toContain("status:");
    expect(r.files.get("ops/cal.md")).toContain("resource: /facts/a.md }");
    expect(r.files.has("index.md")).toBe(true);
  });

  it("names paths that point outside the bundle, and leaves assets alone", () => {
    const files = new Map(
      Object.entries({
        "index.md": v2Index,
        "facts/a.md": fm(["type: fact"]),
        "area/deep/x.md": fm([
          "type: fact",
          "sources:",
          "  - { id: r, resource: ../other-repo/notes/list.md }",
          "  - { id: b, resource: bundle/facts/a.md }",
          "  - { id: c, resource: assets/chart.png }",
        ]),
      }),
    );
    const r = migrateBundle(files, ["area/deep/assets/chart.png"]);
    const outside = r.leftovers.filter((l) => l.rule === "path-outside").map((l) => l.detail);
    expect(outside).toHaveLength(2);
    expect(outside.join()).toMatch(/inside the bundle that is \/facts\/a\.md/);
    expect(r.leftovers.some((l) => l.rule === "store-path")).toBe(false);
  });

  it("keeps a byte-order mark and CRLF on concepts and reserved files", () => {
    const bomFile = "\uFEFF" + fm(["type: agent", "sources: [onedrive]", "level: L1"]);
    expect(migrateFile("agents/b.md", bomFile).text.startsWith("\uFEFF---\ntype: agent\ncontext-sources: [onedrive]")).toBe(true);
    const crlfIndex = '---\r\nokf_version: "0.2"\r\ntitle: T\r\n---\r\n\r\n# T\r\n';
    const out = migrateFile("index.md", crlfIndex).text;
    expect(out).toBe(`---\r\nokf_version: "${OKF_VERSION}"\r\ntitle: T\r\n---\r\n\r\n# T\r\n`);
  });

  it("reports document-store paths and keeps CRLF files CRLF", () => {
    const crlf = "---\r\ntype: agent\r\nsources: [onedrive]\r\nlevel: L1\r\n---\r\n\r\nJob.\r\n";
    expect(migrateFile("agents/a.md", crlf).text).toContain("context-sources: [onedrive]\r\n");
    const store = migrateFile("facts/x.md", fm(["type: fact", "sources: [{ id: l, resource: Legal/letter.pdf }]"]));
    expect(store.leftovers.map((l) => l.rule)).toEqual(["store-path"]);
  });

  it("a brain gets an error for untyped files and a warning for store paths", async () => {
    const bundle = await loadBundle(
      await tree({ ...minimalAnimaMeshFiles(), "facts/x.md": concept("fact", { date: "2026-07-01", sources: [{ id: "l", resource: "Legal/letter.pdf" }] }, "X") }),
    );
    const rules = checkConformance(bundle, "animamesh", { linkExists: diskLinkChecker }).issues.map((i) => i.rule);
    expect(rules).toEqual(["animamesh/store-path"]);
    // Without a disk-backed check an asset cannot be told from a store path: no warning.
    expect(checkConformance(bundle, "animamesh").issues).toEqual([]);
    expect(checkConformance(bundle, "okf").issues).toEqual([]);
  });
});

describe("v3.2: dated facts and dream-safe lineage", () => {
  // A fictional workspace after a dream: two notes of different dates were
  // absorbed into one page; the page cites the original fact as evidence.
  const original = (lines: string[] = []) =>
    fm([
      "type: fact",
      "title: Rate card",
      "date: 2026-09-01",
      'generated: { by: human:ada, at: "2026-09-01T10:00:00Z" }',
      ...lines,
    ]);
  const dreamed = (extra: Record<string, string> = {}) => ({
    ...minimalOkfFiles(),
    "facts/rate.md": original(),
    "notes/old.md": fm([
      "type: reference",
      "memory-layer: working",
      "date: 2026-09-01",
      "status: deprecated",
      "superseded_by: ../topics/pricing.md",
    ]),
    "notes/new.md": fm([
      "type: reference",
      "memory-layer: working",
      "date: 2026-11-15",
      "status: deprecated",
      "superseded_by: ../topics/pricing.md",
    ]),
    "topics/pricing.md": fm([
      "type: reference",
      "memory-layer: semantic",
      "date: 2026-11-15",
      'generated: { by: claude-code/test, at: "2026-12-02T10:00:00Z" }',
      "sources:",
      "  - { id: old, resource: ../notes/old.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-09-01 }",
      "  - { id: new, resource: ../notes/new.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-15 }",
      '  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01, last_modified: "2026-09-01T10:00:00Z" }',
    ]),
    "work/quote.md": fm([
      "type: proposal",
      'generated: { by: human:ada, at: "2026-10-01T10:00:00Z" }',
      "sources:",
      "  - { id: old, resource: ../notes/old.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }",
      "  - { id: g, resource: ../notes/new.md, x-animamesh-role: guidance }",
      "  - { id: u, resource: ../notes/new.md }",
    ]),
    "work/letter.md": fm([
      "type: proposal",
      'generated: { by: human:ada, at: "2026-10-02T10:00:00Z" }',
      "sources:",
      "  - { id: q, resource: quote.md, x-animamesh-role: evidence }",
    ]),
    ...extra,
  });

  it("labels edges into absorbed notes, and never flags them for the dream page's newer date (the named false-flag test)", async () => {
    const bundle = await loadBundle(await tree(dreamed()));
    const edges = upstream(bundle, getConcept(bundle, "work/quote.md")!);
    for (const e of edges) {
      expect(e.absorbedInto).toEqual(["topics/pricing.md"]);
      expect(e.via).toBeNull();
      expect(e.upstreamChanged).toBe(false);
      expect(e.factChanged).toBeNull();
    }
    expect(formatLineage(bundle, "work/quote.md")).toMatch(/<- evidence: notes\/old.md {2}\[absorbed into topics\/pricing.md\]/);
    const report = flaggedReport(bundle);
    expect(report.counts.flaggedEdges).toBe(0);
    expect(report.counts.absorbedEdges).toBe(3);
  });

  it("keeps a flag a dependent's edge had into a note before the dream absorbed it (a dream never clears a flag)", async () => {
    const note = fm([
      "type: reference",
      "memory-layer: working",
      "date: 2026-11-15",
      'generated: { by: human:ada, at: "2026-11-20T10:00:00Z" }',
      "status: deprecated",
      "superseded_by: ../topics/pricing.md",
    ]);
    const bundle = await loadBundle(
      await tree(
        dreamed({
          "notes/new.md": note,
          // read the note before its last rewrite: "upstream changed" before the dream, and after it
          "work/late.md": fm(["type: proposal", 'generated: { by: human:ada, at: "2026-11-25T10:00:00Z" }', "sources:", '  - { id: n, resource: ../notes/new.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-15, last_modified: "2026-11-01T10:00:00Z" }']),
        }),
      ),
    );
    const edge = upstream(bundle, getConcept(bundle, "work/late.md")!)[0]!;
    expect(edge.absorbedInto).toEqual(["topics/pricing.md"]);
    expect(edge.upstreamChanged).toBe(true);
    // the page's newer date never flags it: only the note itself is compared
    expect(edge.factChanged).toBeNull();
  });

  it("flags every dependent of an absorbed note once an original under the page changes (fact changed in place)", async () => {
    const changed = original([
      "x-animamesh-history:",
      '  - { as_of: 2026-09-01, was: "Rate 140 per hour" }',
    ]).replace("date: 2026-09-01", "date: 2026-12-01").replace("2026-09-01T10:00:00Z", "2026-12-01T10:00:00Z");
    const bundle = await loadBundle(await tree(dreamed({ "facts/rate.md": changed })));
    const page = upstream(bundle, getConcept(bundle, "topics/pricing.md")!);
    const rate = page.find((e) => e.id === "rate")!;
    expect(rate.factChanged).toEqual({ citedAsOf: "2026-09-01", currentAsOf: "2026-12-01", was: "Rate 140 per hour" });
    expect(rate.upstreamChanged).toBe(true);
    // the page's prior edges never flag "fact changed"
    expect(page.filter((e) => e.role === "prior").every((e) => e.factChanged === null && !e.upstreamChanged)).toBe(true);
    const quote = upstream(bundle, getConcept(bundle, "work/quote.md")!);
    expect(quote.map((e) => e.via)).toEqual(["topics/pricing.md", "topics/pricing.md", "topics/pricing.md"]);
    const text = formatLineage(bundle, "work/quote.md");
    expect(text).toMatch(/\[absorbed into topics\/pricing.md; upstream changed via topics\/pricing.md\]/);
    expect(text).toMatch(/=> topics\/pricing.md/);
    expect(text).toMatch(/fact changed since cited: as of 2026-09-01, now 2026-12-01; was "Rate 140 per hour"/);
    // the ripple: the letter is built on the flagged quote
    const report = flaggedReport(bundle);
    expect(report.flagged.map((f) => f.path)).toEqual(["topics/pricing.md", "work/quote.md"]);
    expect(report.builtOn).toEqual([{ path: "work/letter.md", through: ["work/letter.md", "work/quote.md"] }]);
    expect(formatFlagged(report)).toMatch(/built on flagged concepts:\n {2}work\/letter.md <- work\/quote.md/);
  });

  it("carries a successor's 'upstream changed' too, not only 'fact changed'", async () => {
    const rewritten = original().replace("2026-09-01T10:00:00Z", "2026-10-20T10:00:00Z");
    const bundle = await loadBundle(await tree(dreamed({ "facts/rate.md": rewritten })));
    const rate = upstream(bundle, getConcept(bundle, "topics/pricing.md")!).find((e) => e.id === "rate")!;
    expect(rate.upstreamChanged).toBe(true);
    expect(rate.factChanged).toBeNull();
    expect(upstream(bundle, getConcept(bundle, "work/quote.md")!)[0]!.via).toBe("topics/pricing.md");
  });

  it("carries a successor's 'fact changed' when only the date moved (the R39 path)", async () => {
    const dateOnly = original(["x-animamesh-history:", '  - { as_of: 2026-09-01, was: "Rate 140 per hour" }']).replace("date: 2026-09-01", "date: 2026-12-01");
    const bundle = await loadBundle(await tree(dreamed({ "facts/rate.md": dateOnly })));
    const rate = upstream(bundle, getConcept(bundle, "topics/pricing.md")!).find((e) => e.id === "rate")!;
    expect(rate.upstreamChanged).toBe(false);
    expect(rate.factChanged?.was).toBe("Rate 140 per hour");
    expect(upstream(bundle, getConcept(bundle, "work/quote.md")!).every((e) => e.via === "topics/pricing.md")).toBe(true);
  });

  it("names the old value from history, or says it predates the recorded history", async () => {
    const bundle = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "facts/rate.md": fm([
          "type: fact",
          "date: 2026-12-01",
          "x-animamesh-history:",
          '  - { as_of: 2026-08-01, was: "Rate 120 per hour" }',
          '  - { as_of: 2026-10-01, was: "Rate 140 per hour" }',
        ]),
        "work/a.md": fm(["type: proposal", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-15 }]"]),
        "work/b.md": fm(["type: proposal", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-07-01 }]"]),
        "work/c.md": fm(["type: proposal", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-12-01 }]"]),
        "work/prior.md": fm(["type: proposal", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-07-01 }]"]),
        "work/no-as-of.md": fm(["type: proposal", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence }]"]),
      }),
    );
    const fc = (p: string) => upstream(bundle, getConcept(bundle, p)!)[0]!.factChanged;
    expect(fc("work/a.md")).toEqual({ citedAsOf: "2026-10-15", currentAsOf: "2026-12-01", was: "Rate 140 per hour" });
    expect(fc("work/b.md")!.was).toBeNull();
    expect(formatLineage(bundle, "work/b.md")).toMatch(/the cited value predates the recorded history/);
    expect(fc("work/c.md")).toBeNull();
    expect(fc("work/prior.md")).toBeNull();
    expect(fc("work/no-as-of.md")).toBeNull();
  });

  it("follows a split and a chain of two dreams; a retired note and an unresolvable successor stay quiet", async () => {
    const rewritten = original().replace("2026-09-01T10:00:00Z", "2026-10-20T10:00:00Z");
    const bundle = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "facts/rate.md": rewritten,
        "notes/split.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "x-animamesh-superseded-by: [../topics/a.md, ../topics/b.md]"]),
        "topics/a.md": fm(["type: reference", "memory-layer: semantic", "sources: [{ id: p, resource: ../notes/split.md, x-animamesh-role: prior }]"]),
        "topics/b.md": fm([
          "type: reference",
          "memory-layer: semantic",
          'generated: { by: claude-code/test, at: "2026-10-01T10:00:00Z" }',
          'sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence, last_modified: "2026-09-01T10:00:00Z" }]',
        ]),
        "notes/first.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "superseded_by: ../topics/page1.md"]),
        "topics/page1.md": fm(["type: reference", "memory-layer: semantic", "status: deprecated", "superseded_by: page2.md"]),
        "topics/page2.md": fm(["type: reference", "memory-layer: semantic"]),
        "notes/pruned.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "x-animamesh-retired-reason: a duplicate"]),
        "notes/lost.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "superseded_by: nowhere.md"]),
        "work/x.md": fm([
          "type: proposal",
          "sources:",
          "  - { id: s, resource: ../notes/split.md, x-animamesh-role: evidence }",
          "  - { id: f, resource: ../notes/first.md, x-animamesh-role: evidence }",
          "  - { id: p, resource: ../notes/pruned.md, x-animamesh-role: evidence }",
          "  - { id: l, resource: ../notes/lost.md, x-animamesh-role: evidence }",
        ]),
      }),
    );
    const [split, first, pruned, lost] = upstream(bundle, getConcept(bundle, "work/x.md")!);
    expect(split!.absorbedInto).toEqual(["topics/a.md", "topics/b.md"]);
    expect(split!.via).toBe("topics/b.md");
    expect(first!.absorbedInto).toEqual(["topics/page2.md"]);
    expect(pruned!).toMatchObject({ retired: true, absorbedInto: null, via: null, upstreamChanged: false });
    expect(lost!).toMatchObject({ retired: true, absorbedInto: null });
    expect(formatLineage(bundle, "work/x.md")).toMatch(/notes\/pruned.md {2}\[retired\]/);
  });

  it("keeps prior edges quiet even into a live concept that changed", async () => {
    const bundle = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "facts/rate.md": original().replace("2026-09-01T10:00:00Z", "2026-11-01T10:00:00Z"),
        "work/a.md": fm(["type: proposal", 'sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: prior, last_modified: "2026-09-01T10:00:00Z" }]']),
      }),
    );
    expect(upstream(bundle, getConcept(bundle, "work/a.md")!)[0]!.upstreamChanged).toBe(false);
  });

  it("the ripple is transitive and cycle-safe", async () => {
    const changed = original(["x-animamesh-history:", '  - { as_of: 2026-09-01, was: "Rate 140 per hour" }'])
      .replace("date: 2026-09-01", "date: 2026-12-01")
      .replace("2026-09-01T10:00:00Z", "2026-12-01T10:00:00Z");
    const bundle = await loadBundle(
      await tree({
        ...minimalOkfFiles(),
        "facts/rate.md": changed,
        "work/claim.md": fm(["type: claims", "sources: [{ id: r, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }]"]),
        // a and b cite each other, and a is built on the flagged claim
        "work/a.md": fm(["type: proposal", "sources: [{ id: c, resource: claim.md, x-animamesh-role: evidence }, { id: b, resource: b.md }]"]),
        "work/b.md": fm(["type: proposal", "sources: [{ id: a, resource: a.md, x-animamesh-role: guidance }]"]),
        "work/c.md": fm(["type: proposal", "sources: [{ id: b, resource: b.md, x-animamesh-role: evidence }]"]),
      }),
    );
    const report = flaggedReport(bundle);
    expect(report.flagged.map((f) => f.path)).toEqual(["work/claim.md"]);
    expect(report.builtOn).toEqual([
      { path: "work/a.md", through: ["work/a.md", "work/claim.md"] },
      { path: "work/b.md", through: ["work/b.md", "work/a.md", "work/claim.md"] },
      { path: "work/c.md", through: ["work/c.md", "work/b.md", "work/a.md", "work/claim.md"] },
    ]);
  });

  it("counts what the summary promises (absorbed edges, unread external evidence, inferred dates)", async () => {
    const bundle = await loadBundle(
      await tree({
        ...dreamed(),
        "facts/guess.md": fm(["type: fact", "date: 2026-05-01", "x-animamesh-date-inferred: true"]),
        "work/ext.md": fm([
          "type: proposal",
          "sources:",
          "  - { id: a, resource: https://example.org/a, x-animamesh-role: evidence }",
          "  - { id: b, resource: https://example.org/b, x-animamesh-role: evidence, x-animamesh-read-at: 2026-12-01 }",
          '  - { id: c, resource: "a call, 2026-06-28", x-animamesh-role: evidence, last_modified: "2026-06-28T00:00:00Z" }',
          "  - { id: d, resource: https://example.org/d, x-animamesh-role: guidance }",
        ]),
      }),
    );
    const k = flaggedReport(bundle).counts;
    expect(k).toMatchObject({ unreadExternalEvidence: 1, inferredDates: 1, absorbedEdges: 3 });
  });

  it("the CLI binary flushes a large --json report through a pipe before it exits", async () => {
    const files: Record<string, string> = { ...minimalOkfFiles(), "facts/f.md": fm(["type: fact", "date: 2026-12-01", 'generated: { by: human:a, at: "2026-12-01T10:00:00Z" }']) };
    for (let i = 0; i < 120; i++) files[`notes/n${i}.md`] = fm(["type: reference", `title: Note ${i} with a long enough title to make the report large`, 'generated: { by: human:a, at: "2026-11-01T10:00:00Z" }', "sources: [{ id: f, resource: ../facts/f.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }]"]);
    const root = await tree(files);
    const engine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const r = spawnSync(process.execPath, [path.join(engine, "node_modules/tsx/dist/cli.mjs"), path.join(engine, "src/cli.ts"), "okf", "lineage", "--flagged", "--json", "--instance", root], { encoding: "utf8", maxBuffer: 2 ** 26 });
    expect(r.stdout.length).toBeGreaterThan(8192);
    expect(JSON.parse(r.stdout).counts.flaggedEdges).toBe(120);
  }, 30_000);

  it("CLI: --flagged and --strict exit codes, --json schema, usage errors", async () => {
    const changed = original(["x-animamesh-history:", '  - { as_of: 2026-09-01, was: "Rate 140 per hour" }'])
      .replace("date: 2026-09-01", "date: 2026-12-01")
      .replace("2026-09-01T10:00:00Z", "2026-12-01T10:00:00Z");
    const clean = await tree(dreamed());
    const dirty = await tree(dreamed({ "facts/rate.md": changed }));
    const run = async (args: string[]) => {
      const out: string[] = [];
      const err: string[] = [];
      const code = await main(args, { log: (s) => out.push(s), error: (s) => err.push(s) });
      return { code, out: out.join("\n"), err: err.join("\n") };
    };
    expect((await run(["okf", "lineage", "--flagged", "--instance", clean, "--strict"])).code).toBe(0);
    const d = await run(["okf", "lineage", "--flagged", "--instance", dirty, "--strict"]);
    expect(d.code).toBe(1);
    expect(d.out).toMatch(/4 flagged edge\(s\) in 2 concept\(s\); 1 built on them/);
    expect((await run(["okf", "lineage", "--flagged", "--instance", dirty])).code).toBe(0);
    const j = JSON.parse((await run(["okf", "lineage", "--flagged", "--json", "--instance", dirty])).out);
    expect(j.schema).toBe("anima-mesh/lineage@1");
    expect(j.builtOn[0].path).toBe("work/letter.md");
    // --strict on one concept counts only its own edges: the letter's flag is the ripple.
    expect((await run(["okf", "lineage", "work/letter.md", "--instance", dirty, "--strict", "--depth", "5"])).code).toBe(0);
    expect((await run(["okf", "lineage", "work/quote.md", "--instance", dirty, "--strict"])).code).toBe(1);
    const tj = JSON.parse((await run(["okf", "lineage", "work/quote.md", "--json", "--instance", dirty])).out);
    expect(tj.schema).toBe("anima-mesh/lineage@1");
    expect(tj.concept.edges[0].successors[0].relPath).toBe("topics/pricing.md");
    expect((await run(["okf", "lineage", "--instance", dirty])).code).toBe(2);
    expect((await run(["okf", "lineage", "work/typo.md", "--instance", dirty, "--strict"])).code).toBe(2);
    expect((await run(["okf", "lineage", "work/typo.md", "--instance", dirty, "--json"])).code).toBe(2);
    expect((await run(["okf", "lineage", "work/quote.md", "--flagged", "--instance", dirty])).code).toBe(2);
  });
});
