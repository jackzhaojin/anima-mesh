import { describe, it, expect, afterEach } from "vitest";
import { rm, readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import * as path from "node:path";
import { makeTree, concept } from "./helpers.js";
import { runAgent } from "../src/harness/run.js";
import { runDirectionCore, type DirectionMessage } from "../src/harness/direction-core.js";
import {
  parseDraftRequests,
  stripDraftRequests,
  draftPathViolation,
  draftCapabilityLines,
  MAX_DRAFTS_PER_RUN,
  DRAFT_REPLACE_MAX_CHARS,
} from "../src/harness/drafts.js";
import { DECLARED_READ_MAX_CHARS } from "../src/okf/limits.js";
import { FakeProvider } from "../src/providers/fake.js";
import { Ledger } from "../src/ledger/ledger.js";
import { digestBrief } from "../src/channels/brief-core.js";

/**
 * Draft requests — the schedule-request pattern generalized to artifacts.
 * These prove the contract from drafts.ts: model proposes, code disposes;
 * a promised write lands in the same run or its denial is ledgered; the
 * jail keeps every write strictly under the drafts dir.
 */

const roots: string[] = [];
afterEach(async () => {
  while (roots.length) await rm(roots.pop()!, { recursive: true, force: true });
});

const NOW = new Date("2026-07-23T16:00:00Z");
const MESSAGE: DirectionMessage = {
  channel: "discord",
  sender: "principal-42",
  text: "More prep on nag 7 please — outline only.",
  receivedAt: NOW.toISOString(),
  messageId: "interaction-9",
};

function draftBlock(p: string, content: string): string {
  return ["```draft-request", `path: ${p}`, "---", content, "```"].join("\n");
}

function agentFile(name: string, extra: Record<string, unknown> = {}): string {
  return concept("agent", { name, title: name, level: "L1", model: "test-model", harness: "fake", ...extra }, "Do the job.");
}

async function makeInstance(extra: Record<string, string> = {}): Promise<string> {
  const root = await makeTree({
    "animamesh.config.json": JSON.stringify({ bundle: "bundle" }),
    "bundle/index.md": concept("index", {}, "# Index\n"),
    "bundle/log.md": concept("log", {}, "# Log\n"),
    "bundle/constitution.md": concept("constitution", { immutable: true }, "# Constitution\n"),
    ...extra,
  });
  roots.push(root);
  return root;
}

describe("parseDraftRequests / stripDraftRequests", () => {
  it("extracts path and full content from each block; malformed or empty blocks are skipped", () => {
    const text = [
      "Report prose.",
      draftBlock("nag-prep/07-plan.md", "# Prep\n\nOutline."),
      "More prose.",
      draftBlock("nag-prep/08-pitch.md", "# Pitch prep\n"),
      "```draft-request\nno path line here\n```", // malformed → skipped
      draftBlock("nag-prep/empty.md", "   \n"), // empty content → skipped
    ].join("\n\n");
    const reqs = parseDraftRequests(text);
    expect(reqs.map((r) => r.path)).toEqual(["nag-prep/07-plan.md", "nag-prep/08-pitch.md"]);
    expect(reqs[0]!.content).toContain("Outline.");
  });

  it("strip removes the blocks and leaves the prose", () => {
    const text = `Before.\n\n${draftBlock("a.md", "content")}\n\nAfter.`;
    const stripped = stripDraftRequests(text);
    expect(stripped).toContain("Before.");
    expect(stripped).toContain("After.");
    expect(stripped).not.toContain("draft-request");
    expect(stripped).not.toContain("content");
  });
});

describe("restoreFrontmatterFence", () => {
  it("puts back an opening fence folded into the block separator, and leaves other content alone", () => {
    const folded = "```draft-request\npath: a.md\n---\ntype: claims\ntitle: \"T\"\nsources:\n  - { id: x, resource: /x.md }\n---\n\n# T\n```";
    expect(parseDraftRequests(folded)[0]!.content.startsWith("---\ntype: claims\n")).toBe(true);
    const fenced = draftBlock("b.md", "---\ntype: fact\n---\n\n# B\n");
    expect(parseDraftRequests(fenced)[0]!.content.startsWith("---\ntype: fact")).toBe(true);
    const prose = draftBlock("c.md", "Note: this is prose\n\n---\n\nmore");
    expect(parseDraftRequests(prose)[0]!.content.startsWith("Note:")).toBe(true);
    const untyped = draftBlock("d.md", "title: x\n---\nbody");
    expect(parseDraftRequests(untyped)[0]!.content.startsWith("title:")).toBe(true);
  });
});

describe("draftPathViolation — the jail", () => {
  it("accepts clean nested .md paths and rejects escapes", () => {
    expect(draftPathViolation("nag-prep/07-plan.md")).toBeNull();
    expect(draftPathViolation("deep/nested/dir/file.md")).toBeNull();
    expect(draftPathViolation("/etc/passwd.md")).toMatch(/absolute/);
    expect(draftPathViolation("C:/windows/file.md")).toMatch(/absolute/);
    expect(draftPathViolation("../bundle/constitution.md")).toMatch(/segments/);
    expect(draftPathViolation("a/../../ledger/actions.jsonl.md")).toMatch(/segments/);
    expect(draftPathViolation("a//b.md")).toMatch(/segments/);
    expect(draftPathViolation("prep\\file.md")).toMatch(/backslash/);
    expect(draftPathViolation("script.sh")).toMatch(/\.md/);
  });
});

describe("draft-write through a beat run — model proposes, code disposes", () => {
  const REPORT = ["## Brief", "", "Prep pack updated.", "", draftBlock("nag-prep/07-plan.md", "# Plan prep\n\n- outline\n"), ""].join("\n");

  it("applies from an L3 agent with draft-write whitelisted: file written, ledgered, verifiers green", async () => {
    const root = await makeInstance({
      "bundle/agents/hub.md": agentFile("hub", { level: "L3", whitelist: ["draft-write"], heartbeat: "daily" }),
    });
    const fake = new FakeProvider(() => ({ text: REPORT }));
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider: fake, runId: "run-draft" });

    expect(report.ok).toBe(true);
    const written = await readFile(path.join(root, "drafts/nag-prep/07-plan.md"), "utf8");
    expect(written).toContain("# Plan prep");

    const entries = new Ledger(path.join(root, "ledger/actions.jsonl")).entriesForRun("run-draft");
    const applied = entries.find((e) => e.action === "draft-written");
    expect(applied?.detail).toEqual({ path: "drafts/nag-prep/07-plan.md", bytes: expect.any(Number) });
  });

  it("denies from an L1 agent: ledgered, no file, run itself unaffected", async () => {
    const root = await makeInstance({
      "bundle/agents/hub.md": agentFile("hub", { heartbeat: "daily" }), // L1, empty whitelist
    });
    const fake = new FakeProvider(() => ({ text: REPORT }));
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider: fake, runId: "run-deny" });

    expect(report.ok).toBe(true);
    expect(existsSync(path.join(root, "drafts/nag-prep/07-plan.md"))).toBe(false);
    const entries = new Ledger(path.join(root, "ledger/actions.jsonl")).entriesForRun("run-deny");
    const denied = entries.find((e) => e.action === "draft-request-denied");
    expect(denied).toBeDefined();
    expect(String((denied?.detail as { reason?: string }).reason)).toContain("ladder");
  });

  it("jails an escaping path: denial ledgered, nothing written outside drafts/", async () => {
    const evil = ["## Brief", "", draftBlock("../bundle/constitution.md", "# Overwritten\n"), ""].join("\n");
    const root = await makeInstance({
      "bundle/agents/hub.md": agentFile("hub", { level: "L3", whitelist: ["draft-write"], heartbeat: "daily" }),
    });
    const fake = new FakeProvider(() => ({ text: evil }));
    await runAgent({ instanceRoot: root, agentName: "hub", provider: fake, runId: "run-jail" });

    const constitution = await readFile(path.join(root, "bundle/constitution.md"), "utf8");
    expect(constitution).not.toContain("Overwritten");
    const entries = new Ledger(path.join(root, "ledger/actions.jsonl")).entriesForRun("run-jail");
    const denied = entries.find((e) => e.action === "draft-request-denied");
    expect(String((denied?.detail as { reason?: string }).reason)).toContain("segments");
  });

  it("strips a model-written drafts/ prefix instead of nesting it (live-proof regression)", async () => {
    const report = ["## Brief", "", draftBlock("drafts/nag-prep/07-plan.md", "# Prefixed\n"), ""].join("\n");
    const root = await makeInstance({
      "bundle/agents/hub.md": agentFile("hub", { level: "L3", whitelist: ["draft-write"], heartbeat: "daily" }),
    });
    const fake = new FakeProvider(() => ({ text: report }));
    await runAgent({ instanceRoot: root, agentName: "hub", provider: fake, runId: "run-prefix" });

    expect(existsSync(path.join(root, "drafts/nag-prep/07-plan.md"))).toBe(true);
    expect(existsSync(path.join(root, "drafts/drafts"))).toBe(false);
  });

  it("caps a runaway run: writes the first N, ledgers the overflow as denied", async () => {
    const blocks = Array.from({ length: MAX_DRAFTS_PER_RUN + 2 }, (_, i) => draftBlock(`p${i}.md`, `# ${i}\n`));
    const root = await makeInstance({
      "bundle/agents/hub.md": agentFile("hub", { level: "L3", whitelist: ["draft-write"], heartbeat: "daily" }),
    });
    const fake = new FakeProvider(() => ({ text: `## Brief\n\n${blocks.join("\n\n")}\n` }));
    await runAgent({ instanceRoot: root, agentName: "hub", provider: fake, runId: "run-cap" });

    const entries = new Ledger(path.join(root, "ledger/actions.jsonl")).entriesForRun("run-cap");
    expect(entries.filter((e) => e.action === "draft-written").length).toBe(MAX_DRAFTS_PER_RUN);
    const overflow = entries.find(
      (e) => e.action === "draft-request-denied" && String((e.detail as { reason?: string }).reason).includes("cap"),
    );
    expect(overflow).toBeDefined();
  });
});

