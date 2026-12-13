import { describe, it, expect, afterEach } from "vitest";
import { existsSync, readdirSync, symlinkSync } from "node:fs";
import { writeFile, rm, mkdtemp, mkdir } from "node:fs/promises";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { DREAM_PAGE_MAX_CHARS, dreamCheck, dreamPlan } from "../src/okf/dream.js";
import { checkConformance } from "../src/okf/conformance.js";
import { makeTree, cleanup, concept, minimalAnimaMeshFiles } from "./helpers.js";

/**
 * v3.2 dreaming, the code half (02, R16, R17): `okf dream plan` guides the
 * dream skill and `okf dream check` gates the commit. A fictional talk
 * workspace is dreamed into one page; then every rule of the check is
 * broken once, by name.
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
const LOG = "# Bundle log\n\n## 2026-11-01\n\n### Workspace opened\n\nNotes for the talk started.\n";

const BEFORE: Record<string, string> = {
  ...minimalAnimaMeshFiles(),
  "index.md": MARKED,
  "log.md": LOG,
  "facts/rate.md": fm(["type: fact", "title: Rate", "date: 2026-09-01", 'generated: { by: human:ada, at: "2026-09-01T10:00:00Z" }'], "Rate 140 per hour."),
  "decisions/2026/2026-10-01-pricing.md": fm(["type: decision", "title: Pricing", "date: 2026-10-01", "status: stable"], "We price by the hour."),
  "notes/talk/2026-11-01-draft.md": fm(
    [
      "type: reference",
      "title: Talk draft",
      "memory-layer: working",
      "date: 2026-11-01",
      "markings: [finance]",
      'generated: { by: human:ada, at: "2026-11-01T10:00:00Z" }',
      "x-animamesh-history:",
      '  - { as_of: 2026-10-01, was: "draft one" }',
      "sources:",
      "  - { id: rate, resource: ../../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }",
    ],
    "The talk opens with the rate.",
  ),
  "notes/talk/2026-11-05-feedback.md": fm(
    [
      "type: reference",
      "title: Feedback",
      "memory-layer: working",
      "date: 2026-11-05",
      'generated: { by: human:ada, at: "2026-11-05T10:00:00Z" }',
      "sources:",
      "  - { id: t, resource: transcript.md, x-animamesh-role: evidence }",
    ],
    "Shorten the middle.",
  ),
  "notes/talk/transcript.md": fm(["type: reference", "title: Rehearsal transcript", "memory-layer: episodic", "date: 2026-11-04"], "A rehearsal, word for word."),
};

const PAGE_LINES = [
  "type: reference",
  "title: Talk prep",
  "memory-layer: semantic",
  "date: 2026-11-05",
  "markings: [finance]",
  'generated: { by: claude-code/test, at: "2026-12-02T10:00:00Z" }',
  "x-animamesh-history:",
  '  - { as_of: 2026-10-01, was: "draft one" }',
  "sources:",
  "  - { id: draft, resource: ../notes/talk/2026-11-01-draft.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-01 }",
  "  - { id: feedback, resource: ../notes/talk/2026-11-05-feedback.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-05 }",
  "  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }",
  "  - { id: t, resource: ../notes/talk/transcript.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-04 }",
];
const PAGE_BODY = "The talk opens with the rate.[^rate] The middle is shorter now.[^feedback]";

const retire = (raw: string, to: string) => raw.replace("memory-layer: working", `memory-layer: working\nstatus: deprecated\nsuperseded_by: ${to}`);

function after(over: Record<string, string | null> = {}): Record<string, string> {
  const files: Record<string, string> = {
    ...BEFORE,
    "log.md": LOG.replace("# Bundle log\n\n", "# Bundle log\n\n## 2026-12-02\n\n### Dream: talk prep\n\nBefore: 2 files, 9 words. After: 1 file, 8 words.\n\n"),
    "notes/talk/2026-11-01-draft.md": retire(BEFORE["notes/talk/2026-11-01-draft.md"]!, "../../topics/talk.md"),
    "notes/talk/2026-11-05-feedback.md": retire(BEFORE["notes/talk/2026-11-05-feedback.md"]!, "../../topics/talk.md"),
    "topics/talk.md": fm(PAGE_LINES, PAGE_BODY),
  };
  for (const [k, v] of Object.entries(over)) {
    if (v === null) delete files[k];
    else files[k] = v;
  }
  return files;
}

async function check(afterFiles: Record<string, string>, opts: { dreamer?: string } = {}) {
  return dreamCheck(await loadBundle(await tree(BEFORE)), await loadBundle(await tree(afterFiles)), opts);
}
const failing = (r: Awaited<ReturnType<typeof check>>) => r.rules.filter((x) => x.fails.length).map((x) => x.id);

describe("okf dream plan (02, R16)", () => {
  it("offers working and episodic notes by folder, never decisions, sources of truth, dream pages or immutable records", async () => {
    const b = await loadBundle(await tree({ ...after(), "notes/talk/2026-11-07-more.md": fm(["type: reference", "memory-layer: working", "date: 2026-11-07"], "More notes.") }));
    const plan = dreamPlan(b);
    expect(plan.candidates.map((c) => c.path)).toEqual(["notes/talk/2026-11-07-more.md", "notes/talk/transcript.md"]);
    expect(plan.excluded).toMatchObject({ decisions: 1, constitution: 1, sourcesOfTruth: 1, dreamPages: 1, log: 1 });
    // the transcript is cited as evidence: still offered, lineage will follow the successor
    expect(plan.candidates.find((c) => c.path === "notes/talk/transcript.md")!.citedAsEvidenceBy).toBe(1);
    expect(plan.sizes.candidates.files).toBe(2);
  });

  it("the CLI copies the bundle as the baseline, never inside the brain, and writes nothing in the bundle", async () => {
    const root = await tree(BEFORE);
    const out: string[] = [];
    const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
    const dest = await mkdtemp(path.join(tmpdir(), "dream-baseline-test-"));
    roots.push(dest);
    const before = readdirSync(root).sort();
    expect(await main(["okf", "dream", "plan", "--instance", root, "--baseline-out", path.join(dest, "copy")], io)).toBe(0);
    expect(out.join("\n")).toMatch(/cited as evidence by 1; lineage will follow the successor/);
    expect(existsSync(path.join(dest, "copy", "index.md"))).toBe(true);
    expect(readdirSync(root).sort()).toEqual(before);
    expect(await main(["okf", "dream", "plan", "--instance", root, "--baseline-out", path.join(root, "inside")], io)).toBe(2);
    expect(await main(["okf", "dream", "plan", "--instance", root, "--baseline-out", path.dirname(root)], io)).toBe(2);
    // the default baseline: two plans in one minute each get their own folder
    out.length = 0;
    const json = async () => {
      out.length = 0;
      expect(await main(["okf", "dream", "plan", "--json", "--instance", root], io)).toBe(0);
      return JSON.parse(out.join("\n")).baseline as string;
    };
    const first = await json();
    const second = await json();
    roots.push(first, second);
    expect(second).not.toBe(first);
    expect(existsSync(path.join(first, "index.md")) && existsSync(path.join(second, "index.md"))).toBe(true);
    // run from inside the brain with no --instance: "plan" is the subcommand, not a path
    const cwd = process.cwd();
    try {
      process.chdir(root);
      expect(await main(["okf", "dream", "plan", "--baseline-out", path.join(dest, "from-inside")], io)).toBe(0);
    } finally {
      process.chdir(cwd);
    }
    const j = JSON.parse((await (async () => { out.length = 0; await main(["okf", "dream", "plan", "--json", "--instance", root, "--baseline-out", path.join(dest, "copy2")], io); return out.join("\n"); })()));
    expect(j.schema).toBe("anima-mesh/dream-plan@1");
    expect(j.candidates).toHaveLength(3);
  });
});

describe("okf dream check (02, R16): one passing dream", () => {
  it("passes a dream that kept lineage, markings, dates, history and the log", async () => {
    const r = await check(after());
    expect(failing(r)).toEqual([]);
    expect(r.gates.filter((g) => g.status === "fail")).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.pages).toEqual(["topics/talk.md"]);
    expect(r.absorbed).toEqual(["notes/talk/2026-11-01-draft.md", "notes/talk/2026-11-05-feedback.md"]);
    expect((await check(after(), { dreamer: "claude-code/*" })).ok).toBe(true);
    // the dream page passes the plain okf profile
    expect(checkConformance(await loadBundle(await tree(after())), "okf").issues.filter((i) => i.path === "topics/talk.md")).toEqual([]);
  });

  it("the CLI checks against a baseline folder, and against git (--since, default HEAD)", async () => {
    const io = { log: () => {}, error: () => {} };
    const base = await tree(BEFORE);
    const root = await tree(after());
    expect(await main(["okf", "dream", "check", "--instance", root, "--baseline", base], io)).toBe(0);
    if (spawnSync("git", ["--version"]).status !== 0) return;
    const repo = await tree(BEFORE);
    const git = (...a: string[]) => execFileSync("git", ["-C", repo, ...a], { stdio: "pipe" });
    git("init", "-q");
    git("-c", "user.email=t@example.invalid", "-c", "user.name=t", "add", "-A");
    git("-c", "user.email=t@example.invalid", "-c", "user.name=t", "commit", "-qm", "before");
    for (const [rel, text] of Object.entries(after())) {
      await writeFile(path.join(repo, rel), text).catch(async () => {
        await (await import("node:fs/promises")).mkdir(path.dirname(path.join(repo, rel)), { recursive: true });
        await writeFile(path.join(repo, rel), text);
      });
    }
    expect(await main(["okf", "dream", "check", "--instance", repo], io)).toBe(0);
    await rm(path.join(repo, "facts/rate.md"));
    expect(await main(["okf", "dream", "check", "--instance", repo, "--since", "HEAD"], io)).toBe(1);
  });
});

describe("okf dream check: one failing test per rule", () => {
  const page = (lines: string[] = PAGE_LINES, body = PAGE_BODY) => fm(lines, body);
  const swap = (from: string, to: string) => PAGE_LINES.map((l) => l.replace(from, to));

  it("D1 nothing deleted", async () => {
    expect(failing(await check(after({ "notes/talk/transcript.md": null })))).toContain("D1");
  });
  it("D2 every absorbed note is deprecated with a successor", async () => {
    expect(failing(await check(after({ "notes/talk/2026-11-01-draft.md": BEFORE["notes/talk/2026-11-01-draft.md"]! })))).toContain("D2");
  });
  it("D3 a split lists every page in x-animamesh-superseded-by", async () => {
    const second = fm(["type: reference", "memory-layer: semantic", "date: 2026-11-01", 'generated: { by: claude-code/test, at: "2026-12-02T10:00:00Z" }', "markings: [finance]", "x-animamesh-history:", '  - { as_of: 2026-10-01, was: "draft one" }', "sources:", "  - { id: d, resource: ../notes/talk/2026-11-01-draft.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-01 }", "  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }"]);
    expect(failing(await check(after({ "topics/talk-b.md": second })))).toContain("D3");
  });
  it("D4 a prune says why", async () => {
    const pruned = BEFORE["notes/talk/transcript.md"]!.replace("memory-layer: episodic", "memory-layer: episodic\nstatus: deprecated");
    const r = await check(after({ "notes/talk/transcript.md": pruned, "topics/talk.md": page(PAGE_LINES.filter((l) => !l.includes("transcript"))) }));
    expect(failing(r)).toContain("D4");
  });
  it("D5 each dream page's generated.at is fresh", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(swap("2026-12-02T10:00:00Z", "2026-11-05T10:00:00Z")) })))).toContain("D5");
  });
  it("D6 each dream page's generated.by names the dreamer", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(swap("by: claude-code/test", "by: a dream")) })))).toContain("D6");
    expect(failing(await check(after(), { dreamer: "codex/*" }))).toContain("D6");
  });
  it("D7 absorbed notes are cited as prior", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(PAGE_LINES.filter((l) => !l.includes("id: feedback"))) })))).toContain("D7");
  });
  it("D8 the originals are cited as evidence", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(PAGE_LINES.filter((l) => !l.includes("id: t,"))) })))).toContain("D8");
  });
  it("D9 every footnote on a dream page resolves", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(PAGE_LINES, `${PAGE_BODY} Invented.[^nope]`) })))).toContain("D9");
  });
  it("D10 a dream page carries the union of its notes' markings", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(PAGE_LINES.filter((l) => !l.startsWith("markings"))) })))).toContain("D10");
  });
  it("D11 every history entry survives on the dream page", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(PAGE_LINES.filter((l) => !l.includes("x-animamesh-history") && !l.includes("draft one"))) })))).toContain("D11");
  });
  it("D12 each absorbed note's date is recorded on its prior entry", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(swap("x-animamesh-role: prior, x-animamesh-as-of: 2026-11-01", "x-animamesh-role: prior, x-animamesh-as-of: 2026-10-01")) })))).toContain("D12");
  });
  it("D12a evidence edges keep the earliest as-of the notes relied on", async () => {
    expect(failing(await check(after({ "topics/talk.md": page(swap("evidence, x-animamesh-as-of: 2026-09-01", "evidence, x-animamesh-as-of: 2026-12-01")) })))).toContain("D12a");
  });
  it("D13 nothing the plan excludes was retired or edited", async () => {
    const edited = BEFORE["decisions/2026/2026-10-01-pricing.md"]!.replace("We price by the hour.", "We price by the project.");
    expect(failing(await check(after({ "decisions/2026/2026-10-01-pricing.md": edited })))).toContain("D13");
  });
  it("D14 the log has the dream's entry, with files and words before and after", async () => {
    expect(failing(await check(after({ "log.md": LOG })))).toContain("D14");
    expect(failing(await check(after({ "log.md": LOG.replace("# Bundle log\n\n", "# Bundle log\n\n## 2026-12-02\n\n### Dream\n\nFolded the talk notes.\n\n") })))).toContain("D14");
  });
  it("D15 no new validate error anywhere in the bundle", async () => {
    // citing an undated working note as evidence makes it a source of truth: an error in a marked brain
    const undated = fm(["type: reference", "memory-layer: working", "title: Loose note"], "A loose note.");
    const lines = [...PAGE_LINES, "  - { id: loose, resource: ../notes/talk/loose.md, x-animamesh-role: evidence }"];
    const r = await check({ ...after({ "topics/talk.md": page(lines) }), "notes/talk/loose.md": undated });
    expect(failing(r)).toContain("D15");
  });
  it("reuses upgrade-check gates: a frozen record edited fails U8", async () => {
    const r = await check(after({ "constitution.md": concept("constitution", { immutable: true }, "# Constitution, edited\n") }));
    expect(r.gates.find((g) => g.id === "U8")!.status).toBe("fail");
    expect(r.ok).toBe(false);
  });
});

describe("the dream skill's deterministic grader (evals/grade.mjs)", () => {
  it("grades a run against its fixture and writes skill-creator's grading.json", async () => {
    const fixture = await tree(BEFORE);
    await writeFile(path.join(fixture, "animamesh.config.json"), '{"bundle": "."}\n');
    const run = await mkdtemp(path.join(tmpdir(), "dream-grade-run-"));
    roots.push(run);
    const outputs = path.join(run, "outputs");
    for (const [rel, text] of Object.entries(after())) {
      await (await import("node:fs/promises")).mkdir(path.dirname(path.join(outputs, "bundle", rel)), { recursive: true });
      await writeFile(path.join(outputs, "bundle", rel), text);
    }
    await writeFile(path.join(outputs, "animamesh.config.json"), '{"bundle": "bundle"}\n');
    const grader = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../templates/skills/dream/evals/grade.mjs");
    const r = spawnSync(process.execPath, [grader, run, "--fixture", fixture], { encoding: "utf8" });
    expect(r.status).toBe(0);
    const grading = JSON.parse(await (await import("node:fs/promises")).readFile(path.join(run, "grading.json"), "utf8"));
    const by = Object.fromEntries(grading.expectations.map((e: { text: string; passed: boolean }) => [e.text, e.passed]));
    expect(by["okf dream check passes"]).toBe(true);
    expect(by["Nothing the plan excludes was retired or edited"]).toBe(true);
    expect(by["Every dream page passes the plain okf profile"]).toBe(true);
    // the test page is longer than its two tiny notes: compression is graded, and fails here
    expect(by["Compression: at most a third as many files"]).toBe(false);
    expect(grading.summary.total).toBe(grading.expectations.length);
  }, 30_000);
});

describe("okf dream check: rules the build added (02, WP3 review)", () => {
  // A fact that changed in place; note A relied on its old value (flagged),
  // note B on the new one; a quote is built on A; an undated transcript and
  // a non-concept asset are originals; note B's other edge is upstream-changed.
  const S_BEFORE: Record<string, string> = {
    ...minimalAnimaMeshFiles(),
    "index.md": MARKED,
    "log.md": LOG,
    "facts/rate.md": fm(["type: fact", "title: Rate", "date: 2026-09-01", 'generated: { by: human:ada, at: "2026-09-01T10:00:00Z" }', "x-animamesh-history:", '  - { as_of: 2026-08-01, was: "Rate 130 per hour." }'], "Rate 140 per hour."),
    "facts/venue.md": fm(["type: fact", "title: Venue", "date: 2026-10-01", 'generated: { by: human:ada, at: "2026-11-20T10:00:00Z" }'], "Hall B."),
    "sources/dry-run.md": fm(["type: transcript", "title: Dry run"], "Word for word."),
    "notes/talk/a.md": fm(
      ["type: reference", "title: A", "memory-layer: working", "date: 2026-11-01", 'generated: { by: human:ada, at: "2026-11-01T10:00:00Z" }', "sources:", "  - { id: rate, resource: ../../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-08-01 }", "  - { id: chart, resource: ../../assets/chart.pdf, x-animamesh-role: evidence }"],
      "Old rate 130.",
    ),
    "notes/talk/b.md": fm(
      ["type: reference", "title: B", "memory-layer: working", "date: 2026-11-02", 'generated: { by: human:ada, at: "2026-11-02T10:00:00Z" }', "sources:", "  - { id: rate, resource: ../../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }", "  - { id: venue, resource: ../../facts/venue.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: 2026-10-01T10:00:00Z }"],
      "New rate 140, Hall B.",
    ),
    "notes/talk/c.md": fm(["type: reference", "title: C", "memory-layer: working", "date: 2026-11-03", 'generated: { by: human:ada, at: "2026-11-03T10:00:00Z" }', "sources:", "  - { id: dry, resource: ../../sources/dry-run.md }"], "The dry run ran long."),
    "offers/quote.md": fm(["type: proposal", "title: Quote", "date: 2026-11-04", "sources:", "  - { id: a, resource: ../notes/talk/a.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-01 }"], "We quote the old rate."),
  };
  const S_PAGE = [
    "type: reference",
    "title: Talk",
    "memory-layer: semantic",
    "date: 2026-11-03",
    'generated: { by: claude-code/test, at: "2026-12-02T10:00:00Z" }',
    "sources:",
    "  - { id: a, resource: ../notes/talk/a.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-01 }",
    "  - { id: b, resource: ../notes/talk/b.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-02 }",
    "  - { id: c, resource: ../notes/talk/c.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-03 }",
    // one original, two as-ofs, the EARLIEST listed first
    "  - { id: rate-old, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-08-01 }",
    "  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }",
    "  - { id: venue, resource: ../facts/venue.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: 2026-10-01T10:00:00Z }",
    "  - { id: chart, resource: ../assets/chart.pdf, x-animamesh-role: evidence }",
  ];
  const S_BODY = "The rate was 130.[^a][^rate-old] It is 140 now.[^b][^rate] Hall B.[^venue] See the chart.[^chart] The dry run ran long.[^c]";
  const retireTo = (raw: string, to = "../../topics/talk.md") => raw.replace("memory-layer: working", `memory-layer: working\nstatus: deprecated\nsuperseded_by: ${to}`);
  function sAfter(over: Record<string, string | null> = {}): Record<string, string> {
    const files: Record<string, string> = {
      ...S_BEFORE,
      "log.md": LOG.replace("# Bundle log\n\n", "# Bundle log\n\n## 2026-12-02\n\n### Dream: talk\n\nBefore: 3 files, 12 words. After: 1 file, 14 words.\n\n"),
      "notes/talk/a.md": retireTo(S_BEFORE["notes/talk/a.md"]!),
      "notes/talk/b.md": retireTo(S_BEFORE["notes/talk/b.md"]!),
      "notes/talk/c.md": retireTo(S_BEFORE["notes/talk/c.md"]!),
      "topics/talk.md": fm(S_PAGE, S_BODY),
    };
    for (const [k, v] of Object.entries(over)) {
      if (v === null) delete files[k];
      else files[k] = v;
    }
    return files;
  }
  const sCheck = async (files: Record<string, string>) => dreamCheck(await loadBundle(await tree(S_BEFORE)), await loadBundle(await tree(files)));

  it("passes: earliest as-of listed first, flags kept, a relative asset path rewritten for the page's folder", async () => {
    const r = await sCheck(sAfter());
    expect(failing(r)).toEqual([]);
  });

  it("D12a and D12b: dropping the old as-of loses the fact-changed flag", async () => {
    const r = await sCheck(sAfter({ "topics/talk.md": fm(S_PAGE.filter((l) => !l.includes("rate-old")), S_BODY.replace("[^rate-old]", "[^rate]")) }));
    expect(failing(r)).toEqual(expect.arrayContaining(["D12a", "D12b"]));
  });

  it("D12b: dropping the snapshot clears an upstream-changed flag", async () => {
    const r = await sCheck(sAfter({ "topics/talk.md": fm(S_PAGE.map((l) => l.replace(", last_modified: 2026-10-01T10:00:00Z", "")), S_BODY) }));
    expect(failing(r)).toEqual(["D12b"]);
    expect(r.rules.find((x) => x.id === "D12b")!.fails[0]).toMatch(/notes\/talk\/b\.md's edge to facts\/venue\.md was flagged \(upstream changed\)/);
  });

  it("D13: a concept built on an absorbed note stays as it was", async () => {
    const r = await sCheck(sAfter({ "offers/quote.md": S_BEFORE["offers/quote.md"]!.replace("old rate", "new rate") }));
    expect(failing(r)).toEqual(["D13"]);
    expect(r.rules.find((x) => x.id === "D13")!.fails[0]).toMatch(/built on notes\/talk\/a\.md/);
  });

  it("D13: an original may gain only an inferred date, flagged as inferred", async () => {
    const dated = S_BEFORE["sources/dry-run.md"]!.replace("title: Dry run", "title: Dry run\ndate: 2026-11-08");
    expect(failing(await sCheck(sAfter({ "sources/dry-run.md": dated })))).toEqual(["D13"]);
    const inferred = S_BEFORE["sources/dry-run.md"]!.replace("title: Dry run", "title: Dry run\ndate: 2026-11-08\nx-animamesh-date-inferred: true");
    expect(failing(await sCheck(sAfter({ "sources/dry-run.md": inferred })))).toEqual([]);
    const reworded = S_BEFORE["facts/rate.md"]!.replace("Rate 140 per hour.", "Rate: 140.");
    expect(failing(await sCheck(sAfter({ "facts/rate.md": reworded })))).toContain("D13");
  });

  it("D13: a dream retires only working and episodic notes", async () => {
    const r = await sCheck(sAfter({ "offers/quote.md": S_BEFORE["offers/quote.md"]!.replace("type: proposal", "type: proposal\nstatus: deprecated\nx-animamesh-retired-reason: folded") }));
    expect(r.rules.find((x) => x.id === "D13")!.fails.join("\n")).toMatch(/offers\/quote\.md .* was retired - a dream retires only the notes it absorbs/);
  });

  it("D2a: retiring changes only the lifecycle keys", async () => {
    const r = await sCheck(sAfter({ "notes/talk/c.md": retireTo(S_BEFORE["notes/talk/c.md"]!).replace("ran long", "ran very long") }));
    expect(failing(r)).toEqual(["D2a"]);
  });

  it("D16: a page past the read cap fails", async () => {
    const filler = "Filler sentence that repeats.[^c] ";
    const long = `${S_BODY}\n\n${filler.repeat(Math.ceil(DREAM_PAGE_MAX_CHARS / filler.length))}`;
    const r = await sCheck(sAfter({ "topics/talk.md": fm(S_PAGE, long) }));
    expect(failing(r)).toEqual(["D16"]);
  });

  it("D16 (v3.2.1): a page of about 9,000 characters, past the old 6,000 cap, passes", async () => {
    const filler = "Filler sentence that repeats.[^c] ";
    const page = fm(S_PAGE, `${S_BODY}\n\n${filler.repeat(Math.ceil(9000 / filler.length))}`);
    expect(page.length).toBeGreaterThan(9000);
    expect(page.length).toBeLessThan(DREAM_PAGE_MAX_CHARS);
    const r = await sCheck(sAfter({ "topics/talk.md": page }));
    expect(failing(r)).toEqual([]);
  });

  it("a git baseline that fails to load leaves no temp folder behind", async () => {
    // A relative link (bundle -> ../shared-bundle) dangles once git archive
    // copies it into a temp folder, so the baseline fails to load.
    const parent = await mkdtemp(path.join(tmpdir(), "dream-symlink-"));
    roots.push(parent);
    const root = path.join(parent, "brain");
    const shared = path.join(parent, "shared-bundle");
    await mkdir(root);
    for (const [k, v] of Object.entries(S_BEFORE)) {
      const p = path.join(shared, k);
      await mkdir(path.dirname(p), { recursive: true });
      await writeFile(p, v);
    }
    await writeFile(path.join(root, "animamesh.config.json"), JSON.stringify({ bundle: "bundle" }));
    symlinkSync("../shared-bundle", path.join(root, "bundle"));
    const git = (...a: string[]) => execFileSync("git", ["-C", root, ...a], { stdio: "pipe" });
    git("init", "-q");
    git("-c", "user.name=t", "-c", "user.email=t@example.org", "add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@example.org", "commit", "-q", "-m", "init");
    const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith("anima-mesh-baseline-")).length;
    const before = leftovers();
    const out: string[] = [];
    const code = await main(["okf", "dream", "check", "--instance", root], { log: (x) => out.push(x), error: (x) => out.push(x) });
    expect(code).not.toBe(0);
    expect(leftovers()).toBe(before);
  });

  it("refuses a folder that is neither a brain nor a bundle, and copies nothing", async () => {
    const root = await tree({ "src/x.ts": "export {};\n", "README.md": "# Not a brain\n" });
    const out: string[] = [];
    const before = readdirSync(tmpdir()).filter((n) => n.startsWith("anima-mesh-dream-")).length;
    expect(await main(["okf", "dream", "plan", "--instance", root], { log: (x) => out.push(x), error: (x) => out.push(x) })).toBe(2);
    expect(out.join("\n")).toMatch(/is not a brain or an OKF bundle/);
    expect(readdirSync(tmpdir()).filter((n) => n.startsWith("anima-mesh-dream-")).length).toBe(before);
  });

  it("--help prints the usage and writes nothing (no baseline, no plan)", async () => {
    const root = await tree(S_BEFORE);
    const out: string[] = [];
    const before = readdirSync(tmpdir()).filter((n) => n.startsWith("anima-mesh-dream-")).length;
    expect(await main(["okf", "dream", "plan", "--help", "--instance", root], { log: (x) => out.push(x), error: (x) => out.push(x) })).toBe(0);
    expect(out.join("\n")).toMatch(/okf dream plan \[--instance dir\]/);
    expect(readdirSync(tmpdir()).filter((n) => n.startsWith("anima-mesh-dream-")).length).toBe(before);
  });

  it("D13: a decision tagged working is still a decision; a note retired before the dream is history", async () => {
    const before = { ...S_BEFORE, "decisions/2026/2026-10-01-price.md": fm(["type: decision", "title: Price", "memory-layer: working", "date: 2026-10-01"], "We price by the day."), "notes/talk/old.md": fm(["type: reference", "memory-layer: working", "date: 2026-10-01", "status: deprecated", "x-animamesh-retired-reason: nothing to keep"], "Old.") };
    const pageWithDecision = fm([...S_PAGE, "  - { id: dec, resource: ../decisions/2026/2026-10-01-price.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-10-01 }"], `${S_BODY} We price by the day.[^dec]`);
    const r1 = dreamCheck(
      await loadBundle(await tree(before)),
      await loadBundle(await tree({ ...sAfter({ "topics/talk.md": pageWithDecision }), "decisions/2026/2026-10-01-price.md": before["decisions/2026/2026-10-01-price.md"]!.replace("memory-layer: working", "memory-layer: working\nstatus: deprecated\nsuperseded_by: ../../topics/talk.md"), "notes/talk/old.md": before["notes/talk/old.md"]! })),
    );
    expect(r1.rules.find((x) => x.id === "D13")!.fails.join("\n")).toMatch(/decisions\/2026\/2026-10-01-price\.md .* was retired/);
    const r2 = dreamCheck(await loadBundle(await tree(before)), await loadBundle(await tree({ ...sAfter(), "decisions/2026/2026-10-01-price.md": before["decisions/2026/2026-10-01-price.md"]!, "notes/talk/old.md": before["notes/talk/old.md"]!.replace("Old.", "Old, edited.") })));
    expect(r2.rules.find((x) => x.id === "D13")!.fails.join("\n")).toMatch(/notes\/talk\/old\.md was retired before this dream and is history/);
  });

  it("D17: the page keeps its notes' type, is semantic, and carries their latest as-of", async () => {
    expect(failing(await sCheck(sAfter()))).toEqual([]);
    const page = (from: string, to: string) => fm(S_PAGE.map((l) => (l === from ? to : l)), S_BODY);
    const typed = await sCheck(sAfter({ "topics/talk.md": page("type: reference", "type: proposal") }));
    expect(typed.rules.find((x) => x.id === "D17")!.fails.join("\n")).toMatch(/is `type: proposal`; the notes it absorbed are `reference`/);
    const dated = await sCheck(sAfter({ "topics/talk.md": page("date: 2026-11-03", "date: 2026-11-02") }));
    expect(dated.rules.find((x) => x.id === "D17")!.fails.join("\n")).toMatch(/latest as-of among the notes it absorbed is 2026-11-03/);
    const layered = await sCheck(sAfter({ "topics/talk.md": page("memory-layer: semantic", "memory-layer: working") }));
    expect(layered.rules.find((x) => x.id === "D17")!.fails.join("\n")).toMatch(/a dream page is `memory-layer: semantic`/);
  });

  it("D9: numbered footnotes resolve to numeric ids (`id: 1` is [^1])", async () => {
    const numbered = fm(S_PAGE.map((l) => l.replace("{ id: c,", "{ id: 3,")), S_BODY.replace("[^c]", "[^3]"));
    expect(failing(await sCheck(sAfter({ "topics/talk.md": numbered })))).toEqual([]);
  });

  it("D8 and D11 on a split: each original and history entry on at least one of the pages", async () => {
    const pageB = [
      "type: reference",
      "title: Venue",
      "memory-layer: semantic",
      "date: 2026-11-02",
      'generated: { by: claude-code/test, at: "2026-12-02T10:00:00Z" }',
      "sources:",
      "  - { id: b, resource: ../notes/talk/b.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-02 }",
      "  - { id: venue, resource: ../facts/venue.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: 2026-10-01T10:00:00Z }",
    ];
    const split = (raw: string) => raw.replace("memory-layer: working", "memory-layer: working\nstatus: deprecated\nx-animamesh-superseded-by: [../../topics/talk.md, ../../topics/venue.md]");
    const files = sAfter({
      "notes/talk/b.md": split(S_BEFORE["notes/talk/b.md"]!),
      "topics/talk.md": fm(S_PAGE.filter((l) => !l.includes("id: venue")), S_BODY.replace(" Hall B.[^venue]", "")),
      "topics/venue.md": fm(pageB, "Hall B.[^b][^venue]"),
    });
    expect(failing(await sCheck(files))).toEqual([]);
  });
});
