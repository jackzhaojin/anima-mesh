import { describe, it, expect, afterEach } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { checkConformance } from "../src/okf/conformance.js";
import { migrateBundle } from "../src/okf/migrate.js";
import { checkUpgrade } from "../src/okf/upgrade-check.js";
import { makeTree, cleanup, minimalAnimaMeshFiles } from "./helpers.js";

/**
 * v3.2's opt-in migration (02, R8): `okf migrate --to 3.2` dates sources of
 * truth, adds edge as-of dates and sets the marker - held while anything is
 * left to date by hand, so migration never creates an error.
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
const MARKED = '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.2"\n---\n\n# Index\n';

const brain = (): Record<string, string> => ({
  ...minimalAnimaMeshFiles(),
  "facts/2026-10-05-rate.md": fm(["type: fact", "title: Rate"]),
  "facts/client.md": fm(["type: fact", "title: Client", 'generated: { by: human:ada, at: "2026-10-11T23:30:00-04:00" }']),
  "facts/dated.md": fm(["type: fact", "title: Dated", "date: 2026-09-01"]),
  "notes/working.md": fm(["type: reference", "memory-layer: working", "title: A working note"]),
  "work/quote.md": fm([
    "type: proposal",
    "title: Quote",
    'generated: { by: human:ada, at: "2026-11-01T10:00:00-04:00" }',
    "sources:",
    "  - { id: rate, resource: ../facts/2026-10-05-rate.md, x-animamesh-role: evidence }",
    "  - { id: prior, resource: ../facts/dated.md, x-animamesh-role: prior }",
    "  - id: client",
    "    resource: ../facts/client.md",
    "    x-animamesh-role: evidence",
    "  - { id: note, resource: ../notes/working.md, x-animamesh-role: guidance }",
  ]),
  "work/inline.md": fm([
    "type: proposal",
    "title: Inline",
    'generated: { by: human:ada, at: "2026-11-02T10:00:00Z" }',
    "sources: [{ id: a, resource: ../facts/dated.md, x-animamesh-role: evidence }, { id: b, resource: ../facts/2026-10-05-rate.md }]",
  ]),
  "work/older.md": fm([
    "type: proposal",
    "title: Older than what it cites",
    'generated: { by: human:ada, at: "2026-08-01T10:00:00Z" }',
    "sources: [{ id: d, resource: ../facts/dated.md, x-animamesh-role: evidence }]",
  ]),
  "work/ungenerated.md": fm(["type: proposal", "title: No generated", "sources: [{ id: d, resource: ../facts/dated.md, x-animamesh-role: evidence }]"]),
});

function apply(files: Record<string, string>, result: ReturnType<typeof migrateBundle>): Record<string, string> {
  return { ...files, ...Object.fromEntries(result.files) };
}

describe("okf migrate --to 3.2", () => {
  it("dates sources of truth from the file name or generated.at (as written), flags them inferred, and adds edge as-of dates", () => {
    const files = brain();
    const r = migrateBundle(new Map(Object.entries(files)), [], { to: "3.2" });
    const out = apply(files, r);
    expect(out["facts/2026-10-05-rate.md"]).toBe(fm(["type: fact", "title: Rate", "date: 2026-10-05", "x-animamesh-date-inferred: true"]));
    // the date part as written: 23:30 at -04:00 is still the 11th
    expect(out["facts/client.md"]).toContain("title: Client\ndate: 2026-10-11\nx-animamesh-date-inferred: true\ngenerated:");
    expect(r.files.has("facts/dated.md")).toBe(false);
    expect(r.files.has("notes/working.md")).toBe(false); // layered and not cited as evidence: not a source of truth
    const quote = out["work/quote.md"]!;
    expect(quote).toContain("{ id: rate, resource: ../facts/2026-10-05-rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }");
    expect(quote).toContain("{ id: prior, resource: ../facts/dated.md, x-animamesh-role: prior }"); // prior edges never get one
    expect(quote).toContain("    resource: ../facts/client.md\n    x-animamesh-as-of: 2026-10-11\n    x-animamesh-role: evidence");
    expect(quote).toContain("{ id: note, resource: ../notes/working.md, x-animamesh-role: guidance }"); // the note has no date
    expect(out["work/inline.md"]).toContain(
      "sources: [{ id: a, resource: ../facts/dated.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }, { id: b, resource: ../facts/2026-10-05-rate.md, x-animamesh-as-of: 2026-10-05 }]",
    );
    // a citer older than what it cites, or with no generated: listed, never guessed
    expect(r.files.has("work/older.md")).toBe(false);
    expect(r.files.has("work/ungenerated.md")).toBe(false);
    const edge = r.leftovers.filter((l) => l.rule === "edge-as-of").map((l) => l.path).sort();
    expect(edge).toEqual(["work/older.md", "work/ungenerated.md"]);
    expect(out["index.md"]).toContain('okf_version: "0.3"\nx-animamesh-okf-profile: "3.2"\n');
  });

  it("is a no-op without --to 3.2 on an unmarked brain, so a plain pin bump stays green", async () => {
    const files = brain();
    const r = migrateBundle(new Map(Object.entries(files)));
    expect(r.files.size).toBe(0);
    expect(r.leftovers).toEqual([]);
    const root = await tree(files);
    const out: string[] = [];
    const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
    expect(await main(["okf", "migrate", root, "--check"], io)).toBe(0);
    expect(await main(["okf", "migrate", root, "--to", "3.2", "--check"], io)).toBe(1);
  });

  it("the migrated bundle validates with no new errors, and a rerun changes nothing", async () => {
    const files = brain();
    const once = apply(files, migrateBundle(new Map(Object.entries(files)), [], { to: "3.2" }));
    const again = migrateBundle(new Map(Object.entries(once)));
    expect(again.files.size).toBe(0);
    const report = checkConformance(await loadBundle(await tree(once)), "animamesh");
    expect(report.ok).toBe(true);
    expect(report.issues.filter((i) => i.rule === "animamesh/undated-truth")).toEqual([]);
    // the two edges migrate could not date warn once the marker is set
    expect(report.issues.filter((i) => i.rule === "animamesh/edge-as-of").map((i) => i.path).sort()).toEqual(["work/older.md", "work/ungenerated.md"]);
  });

  it("holds the marker while a source of truth can only be dated by hand, then sets it", async () => {
    const files = { ...brain(), "facts/vague.md": fm(["type: fact", "title: Vague"]), "facts/month.md": fm(["type: fact", "title: Month", "date: 2026-12"]) };
    const r = migrateBundle(new Map(Object.entries(files)), [], { to: "3.2" });
    expect(r.leftovers.filter((l) => ["undated-truth", "date-form", "marker-held"].includes(l.rule)).map((l) => `${l.rule} ${l.path}`).sort()).toEqual([
      "date-form facts/month.md",
      "marker-held index.md",
      "undated-truth facts/vague.md",
    ]);
    expect(r.files.has("index.md")).toBe(false);
    expect(r.files.has("facts/month.md")).toBe(false); // never rewritten
    // the person dates them; the next run sets the marker
    const fixed = apply(files, r);
    fixed["facts/vague.md"] = fm(["type: fact", "title: Vague", "date: 2026-06-01"]);
    fixed["facts/month.md"] = fm(["type: fact", "title: Month", "date: 2026-12-01"]);
    const r2 = migrateBundle(new Map(Object.entries(fixed)), [], { to: "3.2" });
    expect(r2.files.get("index.md")).toContain('x-animamesh-okf-profile: "3.2"');
    expect(r2.leftovers.some((l) => l.rule === "marker-held")).toBe(false);
  });

  it("replaces an empty date key and an unrecognized marker instead of writing either twice", () => {
    const files = {
      ...brain(),
      "index.md": '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.2.0"\n---\n\n# Index\n',
      "facts/2026-10-05-rate.md": fm(["type: fact", "title: Rate", "date:"]),
    };
    const r = migrateBundle(new Map(Object.entries(files)), [], { to: "3.2" });
    const rate = r.files.get("facts/2026-10-05-rate.md")!;
    expect(rate.match(/^date:/gm)).toHaveLength(1);
    expect(rate).toMatch(/^date: 2026-10-05\nx-animamesh-date-inferred: true$/m);
    const index = r.files.get("index.md")!;
    expect(index.match(/^x-animamesh-okf-profile:/gm)).toHaveLength(1);
    expect(index).toContain('x-animamesh-okf-profile: "3.2"');
    // the quote's edge got the date the rate really received
    expect(r.files.get("work/quote.md")!).toMatch(/2026-10-05-rate\.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05/);
  });

  it("never edits frozen files; reports them", () => {
    const files = {
      ...minimalAnimaMeshFiles(),
      "facts/law.md": fm(["type: fact", "title: Frozen fact", "immutable: true"]),
      "facts/dated.md": fm(["type: fact", "date: 2026-09-01"]),
      "decisions/2026/2026-10-01-d.md": fm([
        "type: decision",
        "date: 2026-10-01",
        "immutable: true",
        'generated: { by: human:ada, at: "2026-10-01T10:00:00Z" }',
        "sources: [{ id: d, resource: ../../facts/dated.md, x-animamesh-role: evidence }]",
      ]),
    };
    const r = migrateBundle(new Map(Object.entries(files)), [], { to: "3.2" });
    expect(r.files.has("facts/law.md")).toBe(false);
    expect(r.files.has("decisions/2026/2026-10-01-d.md")).toBe(false);
    expect(r.leftovers.filter((l) => l.rule === "frozen").map((l) => l.path).sort()).toEqual(["decisions/2026/2026-10-01-d.md", "facts/law.md"]);
    // a frozen undated fact does not hold the marker: conformance only warns on it
    expect(r.files.get("index.md")).toContain('x-animamesh-okf-profile: "3.2"');
  });

  it("keeps CRLF and a byte-order mark", () => {
    const files = { ...minimalAnimaMeshFiles(), "facts/2026-10-05-x.md": "﻿---\r\ntype: fact\r\ntitle: X\r\n---\r\n\r\nX.\r\n" };
    const out = migrateBundle(new Map(Object.entries(files)), [], { to: "3.2" }).files.get("facts/2026-10-05-x.md")!;
    expect(out).toBe("﻿---\r\ntype: fact\r\ntitle: X\r\ndate: 2026-10-05\r\nx-animamesh-date-inferred: true\r\n---\r\n\r\nX.\r\n");
  });

  it("a marked brain includes the 3.2 step in plain migrate --check and in upgrade-check U2", async () => {
    const files = { ...brain(), "index.md": MARKED };
    const pending = migrateBundle(new Map(Object.entries(files)));
    expect(pending.files.size).toBeGreaterThan(0);
    const root = await tree(files);
    const io = { log: () => {}, error: () => {} };
    expect(await main(["okf", "migrate", root, "--check"], io)).toBe(1);
    const before = await loadBundle(root);
    const checks = checkUpgrade(before, before, { migrate: pending, conformance: checkConformance(before, "animamesh") });
    expect(checks.find((c) => c.id === "U2")!.status).toBe("fail");
  });

  it("the CLI dry-runs, writes with --write, and refuses another --to", async () => {
    const root = await tree(brain());
    const out: string[] = [];
    const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
    expect(await main(["okf", "migrate", "--to", "3.2", "--instance", root], io)).toBe(0);
    expect(out.join("\n")).toMatch(/would change facts\/2026-10-05-rate\.md: date: 2026-10-05 inferred from the file name/);
    expect(await readFile(path.join(root, "facts/2026-10-05-rate.md"), "utf8")).not.toContain("date:");
    expect(await main(["okf", "migrate", "--to", "3.2", "--instance", root, "--write"], io)).toBe(0);
    expect(await readFile(path.join(root, "facts/2026-10-05-rate.md"), "utf8")).toContain("date: 2026-10-05");
    expect(await readFile(path.join(root, "index.md"), "utf8")).toContain('x-animamesh-okf-profile: "3.2"');
    expect(await main(["okf", "migrate", "--to", "4.0", "--instance", root], io)).toBe(2);
    // a person confirms an inferred date by deleting the flag
    const f = path.join(root, "facts/2026-10-05-rate.md");
    await writeFile(f, (await readFile(f, "utf8")).replace("x-animamesh-date-inferred: true\n", ""));
    expect(await main(["okf", "migrate", root, "--check"], io)).toBe(0);
  });
});
