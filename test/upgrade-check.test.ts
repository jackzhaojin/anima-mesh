import { describe, it, expect, afterEach } from "vitest";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { checkUpgrade } from "../src/okf/upgrade-check.js";
import { checkConformance } from "../src/okf/conformance.js";
import { migrateBundle } from "../src/okf/migrate.js";
import { knowledgeTrustSection } from "../src/harness/run-core.js";
import { makeTree, cleanup, minimalAnimaMeshFiles } from "./helpers.js";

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
const hasGit = spawnSync("git", ["--version"]).status === 0;
const V2_INDEX = '---\nokf_version: "0.2"\n---\n\n# I\n';

async function run(beforeFiles: Record<string, string>, afterFiles: Record<string, string>) {
  const before = await loadBundle(await tree(beforeFiles));
  const after = await loadBundle(await tree(afterFiles));
  const files = new Map(Object.entries(afterFiles));
  return checkUpgrade(before, after, { migrate: migrateBundle(files), conformance: checkConformance(after, "animamesh") });
}
const status = (checks: Awaited<ReturnType<typeof run>>) => Object.fromEntries(checks.map((c) => [c.id, c.status]));

describe("okf upgrade-check (v3.0.1)", () => {
  const fact = fm([
    "type: fact",
    "date: 2026-07-01",
    'generated: { by: a/b, at: "2026-07-02T00:00:00Z" }',
    'verified: { by: human:ada, at: "2026-07-01T00:00:00Z" }',
    "sources: [{ id: s, resource: facts/b.md }]",
  ]);
  const base: Record<string, string> = { ...minimalAnimaMeshFiles(), "index.md": V2_INDEX, "facts/a.md": fact, "facts/b.md": fm(["type: fact", "date: 2026-07-01"]) };

  it("passes a clean upgrade and surfaces the v0.3 tier drop as a judgment", async () => {
    const after = { ...base, "index.md": '---\nokf_version: "0.3"\n---\n\n# I\n', "facts/a.md": fact.replace("resource: facts/b.md", "resource: /facts/b.md") };
    const checks = await run(base, after);
    expect(status(checks)).toMatchObject({ U1: "pass", U2: "pass", U3: "pass", U4: "pass", U5: "pass", U6: "pass", U7: "warn", U8: "pass", U9: "pass" });
    expect(checks.find((c) => c.id === "U7")!.details.join()).toMatch(/facts\/a\.md: human-reviewed -> unverified/);
  });

  it("fails the things the runbook forbids: a frozen file edited, a concept lost, a replacement that does not resolve", async () => {
    const v3 = '---\nokf_version: "0.3"\n---\n\n# I\n';
    const fixed = fact.replace("resource: facts/b.md", "resource: /facts/b.md");
    const edited = await run(base, {
      ...base,
      "index.md": v3,
      "facts/a.md": fixed,
      "constitution.md": base["constitution.md"]!.replace("# Constitution", "# Constitution, edited"),
      "facts/b.md": fm(["type: fact", "status: deprecated", "superseded_by: /facts/nowhere.md"]),
    });
    expect(status(edited)).toMatchObject({ U8: "fail", U9: "fail" });
    const { "facts/b.md": _gone, ...withoutB } = base;
    const lost = await run(base, { ...withoutB, "index.md": v3, "facts/a.md": fixed });
    expect(status(lost).U4).toBe("fail");
  });

  it("catches generated.at moved by a trivial edit and a check rewritten to restore a tier", async () => {
    const moved = fact
      .replace("resource: facts/b.md", "resource: /facts/b.md")
      .replace('at: "2026-07-02T00:00:00Z"', 'at: "2026-12-06T00:00:00Z"');
    const s1 = status(await run(base, { ...base, "index.md": '---\nokf_version: "0.3"\n---\n\n# I\n', "facts/a.md": moved }));
    expect(s1.U6).toBe("fail");
    const forged = fact.replace('verified: { by: human:ada, at: "2026-07-01T00:00:00Z" }', 'verified: { by: human:ada, at: "2026-07-03T00:00:00Z" }');
    const s2 = status(await run(base, { ...base, "index.md": '---\nokf_version: "0.3"\n---\n\n# I\n', "facts/a.md": forged }));
    expect(s2.U5).toBe("fail");
  });

  it("closes the forgeries an unattended run could hide", async () => {
    const v3 = '---\nokf_version: "0.3"\n---\n\n# I\n';
    const up = (files: Record<string, string>) => run(base, { ...base, "index.md": v3, ...files });
    const fixed = fact.replace("resource: facts/b.md", "resource: /facts/b.md");
    // generated.at moved backward (plus a whitespace change) makes the old check current again
    const back = fixed.replace('at: "2026-07-02T00:00:00Z"', 'at: "2026-06-01T00:00:00Z"').replace("Body.", "Body. ");
    expect(status(await up({ "facts/a.md": back })).U6).toBe("fail");
    // generated removed entirely
    const removed = fixed.replace('generated: { by: a/b, at: "2026-07-02T00:00:00Z" }\n', "").replace("Body.", "Body. More.");
    expect(status(await up({ "facts/a.md": removed })).U6).toBe("fail");
    // content rewritten without moving generated: a judgment, surfaced
    const silent = await up({ "facts/a.md": fixed.replace("Body.", "Body. A new claim.") });
    expect(status(silent).U6).toBe("warn");
    // a new verification is always listed
    const added = await up({ "facts/a.md": fixed.replace("verified: {", 'verified:\n  - { by: human:ada, at: "2026-12-06T00:00:00Z" }\n  - {') });
    expect(added.find((c) => c.id === "U5")!.details.join()).toMatch(/new verification/);
    // a new concept carrying verification is listed
    const moved = await up({ "facts/a.md": fixed, "facts/copy.md": fm(["type: fact", 'verified: { by: a/b, at: "2026-07-01T00:00:00Z" }']) });
    expect(moved.find((c) => c.id === "U5")!.details.join()).toMatch(/new concept that carries verification/);
    // key order is not a change
    const reordered = fixed.replace('verified: { by: human:ada, at: "2026-07-01T00:00:00Z" }', 'verified: { at: "2026-07-01T00:00:00Z", by: human:ada }');
    expect(status(await up({ "facts/a.md": reordered })).U5).toBe("pass");
    // a baseline that is already upgraded proves nothing
    const after = { ...base, "index.md": v3, "facts/a.md": fixed };
    expect(status(await run(after, after)).U0).toBe("fail");
  });

  // A machine without git (a brain in a synced folder) still runs `pnpm verify`.
  it.skipIf(!hasGit)("the CLI reads the baseline from git and leaves the working tree alone", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "animamesh-upgrade-"));
    roots.push(root);
    const git = (...a: string[]) => execFileSync("git", ["-C", root, ...a], { stdio: "pipe" });
    await writeFile(path.join(root, "animamesh.config.json"), JSON.stringify({ bundle: "bundle" }));
    const files = { ...base };
    for (const [rel, text] of Object.entries(files)) {
      await (await import("node:fs/promises")).mkdir(path.dirname(path.join(root, "bundle", rel)), { recursive: true });
      await writeFile(path.join(root, "bundle", rel), text);
    }
    git("init", "-q");
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "base");
    const out: string[] = [];
    const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
    // Before any upgrade: the version and migrate gates fail.
    expect(await main(["okf", "upgrade-check", "--since", "HEAD", "--instance", root], io)).toBe(1);
    expect(out.join("\n")).toMatch(/FAIL U1/);
    expect(await main(["okf", "migrate", root, "--write"], { log: () => {}, error: () => {} })).toBe(0);
    out.length = 0;
    expect(await main(["okf", "upgrade-check", "--since", "HEAD", "--instance", root], io)).toBe(0);
    expect(out.join("\n")).toMatch(/PASS with \d+ check\(s\) to review/);
    expect(execFileSync("git", ["-C", root, "status", "--short"]).toString()).toMatch(/bundle\//);
    // --since takes a commit, never an option
    expect(await main(["okf", "upgrade-check", "--since", "-o/tmp/x", "--instance", root], io)).toBe(2);
    expect(await main(["okf", "upgrade-check", "--since", "no-such-rev", "--instance", root], io)).toBe(2);
  });

  it("the CLI compares a brain without git with a copy taken before the upgrade (v3.0.2)", async () => {
    const { mkdir, cp, readdir } = await import("node:fs/promises");
    const parent = await mkdtemp(path.join(tmpdir(), "animamesh-synced-"));
    roots.push(parent);
    // A synced folder, spaces and all; git must not find a repository above it.
    const ceiling = process.env.GIT_CEILING_DIRECTORIES;
    process.env.GIT_CEILING_DIRECTORIES = path.dirname(parent);
    try {
      const drive = path.join(parent, "OneDrive - Acme");
      const root = path.join(drive, "my brain");
      const copy = path.join(drive, "my brain - before upgrade");
      await mkdir(path.join(root, "bundle"), { recursive: true });
      await writeFile(path.join(root, "animamesh.config.json"), JSON.stringify({ bundle: "bundle" }));
      for (const [rel, text] of Object.entries(base)) {
        await mkdir(path.dirname(path.join(root, "bundle", rel)), { recursive: true });
        await writeFile(path.join(root, "bundle", rel), text);
      }
      await cp(root, copy, { recursive: true });
      const out: string[] = [];
      const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
      const quiet = { log: () => {}, error: () => {} };
      // --since needs git; the error points at --baseline.
      expect(await main(["okf", "upgrade-check", "--since", "HEAD", "--instance", root], io)).toBe(2);
      expect(out.join("\n")).toMatch(/--baseline <folder>/);
      // The live brain, a folder inside it, or one around it is no baseline.
      for (const bad of [root, path.join(root, "bundle"), drive]) {
        out.length = 0;
        expect(await main(["okf", "upgrade-check", "--baseline", bad, "--instance", root], io)).toBe(2);
        expect(out.join("\n")).toMatch(/the brain itself/);
      }
      expect(await main(["okf", "upgrade-check", "--since", "HEAD", "--baseline", copy, "--instance", root], quiet)).toBe(2);
      expect(await main(["okf", "upgrade-check", "--baseline", path.join(parent, "nowhere"), "--instance", root], quiet)).toBe(2);
      // Before the upgrade the version and migrate gates fail.
      out.length = 0;
      expect(await main(["okf", "upgrade-check", "--baseline", copy, "--instance", root], io)).toBe(1);
      expect(out.join("\n")).toMatch(/FAIL U1/);
      expect(await main(["okf", "migrate", root, "--write"], quiet)).toBe(0);
      // migrate writes atomically: no temp file is left for a sync client to upload.
      const names = (await readdir(path.join(root, "bundle"), { recursive: true })).map(String);
      expect(names.filter((n) => n.endsWith(".tmp"))).toEqual([]);
      expect(await readFile(path.join(root, "bundle", "index.md"), "utf8")).toMatch(/okf_version: "0\.3"/);
      out.length = 0;
      expect(await main(["okf", "upgrade-check", "--baseline", copy, "--instance", root], io)).toBe(0);
      expect(out.join("\n")).toMatch(/^upgrade-check against the copy in /);
      expect(out.join("\n")).toMatch(/PASS with \d+ check\(s\) to review/);
      // A copy of the bundle alone works too.
      expect(await main(["okf", "upgrade-check", "--baseline", path.join(copy, "bundle"), "--instance", root], quiet)).toBe(0);
      // A copy taken after the upgrade proves nothing.
      const late = path.join(drive, "my brain - after upgrade");
      await cp(root, late, { recursive: true });
      out.length = 0;
      expect(await main(["okf", "upgrade-check", "--baseline", late, "--instance", root], io)).toBe(1);
      expect(out.join("\n")).toMatch(/FAIL U0[\s\S]*the copy of the brain, from before the upgrade/);
    } finally {
      if (ceiling === undefined) delete process.env.GIT_CEILING_DIRECTORIES;
      else process.env.GIT_CEILING_DIRECTORIES = ceiling;
    }
  });
});

