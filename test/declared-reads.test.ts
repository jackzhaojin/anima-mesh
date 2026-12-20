import { describe, it, expect, afterEach } from "vitest";
import { rm } from "node:fs/promises";
import { makeTree, concept } from "./helpers.js";
import { runAgent } from "../src/harness/run.js";
import { FakeProvider } from "../src/providers/fake.js";
import { agentFromConcept } from "../src/agents/concept.js";
import { parseConcept } from "../src/okf/frontmatter.js";
import { FsInstanceStore } from "../src/instance/store-fs.js";
import { focusRecordsSection, loadFocus } from "../src/harness/focus.js";
import { DECLARED_READ_MAX_CHARS } from "../src/okf/limits.js";
import { DREAM_PAGE_MAX_CHARS } from "../src/okf/dream.js";

/**
 * The issue #5 regression suite.
 *
 * An agent's role declared specific paths (a pipeline view, a CRM directory,
 * a drafts subdirectory of recurring working artifacts) as required reading
 * every run — in prose. On a no-tool harness the assembled context simply
 * lacked them: no placeholder, no signal, indistinguishable from the paths
 * not existing. The agent only detected the gap by cross-referencing its own
 * role text against what it was actually given.
 *
 * What must hold forever after: every path declared in `reads:` frontmatter
 * produces a visible section in the prompt — content, an explicit EMPTY
 * marker, or an explicit NOT AVAILABLE marker. "Nothing to report" and
 * "wasn't given the data" stay distinguishable facts.
 */

const roots: string[] = [];
afterEach(async () => {
  while (roots.length) await rm(roots.pop()!, { recursive: true, force: true });
});

async function makeInstance(
  agentFrontmatter: Record<string, unknown>,
  extraFiles: Record<string, string> = {},
  job = "Coordinate the mesh.",
) {
  const files: Record<string, string> = {
    "animamesh.config.json": JSON.stringify({ bundle: "bundle" }, null, 2),
    "bundle/index.md": concept("index", {}, "# Index\n"),
    "bundle/log.md": concept("log", {}, "# Log\n"),
    "bundle/constitution.md": concept("constitution", { immutable: true }, "# Constitution\n"),
    "bundle/agents/hub.md": concept(
      "agent",
      { name: "hub", title: "Hub", level: "L1", model: "test-model", harness: "fake", ...agentFrontmatter },
      job,
    ),
    ...extraFiles,
  };
  const root = await makeTree(files);
  roots.push(root);
  return root;
}

async function promptFor(root: string): Promise<string> {
  const provider = new FakeProvider();
  await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads" });
  return provider.calls[0]!.prompt;
}