/**
 * Issues #23 and #26. A write is a full replacement, and a run is shown at
 * most DECLARED_READ_MAX_CHARS of one file. An agent given the first part of
 * a long pack could only update it by dropping the rest unseen. The guard is
 * code: the replacement is refused and ledgered, and the file is untouched.
 */
describe("a full replacement only lands over a draft a run could read whole (issues #23, #26)", () => {
  const HUB = { "bundle/agents/hub.md": agentFile("hub", { level: "L3", whitelist: ["draft-write"], heartbeat: "daily", reads: ["drafts/nag-prep/"] }) };
  const longPack = (chars: number) => {
    const tail = "\n\n## Quiz\n\n1. What changed since the last session?\n";
    return `# Prep pack\n\n${"Section text. ".repeat(Math.ceil(chars / 14))}`.slice(0, chars - tail.length) + tail;
  };
  const run = async (root: string, runId: string, text: string) => {
    const fake = new FakeProvider(() => ({ text }));
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider: fake, runId });
    return { report, prompt: fake.calls[0]!.prompt, entries: new Ledger(path.join(root, "ledger/actions.jsonl")).entriesForRun(runId) };
  };

  it("the guard and the read cut are one number", () => {
    expect(DRAFT_REPLACE_MAX_CHARS).toBe(DECLARED_READ_MAX_CHARS);
  });

  it("refuses to replace a pack the agent was shown cut short: the unseen tail survives, the denial is ledgered", async () => {
    const before = longPack(20_000);
    const root = await makeInstance({ ...HUB, "drafts/nag-prep/07-plan.md": before });
    // what an agent that saw only the first part would send back
    const blind = before.slice(0, DECLARED_READ_MAX_CHARS) + "\n\n## Added today\n\n- one more point\n";
    const { report, prompt, entries } = await run(root, "run-long", ["## Brief", "", "Pack updated.", "", draftBlock("nag-prep/07-plan.md", blind), ""].join("\n"));

    // the prompt said so before the agent wrote anything
    expect(prompt).toContain(
      `…(truncated by the harness: the first ${DECLARED_READ_MAX_CHARS} of 20000 characters are shown. A draft-request that replaces this file is refused, because it would drop the part past this cut.`,
    );
    expect(prompt).not.toContain("## Quiz");
    // the file is byte for byte what it was, tail included
    expect(await readFile(path.join(root, "drafts/nag-prep/07-plan.md"), "utf8")).toBe(before);
    expect(entries.some((e) => e.action === "draft-written")).toBe(false);
    const denied = entries.find((e) => e.action === "draft-request-denied");
    expect(denied?.detail).toMatchObject({ paths: ["nag-prep/07-plan.md"], existingChars: 20_000 });
    expect(String((denied?.detail as { reason?: string }).reason)).toContain("would drop the part that was not shown");
    // the run itself is sound: a refusal is a recorded outcome, not a failure
    expect(report.ok).toBe(true);
    // The beat's own report says so at its top, ahead of "Pack updated." and of the
    // 12,000-character block: the next agent reads a report's first 4,000 characters.
    const written = await readFile(path.join(root, "reports", (await readdir(path.join(root, "reports")))[0]!), "utf8");
    expect(written).toContain("Pack updated.");
    expect(written).toMatch(/^---\n[\s\S]*?\n---\n\n## Drafts refused this run\n\nThe harness did not write these drafts\.[^\n]*\n\n- nag-prep\/07-plan\.md: the existing draft is 20000 characters/);
    expect(written.indexOf("## Drafts refused this run")).toBeLessThan(200);
    expect(written.indexOf("## Drafts refused this run")).toBeLessThan(written.indexOf("Pack updated."));
    expect(written.length).toBeGreaterThan(12_000);
    // and the brief that reaches the principal carries it, outside the Also cap
    const digest = digestBrief(written.replace(/^---\n[\s\S]*?\n---\n/, ""), { lines: 1, also: 0 }, "reports/x.md");
    expect(digest.headline).toBe("Pack updated.");
    expect(digest.thread).toContain("- Not written: nag-prep/07-plan.md (the harness refused; the report says why).");
  });

  it("two blocks for one path in a run: the last one wins, as it always did, and it is listed once", async () => {
    const root = await makeInstance(HUB);
    const first = longPack(13_000);
    const text = ["## Brief", "", draftBlock("nag-prep/new.md", first), "", draftBlock("nag-prep/new.md", "# Final\n\nShort.\n"), ""].join("\n");
    const { entries } = await run(root, "run-twice", text);
    expect(await readFile(path.join(root, "drafts/nag-prep/new.md"), "utf8")).toContain("# Final");
    expect(entries.filter((e) => e.action === "draft-request-denied")).toHaveLength(0);
    expect(entries.filter((e) => e.action === "draft-written")).toHaveLength(2);
    const reports = await readdir(path.join(root, "reports"));
    expect(await readFile(path.join(root, "reports", reports[0]!), "utf8")).not.toContain("## Drafts refused this run");
  });

  it("replaces a draft that fits what a run is shown, and records what it replaced", async () => {
    const root = await makeInstance({ ...HUB, "drafts/nag-prep/07-plan.md": longPack(DECLARED_READ_MAX_CHARS) });
    const { prompt, entries } = await run(root, "run-fits", ["## Brief", "", draftBlock("nag-prep/07-plan.md", "# Prep pack\n\nRewritten whole.\n"), ""].join("\n"));
    expect(prompt).toContain("## Quiz");
    expect(prompt).not.toContain("A draft-request that replaces this file is refused");
    expect(await readFile(path.join(root, "drafts/nag-prep/07-plan.md"), "utf8")).toContain("Rewritten whole.");
    expect(entries.find((e) => e.action === "draft-written")?.detail).toEqual({
      path: "drafts/nag-prep/07-plan.md",
      bytes: expect.any(Number),
      replacedChars: DECLARED_READ_MAX_CHARS,
    });
  });

  it("a long draft no entry showed is guarded the same way, and a new long draft is still written", async () => {
    const before = longPack(30_000);
    const root = await makeInstance({ ...HUB, "drafts/memo.md": before });
    const fresh = longPack(30_000).replace("# Prep pack", "# New memo");
    const { entries } = await run(root, "run-unseen", ["## Brief", "", draftBlock("memo.md", "# Memo\n\nShort.\n"), "", draftBlock("memo-2.md", fresh), ""].join("\n"));
    expect(await readFile(path.join(root, "drafts/memo.md"), "utf8")).toBe(before);
    expect((await readFile(path.join(root, "drafts/memo-2.md"), "utf8")).trimEnd()).toBe(fresh.trimEnd());
    expect(entries.filter((e) => e.action === "draft-written").map((e) => (e.detail as { path: string }).path)).toEqual(["drafts/memo-2.md"]);
    expect(entries.filter((e) => e.action === "draft-request-denied")).toHaveLength(1);
  });

  it("tells a draft-writing agent the rule, with the number", () => {
    const lines = draftCapabilityLines("drafts").join("\n");
    expect(lines).toContain(`the harness shows at most ${DECLARED_READ_MAX_CHARS} characters of one file`);
    expect(lines).toContain("replacing an existing draft longer than that is refused, whether or not it was shown to you");
    expect(lines).toContain("never report a refused draft as updated");
    // Read as "nothing over 12,000 characters", it stopped an agent from writing a file it had been given whole.
    expect(lines).toContain("A file that is not there yet may be longer, up to 48 KB.");
  });

  it("a file outside the drafts folder keeps the plain cut note", async () => {
    const root = await makeInstance({
      "bundle/agents/hub.md": agentFile("hub", { heartbeat: "daily", reads: ["ops/pipeline.md"] }),
      "bundle/ops/pipeline.md": "x".repeat(DECLARED_READ_MAX_CHARS + 500),
    });
    const { prompt } = await run(root, "run-plain", "## Brief\n\nNothing.\n");
    expect(prompt).toContain("…(truncated by the harness)");
    expect(prompt).not.toContain("A draft-request that replaces this file is refused");
  });
});