describe("anima-mesh prompt (v3.0.1)", () => {
  it("renders an agent's prompt offline and writes nothing", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "animamesh-prompt-"));
    roots.push(root);
    const answers = path.join(root, "answers.json");
    await writeFile(answers, JSON.stringify({ orgName: "Prompt Org", principalName: "Pat", personaName: "Vesper", agents: ["chief-of-staff"] }));
    const dir = path.join(root, "brain");
    expect(await main(["init", dir, "--answers", answers], { log: () => {}, error: () => {} })).toBe(0);
    const ledgerBefore = await readFile(path.join(dir, "ledger/actions.jsonl"), "utf8").catch(() => "");
    const out: string[] = [];
    const code = await main(["prompt", "chief-of-staff", "--instance", dir], { log: (s) => out.push(s), error: (s) => out.push(s) });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("## Operating rules");
    expect(out.join("\n")).toContain("x-animamesh-role");
    expect(await readFile(path.join(dir, "ledger/actions.jsonl"), "utf8").catch(() => "")).toBe(ledgerBefore);
  });
});

describe("Knowledge trust: replaced and absorbed concepts collapse (v3.2, 02 R23)", () => {
  it("lists only deprecated concepts with no live successor, and counts the rest in one line", async () => {
    const bundle = await loadBundle(
      await tree({
        ...minimalAnimaMeshFiles(),
        "work/old.md": fm(["type: fact", "date: 2026-07-01", "status: deprecated", "superseded_by: new.md"]),
        "work/new.md": fm(["type: fact", "date: 2026-07-02"]),
        "notes/a.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "x-animamesh-superseded-by: [../work/new.md]"]),
        "work/gone.md": fm(["type: fact", "date: 2026-07-01", "status: deprecated", "superseded_by: nowhere.md"]),
        "work/retired.md": fm(["type: fact", "date: 2026-07-01", "status: deprecated"]),
      }),
    );
    const section = knowledgeTrustSection(bundle, new Date())!;
    expect(section).toContain("- 2 absorbed or replaced; read the replacement");
    expect(section).not.toContain("work/old.md");
    expect(section).toContain("work/gone.md -> replaced by nowhere.md (does not resolve)");
    expect(section).toContain("- work/retired.md");
  });
});