describe("role-declared reads in the prompt (issue #5)", () => {
  it("inlines a declared bundle-relative file", async () => {
    const root = await makeInstance(
      { reads: ["ops/pipeline.md"] },
      { "bundle/ops/pipeline.md": "# Pipeline\n\n- row one: researched\n" },
    );
    const prompt = await promptFor(root);

    expect(prompt).toContain("## Role-declared context");
    expect(prompt).toContain("### ops/pipeline.md");
    expect(prompt).toContain("- row one: researched");
  });

  it("falls back to instance-root-relative paths — drafts live beside the bundle", async () => {
    const root = await makeInstance(
      { reads: ["drafts/prep/"] },
      { "drafts/prep/01-first.md": "pack one\n", "drafts/prep/02-second.md": "pack two\n" },
    );
    const prompt = await promptFor(root);

    expect(prompt).toContain("### drafts/prep/ (directory — 2 file(s))");
    expect(prompt).toContain("#### drafts/prep/01-first.md");
    expect(prompt).toContain("pack one");
    expect(prompt).toContain("pack two");
  });

  it("inlines a declared directory recursively, subdirs included", async () => {
    const root = await makeInstance(
      { reads: ["crm/"] },
      {
        "bundle/crm/taxonomy.md": concept("fact", {}, "# Taxonomy\n"),
        "bundle/crm/people/jane.md": concept("fact", {}, "# Jane\n"),
        // Navigation files never take a record's slot.
        "bundle/crm/index.md": "# CRM\n",
        "bundle/crm/people/index.md": "# People\n",
      },
    );
    const prompt = await promptFor(root);

    expect(prompt).toContain("### crm/ (directory — 2 file(s))");
    expect(prompt).not.toContain("#### crm/index.md");
    expect(prompt).not.toContain("#### crm/people/index.md");
    expect(prompt).toContain("#### crm/people/jane.md");
    expect(prompt).toContain("#### crm/taxonomy.md");
  });

  it("marks a missing declared path NOT AVAILABLE — the exact issue #5 shape, no more silent omission", async () => {
    const root = await makeInstance({ reads: ["ops/pipeline.md", "crm/"] });
    const prompt = await promptFor(root);

    expect(prompt).toContain("### ops/pipeline.md — DECLARED IN YOUR ROLE BUT NOT AVAILABLE THIS RUN");
    expect(prompt).toContain("### crm/ — DECLARED IN YOUR ROLE BUT NOT AVAILABLE THIS RUN");
    // And the framing tells the agent what the marker means.
    expect(prompt).toContain('never let it read as "nothing to report"');
  });

  it("marks an empty file EMPTY rather than dropping it", async () => {
    const root = await makeInstance({ reads: ["ops/pipeline.md"] }, { "bundle/ops/pipeline.md": "" });
    const prompt = await promptFor(root);

    expect(prompt).toContain("### ops/pipeline.md");
    expect(prompt).toContain("(file exists and is EMPTY)");
  });

  it("announces declared reads in the capability contract", async () => {
    const withReads = await makeInstance(
      { reads: ["ops/pipeline.md"] },
      { "bundle/ops/pipeline.md": "# Pipeline\n" },
    );
    expect(await promptFor(withReads)).toContain("**Declared reads: 1 path(s)**");

    const without = await makeInstance({});
    const prompt = await promptFor(without);
    expect(prompt).not.toContain("**Declared reads:");
    expect(prompt).not.toContain("## Role-declared context");
  });

  it("jails escaping paths instead of reading them", async () => {
    const root = await makeInstance({ reads: ["../secrets.md", "/etc/passwd"] });
    const prompt = await promptFor(root);

    expect(prompt).toContain("### ../secrets.md — INVALID PATH");
    expect(prompt).toContain("### /etc/passwd — INVALID PATH");
  });

  it("caps a large directory OUT LOUD — dropped files are named, never silently truncated", async () => {
    const files: Record<string, string> = {};
    for (let i = 1; i <= 23; i++) {
      files[`bundle/crm/rec-${String(i).padStart(2, "0")}.md`] = `record ${i}\n`;
    }
    const root = await makeInstance({ reads: ["crm/"] }, files);
    const prompt = await promptFor(root);

    expect(prompt).toContain("### crm/ (directory — 23 file(s))");
    expect(prompt).toContain("#### crm/rec-20.md");
    expect(prompt).not.toContain("#### crm/rec-21.md");
    expect(prompt).toContain("(3 more file(s) NOT inlined: rec-21.md, rec-22.md, rec-23.md)");
    expect(prompt).toContain('bundle: ["crm/rec-21.md","crm/rec-22.md","crm/rec-23.md"]');
    expect(prompt).toContain("even without native file tools");
  });

  // Issue #19: a role read a folder of several record types plus one of its
  // files by name. The cap cut the last subfolder in path order, which held
  // the records the role's duty needed, and the notice named as left out a
  // file that was shown a few lines above it.
  describe("a file or subfolder with its own entry (issue #19)", () => {
    const shape = () => {
      const files: Record<string, string> = { "bundle/crm/taxonomy.md": "TAXONOMY-BODY\n" };
      const add = (folder: string, count: number) => {
        for (let i = 1; i <= count; i++) files[`bundle/crm/${folder}/r${String(i).padStart(2, "0")}.md`] = `BODY-${folder}-${i};\n`;
      };
      add("engagements", 6);
      add("interactions", 5);
      add("orgs", 5);
      add("people", 9);
      return files;
    };
    const count = (text: string, needle: string) => text.split(needle).length - 1;

    it("is shown once, takes no slot in the folder above, and is never named as left out", async () => {
      const prompt = await promptFor(await makeInstance({ reads: ["crm/taxonomy.md", "crm/"] }, shape()));
      expect(count(prompt, "TAXONOMY-BODY")).toBe(1);
      expect(prompt).toContain("### crm/ (directory — 26 file(s); 1 under their own `reads:` entry)");
      expect(prompt).toContain("(1 file(s) have their own `reads:` entry and are shown or named there, not here: taxonomy.md)");
      // 25 files share 20 slots: what is left out is real, and named exactly.
      expect(prompt).toContain("(5 more file(s) NOT inlined: people/r05.md, people/r06.md, people/r07.md, people/r08.md, people/r09.md)");
      expect(prompt).toContain('bundle: ["crm/people/r05.md","crm/people/r06.md","crm/people/r07.md","crm/people/r08.md"]');
      expect(prompt).not.toMatch(/NOT inlined:[^\n]*taxonomy\.md/);
      // and the notice says how the concept changes what is cut
      expect(prompt).toContain("(for example `crm/people/`) is read under that entry, a folder with 20 slots of its own, and takes none here");
    });

    it.each([
      ["before the folder", ["crm/taxonomy.md", "crm/people/", "crm/"]],
      ["after the folder", ["crm/", "crm/people/", "crm/taxonomy.md"]],
    ])("a subfolder declared %s is read whole, and the rest of the folder then fits", async (_label, reads) => {
      const prompt = await promptFor(await makeInstance({ reads }, shape()));
      expect(prompt).toContain("### crm/people/ (directory — 9 file(s))");
      expect(prompt).toContain("; 10 under their own `reads:` entry)");
      expect(prompt).toMatch(/shown or named there, not here: (taxonomy\.md, people\/ \(9\)|people\/ \(9\), taxonomy\.md)\)/);
      expect(prompt).not.toContain("NOT inlined");
      for (const [folder, n] of [["engagements", 6], ["interactions", 5], ["orgs", 5], ["people", 9]] as const) {
        for (let i = 1; i <= n; i++) expect(count(prompt, `BODY-${folder}-${i};`)).toBe(1);
      }
      expect(count(prompt, "TAXONOMY-BODY")).toBe(1);
    });

    it("an entry below an entry: each folder shows only what no entry under it reads", async () => {
      const files: Record<string, string> = {};
      for (const f of ["a/x.md", "a/b/y.md", "a/b/c/z.md"]) files[`bundle/${f}`] = `BODY-${f};\n`;
      const prompt = await promptFor(await makeInstance({ reads: ["a/", "a/b/", "a/b/c/"] }, files));
      for (const f of ["a/x.md", "a/b/y.md", "a/b/c/z.md"]) expect(count(prompt, `BODY-${f};`)).toBe(1);
      expect(prompt).toContain("### a/ (directory — 3 file(s); 2 under their own `reads:` entry)");
      expect(prompt).toContain("### a/b/ (directory — 2 file(s); 1 under their own `reads:` entry)");
      expect(prompt).toContain("### a/b/c/ (directory — 1 file(s))");
    });

    it("a subfolder too big for its own entry is cut there, and nothing says it is read whole", async () => {
      const files: Record<string, string> = { "bundle/crm/orgs/o1.md": "ORG\n" };
      for (let i = 1; i <= 25; i++) files[`bundle/crm/people/p${String(i).padStart(2, "0")}.md`] = `PERSON-${i};\n`;
      const prompt = await promptFor(await makeInstance({ reads: ["crm/", "crm/people/"] }, files));
      expect(prompt).toContain("### crm/ (directory — 26 file(s); 25 under their own `reads:` entry)");
      expect(prompt).toContain("(25 file(s) have their own `reads:` entry and are shown or named there, not here: people/ (25))");
      expect(prompt).toContain("### crm/people/ (directory — 25 file(s))");
      expect(prompt).toContain("(5 more file(s) NOT inlined: p21.md, p22.md, p23.md, p24.md, p25.md)");
      expect(count(prompt, "PERSON-20;")).toBe(1);
      expect(count(prompt, "PERSON-21;")).toBe(0);
      expect(prompt).not.toMatch(/read whole/);
    });

    it("a folder whose every file has an entry of its own still gets its section, and a draft folder works the same", async () => {
      const prompt = await promptFor(
        await makeInstance({ reads: ["drafts/prep/one.md", "drafts/prep/"] }, { "drafts/prep/one.md": "DRAFT-ONE\n" }),
      );
      expect(count(prompt, "DRAFT-ONE")).toBe(1);
      expect(prompt).toContain("### drafts/prep/ (directory — 1 file(s); 1 under their own `reads:` entry)");
    });
  });

  it("clips an oversized file with a visible truncation note", async () => {
    const root = await makeInstance(
      { reads: ["ops/pipeline.md"] },
      { "bundle/ops/pipeline.md": "x".repeat(DECLARED_READ_MAX_CHARS + 3000) },
    );
    const prompt = await promptFor(root);

    expect(prompt).toContain("…(truncated by the harness)");
    expect(prompt).toContain("x".repeat(DECLARED_READ_MAX_CHARS));
    expect(prompt).not.toContain("x".repeat(DECLARED_READ_MAX_CHARS + 1));
  });

  it("inlines a 9,000-character file whole (v3.2.1: the cut moved from 6,000 to 12,000)", async () => {
    expect(DECLARED_READ_MAX_CHARS).toBe(12_000);
    // a dream page may hold exactly what a declared read inlines, never more
    expect(DREAM_PAGE_MAX_CHARS).toBe(DECLARED_READ_MAX_CHARS);
    const root = await makeInstance(
      { reads: ["ops/pipeline.md"] },
      { "bundle/ops/pipeline.md": "y".repeat(9000) },
    );
    const prompt = await promptFor(root);

    expect(prompt).toContain("y".repeat(9000));
    expect(prompt).not.toContain("…(truncated by the harness)");
  });
});

