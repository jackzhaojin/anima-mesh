import { describe, it, expect, afterEach } from "vitest";
import { loadBundle } from "../src/okf/bundle.js";
import { checkConformance } from "../src/okf/conformance.js";
import { upstream, downstream, formatLineage, resolvePathField } from "../src/okf/lineage.js";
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
      await tree({ ...minimalAnimaMeshFiles(), "facts/x.md": concept("fact", { sources: [{ id: "l", resource: "Legal/letter.pdf" }] }, "X") }),
    );
    const rules = checkConformance(bundle, "animamesh", { linkExists: diskLinkChecker }).issues.map((i) => i.rule);
    expect(rules).toEqual(["animamesh/store-path"]);
    // Without a disk-backed check an asset cannot be told from a store path: no warning.
    expect(checkConformance(bundle, "animamesh").issues).toEqual([]);
    expect(checkConformance(bundle, "okf").issues).toEqual([]);
  });
});
