import { describe, it, expect, afterEach } from "vitest";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { dreamPlan, formatDreamPlan } from "../src/okf/dream.js";
import { folderDate, settleDaysOf, type TopicTiming } from "../src/okf/dream-timing.js";
import { dreamReadyLines } from "../src/harness/run-core.js";
import { runAgent } from "../src/harness/run.js";
import { FakeProvider } from "../src/providers/fake.js";
import type { InstanceConfig } from "../src/instance/config-core.js";
import { makeTree, cleanup, concept } from "./helpers.js";

/**
 * v3.2.2, when to dream (docs/dreaming.md "When to dream"): a dream page is
 * final, so a topic dreams once, after it settles. `okf dream plan` labels
 * each folder recent, finished, old or undated, from dates and links; the
 * skill decides; the hub hears about finished topics on the first beat of
 * the month.
 */

const roots: string[] = [];
afterEach(async () => {
  while (roots.length) await cleanup(roots.pop()!);
});
async function tree(files: Record<string, string>): Promise<string> {
  const root = await makeTree(files);
  roots.push(root);
  return root;
}
const fm = (lines: string[], body = "A working note.") => `---\n${lines.join("\n")}\n---\n\n${body}\n`;
const note = (date?: string) => fm(["type: note", "memory-layer: working", ...(date ? [`date: ${date}`] : [])]);

const TODAY = "2026-12-13";
/** One folder per label, plus the links that open or fail to open a topic. */
const BUNDLE: Record<string, string> = {
  "index.md": '---\nokf_version: "0.3"\n---\n\n# Index\n',
  "log.md": "# Log\n",
  // finished: its newest note settled 103 days ago
  "notes/finished-talk/2026-08-20-a.md": note("2026-08-20"),
  "notes/finished-talk/2026-09-01-b.md": note("2026-09-01"),
  // recent: its folder's event was 8 days ago, later than its note's own date
  "events/2026-12-05-launch/prep.md": note("2026-11-20"),
  // recent: the event is still ahead
  "talks/2027-03-23-summit/prep.md": note("2026-11-01"),
  // old: settled over a year ago
  "archive/2025-06-01-retro/notes.md": note(),
  // undated: no date on the note or its folder, no generated.at
  "misc/loose/thoughts.md": note(),
  // finished by date, but focus links its folder: open, so recent
  "work/open-topic/2026-08-01-x.md": note(),
  // a past calendar row opens nothing; a future one does
  "work/calendar-past/2026-08-01-y.md": note(),
  "work/calendar-future/2026-08-01-z.md": note(),
  // an area's index in focus holds nothing below it open
  "work/index.md": "# Work\n",
  "ops/focus.md": fm(["type: ops"], "## Top of mind\n\n- [Open topic](../work/open-topic/)\n- [All work](../work/index.md)\n"),
  "ops/calendar.md": fm(
    ["type: ops"],
    "| When | What |\n|---|---|\n| 2026-10-01 | [past row](../work/calendar-past/2026-08-01-y.md) |\n| 2026-12-20 | `work/calendar-future/2026-08-01-z.md` |\n",
  ),
};

const byFolder = (topics: TopicTiming[]) => Object.fromEntries(topics.map((t) => [t.folder, t]));