describe("FsInstanceStore.listFiles", () => {
  it("lists markdown recursively as dir-relative POSIX paths, sorted; absent dir is empty", async () => {
    const root = await makeTree({
      "crm/taxonomy.md": "t",
      "crm/people/jane.md": "j",
      "crm/notes.txt": "not markdown",
      "animamesh.config.json": JSON.stringify({ bundle: "." }),
      "index.md": concept("index", {}, "# Index\n"),
      "log.md": concept("log", {}, "# Log\n"),
    });
    roots.push(root);
    const store = new FsInstanceStore(root);
    expect(await store.listFiles("crm")).toEqual(["people/jane.md", "taxonomy.md"]);
    expect(await store.listFiles("nope")).toEqual([]);
  });
});

describe("agent concept — the `reads:` declaration", () => {
  const parse = (fm: Record<string, unknown>) => {
    const raw = concept("agent", { name: "h", level: "L1", model: "m", harness: "fake", ...fm }, "job");
    const parsed = parseConcept(raw)!;
    return agentFromConcept({
      path: "agents/h.md",
      relPath: "agents/h.md",
      frontmatter: parsed.frontmatter,
      body: parsed.body,
      missingFrontmatter: false,
    });
  };

  it("defaults to none — declared reads are opt-in", () => {
    expect(parse({}).reads).toEqual([]);
  });

  it("reads a string array, trimming entries", () => {
    expect(parse({ reads: ["ops/pipeline.md", " crm/ "] }).reads).toEqual(["ops/pipeline.md", "crm/"]);
  });

  it("drops nonsense rather than guessing", () => {
    expect(parse({ reads: "ops/pipeline.md" }).reads).toEqual([]);
    expect(parse({ reads: [42, "", "  ", null, "ok.md"] }).reads).toEqual(["ok.md"]);
  });
});