describe("okf upgrade-check 3.2 mode (02, R2)", () => {
  const V3_INDEX = '---\nokf_version: "0.3"\n---\n\n# I\n';
  const v31 = (): Record<string, string> => ({
    ...minimalAnimaMeshFiles(),
    "index.md": V3_INDEX,
    "facts/2026-10-05-rate.md": fm(["type: fact", "title: Rate", 'generated: { by: a/b, at: "2026-10-05T09:00:00Z" }', 'verified: { by: human:ada, at: "2026-10-06T09:00:00Z" }']),
    "work/quote.md": fm([
      "type: proposal",
      "title: Quote",
      'generated: { by: human:ada, at: "2026-11-01T10:00:00Z" }',
      'verified: { by: human:ada, at: "2026-11-02T10:00:00Z" }',
      "sources: [{ id: r, resource: ../facts/2026-10-05-rate.md, x-animamesh-role: evidence }]",
    ]),
  });
  async function run32(beforeFiles: Record<string, string>, afterFiles: Record<string, string>) {
    const before = await loadBundle(await tree(beforeFiles));
    const after = await loadBundle(await tree(afterFiles));
    const files = new Map(Object.entries(afterFiles));
    return checkUpgrade(before, after, {
      migrate: migrateBundle(files),
      migrate32: migrateBundle(files, [], { to: "3.2" }),
      conformance: checkConformance(after, "animamesh"),
    });
  }
  const migrated = (files: Record<string, string>) => ({ ...files, ...Object.fromEntries(migrateBundle(new Map(Object.entries(files)), [], { to: "3.2" }).files) });

  it("a v3.1 brain migrated to 3.2 passes U0 to U11 with no FAIL and loses no verification", async () => {
    const before = v31();
    const after = migrated(before);
    expect(after["index.md"]).toContain('x-animamesh-okf-profile: "3.2"');
    const checks = await run32(before, after);
    expect(checks.filter((c) => c.status === "fail").map((c) => `${c.id} ${c.details.join()}`)).toEqual([]);
    expect(status(checks)).toMatchObject({ U0: "pass", U1: "pass", U2: "pass", U5: "pass", U6: "pass", U7: "pass" });
  });

  it("fails U0 on a baseline that already carries the marker, and names a held marker", async () => {
    const after = migrated(v31());
    const same = await run32(after, after);
    expect(same.find((c) => c.id === "U0")!.details.join()).toMatch(/already carries the 3.2 marker/);
    const held = { ...v31(), "facts/vague.md": fm(["type: fact", "title: Vague"]) };
    const heldAfter = migrated(held);
    expect(heldAfter["index.md"]).not.toContain("x-animamesh-okf-profile");
    const checks = await run32(held, heldAfter);
    expect(checks.find((c) => c.id === "U0")!.details.join()).toMatch(/the 3.2 marker is held: migrate listed 1 leftover\(s\); fix them and rerun `okf migrate --to 3.2 --write`/);
    expect(checks.find((c) => c.id === "U1")!.status).toBe("fail");
  });

  it("U5 accepts a fact edited in place with its old as-of in a new history entry, warns on a bare date move, fails a lost entry", async () => {
    const base = migrated(v31());
    const edited = {
      ...base,
      "facts/2026-10-05-rate.md": base["facts/2026-10-05-rate.md"]!.replace(
        "date: 2026-10-05\nx-animamesh-date-inferred: true",
        'date: 2026-12-01\nx-animamesh-history:\n  - { as_of: 2026-10-05, was: "Rate 140 per hour" }',
      ),
    };
    const ok = await run32(base, edited);
    expect(ok.find((c) => c.id === "U5")!.details.join()).not.toMatch(/`date` changed/);
    const bare = { ...base, "facts/2026-10-05-rate.md": base["facts/2026-10-05-rate.md"]!.replace("date: 2026-10-05", "date: 2026-12-01") };
    expect((await run32(base, bare)).find((c) => c.id === "U5")!.details.join()).toMatch(/`date` changed/);
    const lost = { ...edited, "facts/2026-10-05-rate.md": edited["facts/2026-10-05-rate.md"]!.replace(/x-animamesh-history:\n.*\n/, "") };
    expect((await run32(edited, lost)).find((c) => c.id === "U5")!.status).toBe("fail");
  });

  it("confirming an inferred date (deleting the flag) is not a content change", async () => {
    const base = migrated(v31());
    const confirmed = { ...base, "facts/2026-10-05-rate.md": base["facts/2026-10-05-rate.md"]!.replace("x-animamesh-date-inferred: true\n", "") };
    const checks = await run32(base, confirmed);
    expect(checks.find((c) => c.id === "U6")!.status).toBe("pass");
    expect(checks.find((c) => c.id === "U5")!.details.join()).not.toMatch(/`date` changed/);
  });

  it("correcting a wrongly inferred date is content: a new `generated` may record it", async () => {
    const base = migrated(v31());
    const rate = base["facts/2026-10-05-rate.md"]!;
    const corrected = {
      ...base,
      "facts/2026-10-05-rate.md": rate
        .replace("date: 2026-10-05\nx-animamesh-date-inferred: true\n", "date: 2026-09-01\n")
        .replace(/generated: .*\n/, 'generated: { by: human:ada, at: "2026-12-12T09:00:00Z" }\n'),
    };
    expect(corrected["facts/2026-10-05-rate.md"]).toContain("2026-12-12T09:00:00Z");
    const checks = await run32(base, corrected);
    expect(checks.find((c) => c.id === "U6")!.status).not.toBe("fail");
    // the same correction without a new `generated` is a content change nobody recorded
    const silent = { ...base, "facts/2026-10-05-rate.md": rate.replace("date: 2026-10-05\nx-animamesh-date-inferred: true\n", "date: 2026-09-01\n") };
    expect((await run32(base, silent)).find((c) => c.id === "U6")!.details.join()).toMatch(/content changed but `generated` did not/);
  });

  it("U9 resolves the list form of successors; a prune with a reason is not a warning", async () => {
    const base = migrated(v31());
    const after = {
      ...base,
      "notes/a.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "x-animamesh-superseded-by: [../work/quote.md, ../work/gone.md]"]),
    };
    const before = { ...base, "notes/a.md": fm(["type: reference", "memory-layer: working"]) };
    const checks = await run32(before, after);
    expect(checks.find((c) => c.id === "U9")!.details.join()).toMatch(/successor \.\.\/work\/gone\.md does not resolve/);
    const pruned = { ...base, "notes/a.md": fm(["type: reference", "memory-layer: working", "status: deprecated", "x-animamesh-retired-reason: a duplicate"]) };
    expect((await run32(before, pruned)).find((c) => c.id === "U9")!.status).toBe("pass");
  });
});