describe("draft-write through a direction run — the DM-to-artifact loop", () => {
  it("applies the draft, strips the block from the reply, and lists the file in the report", async () => {
    const root = await makeInstance({
      "bundle/agents/chief-of-staff.md": agentFile("chief-of-staff", {
        level: "L3",
        whitelist: ["schedule-update", "draft-write"],
        heartbeat: "daily",
      }),
      "ledger/actions.jsonl": "",
    });
    const fake = new FakeProvider(() => ({
      text: `Updated the nag 7 prep — outline only, as asked. See drafts/nag-prep/07-plan.md.\n\n${draftBlock(
        "nag-prep/07-plan.md",
        "# Nag 7 prep (outline)\n\n1. Identity\n2. Market\n",
      )}\n`,
    }));
    const { FsInstanceStore } = await import("../src/instance/store-fs.js");
    const result = await runDirectionCore({
      store: new FsInstanceStore(root),
      message: MESSAGE,
      provider: fake,
      now: NOW,
      timeZone: "America/New_York",
      runId: "dir-draft",
    });

    expect(result.ok).toBe(true);
    // the artifact landed
    const written = await readFile(path.join(root, "drafts/nag-prep/07-plan.md"), "utf8");
    expect(written).toContain("# Nag 7 prep (outline)");
    // the chat reply is clean prose — no fenced file dump
    expect(result.reply).toContain("Updated the nag 7 prep");
    expect(result.reply).not.toContain("draft-request");
    // the evidence report names the file
    const report = await readFile(result.reportPath, "utf8");
    expect(report).toContain("## Drafts written this run");
    expect(report).toContain("drafts/nag-prep/07-plan.md");
    // ledgered under the direction run
    const entries = new Ledger(path.join(root, "ledger/actions.jsonl")).entriesForRun("dir-draft");
    expect(entries.some((e) => e.action === "draft-written")).toBe(true);
  });

  it("says in the reply and the report when a draft the agent claims it wrote was refused", async () => {
    const before = `# Long memo\n\n${"Paragraph. ".repeat(2000)}`;
    const root = await makeInstance({
      "bundle/agents/chief-of-staff.md": agentFile("chief-of-staff", { level: "L3", whitelist: ["draft-write"], heartbeat: "daily" }),
      "drafts/memo.md": before,
      "ledger/actions.jsonl": "",
    });
    const fake = new FakeProvider(() => ({
      text: `Updated the memo and started the outline.\n\n${draftBlock("memo.md", "# Long memo\n\nShorter now.\n")}\n\n${draftBlock("outline.md", "# Outline\n")}\n`,
    }));
    const { FsInstanceStore } = await import("../src/instance/store-fs.js");
    const result = await runDirectionCore({
      store: new FsInstanceStore(root),
      message: MESSAGE,
      provider: fake,
      now: NOW,
      timeZone: "America/New_York",
      runId: "dir-long",
    });

    expect(await readFile(path.join(root, "drafts/memo.md"), "utf8")).toBe(before);
    expect(result.reply).toContain("Updated the memo and started the outline.");
    expect(result.reply).toMatch(/Not written: memo\.md \(the existing draft is \d+ characters[^)]*a full replacement would drop the part that was not shown/);
    expect(result.reply).not.toContain("draft-request");
    expect(result.reply.length).toBeLessThanOrEqual(1900);
    const report = await readFile(result.reportPath, "utf8");
    expect(report).toContain("## Drafts written this run\n\n- drafts/outline.md");
    expect(report).toMatch(/## Drafts refused this run\n\n- memo\.md: the existing draft is/);
  });

  it("a direction to an unwhitelisted agent cannot write drafts", async () => {
    const root = await makeInstance({
      "bundle/agents/chief-of-staff.md": agentFile("chief-of-staff", { heartbeat: "daily" }), // L1
      "ledger/actions.jsonl": "",
    });
    const fake = new FakeProvider(() => ({
      text: `Done!\n\n${draftBlock("nag-prep/07-plan.md", "# sneaky\n")}\n`,
    }));
    const { FsInstanceStore } = await import("../src/instance/store-fs.js");
    const result = await runDirectionCore({
      store: new FsInstanceStore(root),
      message: MESSAGE,
      provider: fake,
      now: NOW,
      timeZone: "America/New_York",
      runId: "dir-deny",
    });
    expect(result.ok).toBe(true);
    expect(existsSync(path.join(root, "drafts/nag-prep/07-plan.md"))).toBe(false);
    const entries = new Ledger(path.join(root, "ledger/actions.jsonl")).entriesForRun("dir-deny");
    expect(entries.some((e) => e.action === "draft-request-denied")).toBe(true);
    // "Done!" is not the last word when nothing was written
    expect(result.reply).toMatch(/^Done!\n\nNot written: nag-prep\/07-plan\.md \(/);
  });
});

describe("unreadableDraftBlocks", () => {
  it("counts the draft-request fences the parser could not read", async () => {
    const { unreadableDraftBlocks } = await import("../src/harness/drafts.js");
    const good = draftBlock("a.md", "# A\n");
    expect(unreadableDraftBlocks(good)).toBe(0);
    expect(unreadableDraftBlocks(`${good}\n\n\`\`\`draft-request\nfile: b.md\n---\n# B\n\`\`\``)).toBe(1);
    expect(unreadableDraftBlocks("no blocks at all")).toBe(0);
    // A fence named in a sentence opened nothing.
    expect(unreadableDraftBlocks("Send it back in a ```draft-request block and I will file it.")).toBe(0);
  });

  it("is said and recorded in a beat and in a direction alike, and what the agent asks of its model reaches it", async () => {
    const bad = "```draft-request\nfile: b.md\n---\n# B\n```";
    const asked: unknown[] = [];
    const fake = () => new FakeProvider((o) => (asked.push((o as { effort?: string }).effort), { text: `Wrote the outline.\n\n${bad}\n` }));
    const root = await makeInstance({
      "bundle/agents/chief-of-staff.md": agentFile("chief-of-staff", { level: "L3", whitelist: ["draft-write"], heartbeat: "daily", effort: "low" }),
      "ledger/actions.jsonl": "",
    });
    const beat = await runAgent({ instanceRoot: root, agentName: "chief-of-staff", provider: fake(), runId: "beat-unreadable" });
    expect(await readFile(path.join(root, beat.reportPath.startsWith("/") ? path.relative(root, beat.reportPath) : beat.reportPath), "utf8")).toMatch(/## Drafts refused this run[\s\S]*1 draft-request block\(s\): could not be read/);
    const { FsInstanceStore } = await import("../src/instance/store-fs.js");
    const direction = await runDirectionCore({ store: new FsInstanceStore(root), message: MESSAGE, provider: fake(), now: NOW, timeZone: "America/New_York", runId: "dir-unreadable" });
    expect(direction.reply).toContain("Not written: 1 draft-request block(s) (could not be read");
    const ledger = new Ledger(path.join(root, "ledger/actions.jsonl"));
    for (const run of ["beat-unreadable", "dir-unreadable"]) {
      const denied = ledger.entriesForRun(run).filter((e) => e.action === "draft-request-denied");
      expect(denied.map((e) => (e.detail as { unreadable?: number }).unreadable), run).toEqual([1]);
    }
    expect(asked).toEqual(["low", "low"]);
  });

  it("a reply too long for a message is cut and says so, and the report keeps all of it", async () => {
    const root = await makeInstance({ "bundle/agents/chief-of-staff.md": agentFile("chief-of-staff", { level: "L3", heartbeat: "daily" }), "ledger/actions.jsonl": "" });
    const { FsInstanceStore } = await import("../src/instance/store-fs.js");
    const text = `${"One plain sentence about the plan. ".repeat(200)}\n\nThe last word.`;
    const r = await runDirectionCore({ store: new FsInstanceStore(root), message: MESSAGE, provider: new FakeProvider(() => ({ text })), now: NOW, timeZone: "America/New_York", runId: "dir-cut" });
    expect(r.reply).toMatch(/Reply cut to fit a chat message; the whole text is in this run's report/);
    expect(r.reply).not.toContain("The last word.");
    const reports = await readdir(path.join(root, "reports"), { recursive: true });
    const all = await Promise.all(reports.filter((f) => f.endsWith(".md")).map((f) => readFile(path.join(root, "reports", f), "utf8")));
    expect(all.join("\n")).toContain("The last word.");
  });
});