describe("reads skip what a dream absorbed (v3.2, 02 R23)", () => {
  const note = (to: string) => concept("reference", { "memory-layer": "working", status: "deprecated", superseded_by: to }, "Old working note text.");
  const page = concept("reference", { "memory-layer": "semantic", title: "Pricing" }, "# Pricing\n\nThe dreamed page text.");

  it("shows the successor in place of an absorbed file", async () => {
    const root = await makeInstance(
      { reads: ["notes/call.md"] },
      { "bundle/notes/call.md": note("../topics/pricing.md"), "bundle/topics/pricing.md": page },
    );
    const prompt = await promptFor(root);
    expect(prompt).toContain("### notes/call.md (absorbed into topics/pricing.md; showing topics/pricing.md)");
    expect(prompt).toContain("The dreamed page text.");
    expect(prompt).not.toContain("Old working note text.");
  });

  it("drops absorbed notes from a folder before the cap, adds their successor, and names what it skipped", async () => {
    const files: Record<string, string> = { "bundle/topics/pricing.md": page };
    for (let i = 0; i < 25; i++) files[`bundle/notes/n${String(i).padStart(2, "0")}.md`] = i < 6 ? note("../topics/pricing.md") : concept("reference", { "memory-layer": "working" }, `Live note ${i}.`);
    const root = await makeInstance({ reads: ["notes/"] }, files);
    const prompt = await promptFor(root);
    expect(prompt).toContain("### notes/ (directory — 25 file(s))");
    expect(prompt).not.toContain("Old working note text.");
    // 19 live notes fit the 20-file cap, so the successor takes the last slot.
    expect(prompt).toContain("#### topics/pricing.md (where notes absorbed from notes/ live now)");
    expect(prompt).toContain("(6 absorbed note(s) skipped - their successor is shown instead: n00.md, n01.md, n02.md, n03.md, n04.md, n05.md)");
    expect(prompt).toContain("Live note 24.");
  });

  it("never skips instance-root reads (drafts are not concepts)", async () => {
    const root = await makeInstance({ reads: ["drafts/x.md"] }, { "drafts/x.md": "---\nstatus: deprecated\nsuperseded_by: y.md\n---\n\nDraft text.\n" });
    expect(await promptFor(root)).toContain("Draft text.");
  });
});