describe("okf dream plan labels each topic by when it settled (v3.2.2)", () => {
  it("finished, recent by date, ahead, open, old and undated", async () => {
    const plan = dreamPlan(await loadBundle(await tree(BUNDLE)), { today: TODAY });
    const t = byFolder(plan.timing!.topics);
    expect(plan.timing!.settleDays).toBe(30);
    expect(t["notes/finished-talk/"]).toMatchObject({ age: "finished", settledOn: "2026-09-01", days: 103, notes: 2, openIn: [] });
    expect(t["events/2026-12-05-launch/"]).toMatchObject({ age: "recent", settledOn: "2026-12-05", days: 8, finishesOn: "2027-01-04" });
    expect(t["talks/2027-03-23-summit/"]).toMatchObject({ age: "recent", settledOn: "2027-03-23", finishesOn: "2027-04-22" });
    expect(t["talks/2027-03-23-summit/"]!.days).toBeLessThan(0);
    expect(t["archive/2025-06-01-retro/"]).toMatchObject({ age: "old", settledOn: "2025-06-01" });
    expect(t["misc/loose/"]).toMatchObject({ age: "undated", settledOn: null, days: null });
    expect(t["work/open-topic/"]).toMatchObject({ age: "recent", openIn: ["ops/focus.md"], finishesOn: null });
    expect(t["work/calendar-past/"]).toMatchObject({ age: "finished", openIn: [] });
    expect(t["work/calendar-future/"]).toMatchObject({ age: "recent", openIn: ["ops/calendar.md"] });
  });

  it("a brain's settleDays moves the line; the plan without a date has no labels", async () => {
    const b = await loadBundle(await tree(BUNDLE));
    expect(byFolder(dreamPlan(b, { today: TODAY, settleDays: 7 }).timing!.topics)["events/2026-12-05-launch/"]!.age).toBe("finished");
    expect(dreamPlan(b).timing).toBeUndefined();
    expect(settleDaysOf(undefined)).toEqual({ days: 30 });
    expect(settleDaysOf({ dream: { settleDays: 14 } })).toEqual({ days: 14 });
    for (const bad of [0, -3, 2.5, "30", 99999]) expect(settleDaysOf({ dream: { settleDays: bad } })).toMatchObject({ days: 30, problem: expect.stringMatching(/settleDays/) });
    expect(folderDate("a/2026-12-05-launch/sub/note.md")).toBe("2026-12-05");
    expect(folderDate("a/2026/2026-13-40-nope/note.md")).toBeNull();
  });

  it("prints each folder's label and the counts, and says a recent topic waits", async () => {
    const text = formatDreamPlan(dreamPlan(await loadBundle(await tree(BUNDLE)), { today: TODAY }));
    expect(text).toContain("notes/finished-talk/ (2 note(s), 6 words) - finished: settled 2026-09-01, 103 day(s) ago");
    expect(text).toContain("events/2026-12-05-launch/ (1 note(s), 3 words) - recent: settled 2026-12-05, 8 day(s) ago; finished on 2027-01-04");
    expect(text).toMatch(/talks\/2027-03-23-summit\/ .* - recent: settles 2027-03-23, \d+ day\(s\) ahead; finished on 2027-04-22/);
    expect(text).toContain("work/open-topic/ (1 note(s), 3 words) - recent: open in ops/focus.md");
    expect(text).toContain("misc/loose/ (1 note(s), 3 words) - undated: no date on its notes or its folder; your call");
    expect(text).toContain("When to dream (as of 2026-12-13; a topic is finished 30 days after it settles");
    expect(text).toContain("2 finished (3 note(s), 9 words), 1 old (1 note(s), 3 words), 4 recent (4 note(s), 12 words), 1 undated (1 note(s), 3 words).");
    expect(text).toContain("A recent topic waits");
  });

  it("the CLI reads today from --today and the brain's dream.settleDays, and refuses a bad date", async () => {
    const files: Record<string, string> = { "animamesh.config.json": JSON.stringify({ bundle: "bundle", dream: { settleDays: 7 } }) };
    for (const [k, v] of Object.entries(BUNDLE)) files[`bundle/${k}`] = v;
    const root = await tree(files);
    const dest = await mkdtemp(path.join(tmpdir(), "dream-timing-test-"));
    roots.push(dest);
    const out: string[] = [];
    const io = { log: (s: string) => out.push(s), error: (s: string) => out.push(s) };
    expect(await main(["okf", "dream", "plan", "--json", "--instance", root, "--today", TODAY, "--baseline-out", path.join(dest, "a")], io)).toBe(0);
    const j = JSON.parse(out.join("\n"));
    expect(j.timing.today).toBe(TODAY);
    expect(j.timing.settleDays).toBe(7);
    expect(byFolder(j.timing.topics)["events/2026-12-05-launch/"]!.age).toBe("finished");
    out.length = 0;
    expect(await main(["okf", "dream", "plan", "--instance", root, "--today", "2026-02-30", "--baseline-out", path.join(dest, "b")], io)).toBe(2);
    expect(out.join("\n")).toContain("--today takes a date");
  });
});

describe("the hub's first beat of the month hears what is ready to dream (v3.2.2)", () => {
  const config = { bundle: "bundle", reports: "reports", drafts: "drafts" } as InstanceConfig;

  it("lists finished and old topics, biggest first, and nothing when none is ready", async () => {
    const b = await loadBundle(await tree(BUNDLE));
    const lines = dreamReadyLines(b, config, "2027-01-01");
    expect(lines).toContain("## Memory ready to dream (the first beat of the month)");
    const text = lines.join("\n");
    expect(text).toContain("- notes/finished-talk/: 2 note(s), 6 words, settled 2026-09-01");
    expect(text).toContain("- archive/2025-06-01-retro/: 1 note(s), 3 words, settled 2025-06-01 (over a year ago)");
    expect(text).not.toContain("work/open-topic/");
    expect(text).not.toContain("talks/2027-03-23-summit/");
    expect(text).toContain("the principal decides whether to dream them");
    expect(dreamReadyLines(await loadBundle(await tree({ "index.md": BUNDLE["index.md"]!, "talks/2027-03-23-summit/prep.md": note("2026-11-01") })), config, "2027-01-01")).toEqual([]);
  });

  it("reaches the hub's prompt on the 1st only, and never another agent's", async () => {
    const files: Record<string, string> = {
      "animamesh.config.json": JSON.stringify({ bundle: "bundle" }),
      "bundle/constitution.md": concept("constitution", { immutable: true }, "# Constitution\n"),
      "bundle/agents/chief-of-staff.md": concept("agent", { name: "chief-of-staff", title: "Hub", level: "L1", model: "m", harness: "fake" }, "Brief."),
      "bundle/agents/spoke.md": concept("agent", { name: "spoke", title: "Spoke", level: "L1", model: "m", harness: "fake" }, "Work."),
    };
    for (const [k, v] of Object.entries(BUNDLE)) files[`bundle/${k}`] = v;
    const root = await tree(files);
    const promptOf = async (agentName: string, day: string) => {
      const provider = new FakeProvider();
      await runAgent({ instanceRoot: root, agentName, provider, runId: `run-${agentName}-${day}`, now: new Date(`${day}T15:00:00Z`), timeZone: "UTC" });
      return provider.calls[0]!.prompt;
    };
    expect(await promptOf("chief-of-staff", "2027-01-01")).toContain("## Memory ready to dream");
    expect(await promptOf("chief-of-staff", "2027-01-02")).not.toContain("## Memory ready to dream");
    expect(await promptOf("spoke", "2027-01-01")).not.toContain("## Memory ready to dream");
  });
});