describe("focus records follow successors (v3.2)", () => {
  it("shows the page a dream absorbed a Top-of-mind note into", async () => {
    const root = await makeTree({
      "animamesh.config.json": JSON.stringify({ bundle: "bundle" }),
      "bundle/ops/focus.md": concept("focus", { title: "Focus", date: "2026-12-01" }, "# Focus\n\n## Top of mind\n- [Pricing call](../notes/call.md)\n"),
      "bundle/notes/call.md": concept("reference", { "memory-layer": "working", status: "deprecated", superseded_by: "../topics/pricing.md" }, "Old working note text."),
      "bundle/topics/pricing.md": concept("reference", { "memory-layer": "semantic" }, "The dreamed page text."),
    });
    roots.push(root);
    const store = new FsInstanceStore(root);
    const config = { bundle: "bundle" } as Parameters<typeof loadFocus>[1];
    const focus = (await loadFocus(store, config))!;
    const section = await focusRecordsSection(store, config, focus);
    expect(section).toContain("#### notes/call.md (absorbed into topics/pricing.md; showing topics/pricing.md)");
    expect(section).toContain("The dreamed page text.");
    expect(section).not.toContain("Old working note text.");
  });
});

describe("a read-request for a retired note names where its knowledge lives (v3.2)", () => {
  it("resolves superseded_by from the note's own folder to a bundle path", async () => {
    const { retiredNote } = await import("../src/harness/read-requests.js");
    const note = (lines: string[]) => `---\n${lines.join("\n")}\n---\n\nBody.\n`;
    expect(retiredNote("work/old.md", note(["type: reference", "status: deprecated", "superseded_by: new.md"]))).toMatch(/`work\/new\.md`/);
    expect(retiredNote("notes/talk/a.md", note(["type: reference", "status: deprecated", "x-animamesh-superseded-by: [../../topics/x.md, /topics/y.md]"]))).toMatch(/`topics\/x\.md`, `topics\/y\.md`/);
    expect(retiredNote("notes/a.md", note(["type: reference", "status: deprecated", "x-animamesh-retired-reason: nothing to keep"]))).toMatch(/no successor/);
    expect(retiredNote("notes/a.md", note(["type: reference"]))).toBeNull();
  });
});

