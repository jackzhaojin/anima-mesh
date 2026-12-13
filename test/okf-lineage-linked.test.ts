import { describe, it, expect, afterEach } from "vitest";
import { readFile, writeFile, rm } from "node:fs/promises";
import * as path from "node:path";
import { loadBundle } from "../src/okf/bundle.js";
import { getConcept } from "../src/okf/bundle-core.js";
import {
  flaggedReport,
  formatFlagged,
  formatLineage,
  isFlagged,
  lineageIndex,
  lineageJson,
  linkedDownstream,
  parseBrainResource,
  upstream,
  type LinkedBrains,
} from "../src/okf/lineage.js";
import { sharedBundle } from "../src/brains/linked-core.js";
import { main } from "../src/cli.js";
import { makeTree, concept, minimalOkfFiles } from "./helpers.js";

/**
 * Cross-brain lineage (v3.2.3): a `brain://<id>/<path>` source is followed
 * into what the linked brain SHARES, and nowhere else. The safety property
 * under test: nothing a linked brain keeps to itself reaches lineage, not
 * as a flag, a title or a path it did not already publish.
 */

const roots: string[] = [];
afterEach(async () => {
  while (roots.length) await rm(roots.pop()!, { recursive: true, force: true });
});

const fm = (lines: string[], body = "Body.") => `---\n${lines.join("\n")}\n---\n\n${body}\n`;

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { log: (s: string) => out.push(s), error: (s: string) => err.push(s) }, out: () => out.join("\n"), err: () => err.join("\n") };
}

/** What the linked brain `acme` shares, as the exporter would hand it over. */
const shared = (files: Record<string, string>) => sharedBundle("acme", Object.entries(files).map(([relPath, content]) => ({ relPath, type: "fact", content })));

const rate = (date = "2026-12-01", at = "2026-12-01T10:00:00Z", extra: string[] = []) =>
  fm(["type: fact", "title: Rate card", `date: ${date}`, `generated: { by: human:ada, at: "${at}" }`, "x-animamesh-history:", '  - { as_of: 2026-10-01, was: "Rate 140 per hour" }', ...extra]);

const quote = (source: string) =>
  fm(["type: proposal", "title: Quote", 'generated: { by: human:ada, at: "2026-10-05T09:00:00Z" }', "sources:", `  - ${source}`]);

const RATE_EDGE = '{ id: rate, resource: brain://acme/facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: "2026-10-01T10:00:00Z" }';

async function home(files: Record<string, string>) {
  const root = await makeTree({ ...minimalOkfFiles(), ...files });
  roots.push(root);
  return loadBundle(root);
}

const linkedTo = (bundle: ReturnType<typeof shared> | undefined, problem?: string): LinkedBrains => ({
  self: "me",
  views: new Map([["acme", bundle ? { bundle } : { problem: problem ?? "not read" }]]),
});

describe("cross-brain lineage: the edge", () => {
  it("parses brain:// resources and nothing else", () => {
    expect(parseBrainResource("brain://acme/facts/rate.md")).toEqual({ id: "acme", path: "facts/rate.md" });
    expect(parseBrainResource(" brain://acme/facts/rate.md#rates ")).toEqual({ id: "acme", path: "facts/rate.md" });
    expect(parseBrainResource("brain://acme/")).toBeNull();
    expect(parseBrainResource("https://example.org/a.md")).toBeNull();
    expect(parseBrainResource("facts/rate.md")).toBeNull();
  });

  it("without linked brains a brain:// edge reads exactly as before: outside the bundle, never flagged", async () => {
    const bundle = await home({ "work/quote.md": quote(RATE_EDGE) });
    const [edge] = upstream(bundle, getConcept(bundle, "work/quote.md")!);
    expect(edge).toMatchObject({ target: null, upstreamChanged: false, factChanged: null });
    expect(edge!.linked).toBeUndefined();
    expect(formatLineage(bundle, "work/quote.md")).toMatch(/<- evidence: brain:\/\/acme\/facts\/rate\.md {2}\[outside the bundle\]/);
    expect(flaggedReport(bundle).counts.crossBrain).toBeUndefined();
    expect(formatFlagged(flaggedReport(bundle))).not.toMatch(/linked brains/);
  });

  it("flags a shared fact that changed after it was cited, with the value the edge relied on", async () => {
    const bundle = await home({ "work/quote.md": quote(RATE_EDGE) });
    const index = lineageIndex(bundle, linkedTo(shared({ "facts/rate.md": rate() })));
    const [edge] = upstream(bundle, getConcept(bundle, "work/quote.md")!, index);
    expect(edge!.target).toBeNull();
    expect(edge!.linked).toEqual({ brain: "acme", path: "facts/rate.md", state: "shared" });
    expect(edge!.upstreamChanged).toBe(true);
    expect(edge!.factChanged).toEqual({ citedAsOf: "2026-10-01", currentAsOf: "2026-12-01", was: "Rate 140 per hour" });
    expect(formatLineage(bundle, "work/quote.md", 3, index)).toMatch(
      /<- evidence: brain:\/\/acme\/facts\/rate\.md {2}\[upstream changed since; fact changed since cited: as of 2026-10-01, now 2026-12-01; was "Rate 140 per hour"; shared by acme\]/,
    );
  });

  it("is quiet when the shared fact has not moved, and for a prior edge or a frozen citer", async () => {
    const still = shared({ "facts/rate.md": rate("2026-10-01", "2026-10-01T10:00:00Z") });
    const bundle = await home({
      "work/quote.md": quote(RATE_EDGE),
      "work/older.md": quote(RATE_EDGE.replace("evidence", "prior")),
      "work/frozen.md": fm(["type: decision", "immutable: true", "sources:", `  - ${RATE_EDGE}`]),
    });
    expect(upstream(bundle, getConcept(bundle, "work/quote.md")!, lineageIndex(bundle, linkedTo(still))).some(isFlagged)).toBe(false);
    const moved = lineageIndex(bundle, linkedTo(shared({ "facts/rate.md": rate() })));
    expect(upstream(bundle, getConcept(bundle, "work/older.md")!, moved).some(isFlagged)).toBe(false);
    expect(upstream(bundle, getConcept(bundle, "work/frozen.md")!, moved).some(isFlagged)).toBe(false);
    expect(upstream(bundle, getConcept(bundle, "work/quote.md")!, moved).some(isFlagged)).toBe(true);
  });

  it("an unshared concept and a missing one read the same, and never flag", async () => {
    const bundle = await home({ "work/quote.md": quote(RATE_EDGE) });
    const index = lineageIndex(bundle, linkedTo(shared({ "ops/other.md": fm(["type: fact"]) })));
    const [edge] = upstream(bundle, getConcept(bundle, "work/quote.md")!, index);
    expect(edge!.linked).toEqual({ brain: "acme", path: "facts/rate.md", state: "not-shared" });
    expect(isFlagged(edge!)).toBe(false);
    expect(formatLineage(bundle, "work/quote.md", 3, index)).toMatch(/\[not shared with this brain \(or does not exist\)\]/);
  });

  it("says why a linked brain was not read: no link, or a link that is not live", async () => {
    const bundle = await home({ "work/quote.md": quote(RATE_EDGE), "work/other.md": quote("{ id: x, resource: brain://zeta/a.md }") });
    const index = lineageIndex(bundle, linkedTo(undefined, "'acme' declares no link to 'me' - a link is live only when both brains declare it"));
    expect(upstream(bundle, getConcept(bundle, "work/quote.md")!, index)[0]!.linked).toMatchObject({ state: "unread", reason: expect.stringContaining("declares no link to 'me'") });
    expect(upstream(bundle, getConcept(bundle, "work/other.md")!, index)[0]!.linked).toMatchObject({ state: "unread", reason: "this brain declares no link to 'zeta'" });
    expect(formatLineage(bundle, "work/other.md", 3, index)).toMatch(/\[zeta not read: this brain declares no link to 'zeta'\]/);
  });

  it("a reference to this brain's own id is a local edge", async () => {
    const bundle = await home({
      "facts/mine.md": fm(["type: fact", "date: 2026-12-01", 'generated: { by: human:ada, at: "2026-12-01T10:00:00Z" }']),
      "work/quote.md": quote("{ id: mine, resource: brain://me/facts/mine.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }"),
      "work/lost.md": quote("{ id: gone, resource: brain://me/facts/gone.md }"),
    });
    const index = lineageIndex(bundle, linkedTo(shared({})));
    const [edge] = upstream(bundle, getConcept(bundle, "work/quote.md")!, index);
    expect(edge).toMatchObject({ target: "facts/mine.md", factChanged: { citedAsOf: "2026-10-01", currentAsOf: "2026-12-01" } });
    expect(edge!.linked).toBeUndefined();
    expect(formatLineage(bundle, "work/lost.md", 3, index)).toMatch(/\[no concept at this path in this brain\]/);
  });
});

describe("cross-brain lineage: the tree, successors and the report", () => {
  const acme = () =>
    shared({
      "facts/rate.md": fm(["type: fact", "title: Rate card", "date: 2026-10-01", "sources:", "  - { id: policy, resource: pricing-policy.md, x-animamesh-role: guidance }", "  - { id: books, resource: ../ledger/books.md }", "  - { id: ask, resource: brain://me/asks/rate-ask.md, x-animamesh-role: intent }"]),
      "facts/pricing-policy.md": fm(["type: fact", "title: Pricing policy"]),
    });

  it("continues through shared concepts only, comes home on a reference to this brain, and is cycle-safe", async () => {
    const bundle = await home({
      "asks/rate-ask.md": fm(["type: reference", "title: The ask", "sources:", "  - { id: q, resource: ../work/quote.md }"]),
      "work/quote.md": quote("{ id: rate, resource: brain://acme/facts/rate.md, x-animamesh-role: evidence }"),
    });
    const index = lineageIndex(bundle, linkedTo(acme()));
    const text = formatLineage(bundle, "work/quote.md", 5, index);
    expect(text.split("\n")).toEqual([
      "work/quote.md - Quote",
      "  <- evidence: brain://acme/facts/rate.md  [shared by acme]",
      "     <- guidance: brain://acme/facts/pricing-policy.md",
      "     <- source: ../ledger/books.md  [not shared with this brain (or does not exist)]",
      "     <- intent: brain://me/asks/rate-ask.md  [in this brain]",
      "        <- source: work/quote.md  [cycle]",
      "",
      "built on it:",
      "  -> asks/rate-ask.md",
    ]);
    const json = lineageJson(bundle, "work/quote.md", 5, index) as { concept: { edges: Array<{ node?: { brain?: string; relPath: string } }> } };
    expect(json.concept.edges[0]!.node).toMatchObject({ brain: "acme", relPath: "facts/rate.md" });
  });

  it("lists what a linked brain built on a concept, from what that brain shares", async () => {
    const bundle = await home({ "asks/rate-ask.md": fm(["type: reference", "title: The ask"]) });
    const index = lineageIndex(bundle, linkedTo(acme()));
    expect(linkedDownstream(index, "asks/rate-ask.md")).toEqual([{ brain: "acme", relPath: "facts/rate.md", role: "intent" }]);
    expect(formatLineage(bundle, "asks/rate-ask.md", 3, index)).toMatch(/built on it:\n {2}-> brain:\/\/acme\/facts\/rate\.md \(as intent\)/);
    expect(lineageJson(bundle, "asks/rate-ask.md", 3, index).builtOnItInLinkedBrains).toEqual([{ brain: "acme", relPath: "facts/rate.md", role: "intent" }]);
    expect(lineageJson(bundle, "asks/rate-ask.md").builtOnItInLinkedBrains).toBeUndefined();
  });

  it("follows a shared note a dream absorbed there, and carries the page's flag back as 'upstream changed via'", async () => {
    const dreamed = (pageShared: boolean) =>
      shared({
        "notes/call.md": fm(["type: reference", "memory-layer: working", "date: 2026-09-01", "status: deprecated", "superseded_by: ../topics/pricing.md"]),
        "facts/rate.md": rate(),
        ...(pageShared
          ? {
              "topics/pricing.md": fm([
                "type: reference",
                "title: Pricing",
                "memory-layer: semantic",
                "date: 2026-09-01",
                "sources:",
                "  - { id: call, resource: ../notes/call.md, x-animamesh-role: prior }",
                '  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: "2026-10-01T10:00:00Z" }',
              ]),
            }
          : {}),
      });
    const bundle = await home({ "work/quote.md": quote("{ id: call, resource: brain://acme/notes/call.md, x-animamesh-role: evidence }") });
    const index = lineageIndex(bundle, linkedTo(dreamed(true)));
    const [edge] = upstream(bundle, getConcept(bundle, "work/quote.md")!, index);
    expect(edge).toMatchObject({ absorbedInto: ["brain://acme/topics/pricing.md"], via: "brain://acme/topics/pricing.md", upstreamChanged: false });
    const text = formatLineage(bundle, "work/quote.md", 4, index);
    expect(text).toMatch(/\[absorbed into brain:\/\/acme\/topics\/pricing\.md; upstream changed via brain:\/\/acme\/topics\/pricing\.md; shared by acme\]/);
    expect(text).toMatch(/=> brain:\/\/acme\/topics\/pricing\.md - Pricing\n\s+<- prior: brain:\/\/acme\/notes\/call\.md\n\s+<- evidence: brain:\/\/acme\/facts\/rate\.md {2}\[upstream changed since; fact changed since cited/);
    // The page is not shared: the note reads as replaced out of sight, quiet, never "retired".
    const hidden = lineageIndex(bundle, linkedTo(dreamed(false)));
    const [cut] = upstream(bundle, getConcept(bundle, "work/quote.md")!, hidden);
    expect(cut).toMatchObject({ absorbedInto: null, via: null, linked: { state: "shared", replacementNotShared: true } });
    expect(isFlagged(cut!)).toBe(false);
    expect(formatLineage(bundle, "work/quote.md", 4, hidden)).toMatch(/\[shared by acme; replaced there, and the replacement is not shared with this brain\]/);
  });

  it("the whole-brain report lists cross-brain flags, counts what was followed and names what ended at the border", async () => {
    const bundle = await home({
      "work/quote.md": quote(RATE_EDGE),
      "work/letter.md": quote("{ id: quote, resource: quote.md, x-animamesh-role: evidence }"),
      "work/plan.md": fm(["type: proposal", "sources:", "  - { id: secret, resource: brain://acme/facts/secret.md, x-animamesh-role: evidence }", "  - { id: policy, resource: brain://acme/facts/policy.md }"]),
    });
    const index = lineageIndex(bundle, linkedTo(shared({ "facts/rate.md": rate(), "facts/policy.md": fm(["type: fact"]) })));
    const report = flaggedReport(bundle, index);
    expect(report.flagged.map((f) => f.path)).toEqual(["work/quote.md"]);
    expect(report.builtOn.map((b) => b.path)).toEqual(["work/letter.md"]);
    expect(report.counts.crossBrain).toEqual({ followed: 2, unfollowed: 1, undated: 1 });
    expect(report.unfollowed!.map((u) => [u.path, u.edge.resource])).toEqual([["work/plan.md", "brain://acme/facts/secret.md"]]);
    const text = formatFlagged(report);
    expect(text).toMatch(/edges into linked brains that end at the border \(not flags\):\n {2}work\/plan\.md <- brain:\/\/acme\/facts\/secret\.md {2}\[not shared with this brain \(or does not exist\)\]/);
    expect(text).toMatch(/; 3 edge\(s\) into linked brains: 2 followed, 1 ended at the border \(1 followed with no as-of or snapshot, so they cannot flag\)$/);
  });
});

// ── two brains on disk, through the CLI ─────────────────────────────────────

const instance = (prefix: string, config: Record<string, unknown>, bundle: Record<string, string>) => ({
  [`${prefix}/animamesh.config.json`]: JSON.stringify({ bundle: "bundle", ...config }, null, 2),
  [`${prefix}/bundle/index.md`]: `---\nokf_version: "0.3"\n---\n\n# Index\n`,
  [`${prefix}/bundle/log.md`]: "# Log\n",
  ...Object.fromEntries(Object.entries(bundle).map(([k, v]) => [`${prefix}/bundle/${k}`, v])),
});

const SECRET_TITLE = "Zanzibar reserve ledger";
const SECRET_BODY = "The reserve holds 9041 units.";

async function pair(extraAcme: Record<string, string> = {}) {
  const root = await makeTree({
    ...instance(
      "brain-me",
      { identity: { principal: { name: "Me" } }, brain: { id: "me", kind: "person", name: "Me" }, links: [{ id: "acme", relation: "member-of", role: "owner", localPath: "../brain-acme" }] },
      {
        "constitution.md": concept("constitution", { immutable: true }, "# C\n"),
        "work/quote.md": quote(RATE_EDGE),
        "work/plan.md": quote("{ id: secret, resource: brain://acme/facts/secret.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-01-01 }"),
      },
    ),
    ...instance(
      "brain-acme",
      { brain: { id: "acme", kind: "org", name: "Acme" }, links: [{ id: "me", relation: "has-member", localPath: "../brain-me" }] },
      {
        "constitution.md": concept("constitution", { immutable: true }, "# C\n"),
        "facts/rate.md": rate("2026-12-01", "2026-12-01T10:00:00Z", ["share: [me]", "sources:", "  - { id: secret, resource: secret.md, x-animamesh-role: evidence }"]),
        "facts/secret.md": fm(["type: fact", `title: ${SECRET_TITLE}`, "date: 2026-12-10", 'generated: { by: human:ada, at: "2026-12-10T10:00:00Z" }'], SECRET_BODY),
        ...extraAcme,
      },
    ),
  });
  roots.push(root);
  return root;
}

const lineage = async (root: string, ...args: string[]) => {
  const c = capture();
  const code = await main(["okf", "lineage", ...args, "--instance", path.join(root, "brain-me")], c.io);
  return { code, out: c.out(), err: c.err() };
};

describe("okf lineage across a live link (CLI)", () => {
  it("follows a shared concept, flags it, and --strict exits 1; --no-links reads this brain only", async () => {
    const root = await pair();
    const r = await lineage(root, "work/quote.md", "--strict");
    expect(r.code, r.err).toBe(1);
    expect(r.out).toMatch(/<- evidence: brain:\/\/acme\/facts\/rate\.md {2}\[upstream changed since; fact changed since cited: as of 2026-10-01, now 2026-12-01; was "Rate 140 per hour"; shared by acme\]/);
    expect(r.out).toMatch(/<- evidence: secret\.md {2}\[not shared with this brain \(or does not exist\)\]/);
    const off = await lineage(root, "work/quote.md", "--strict", "--no-links");
    expect(off.code).toBe(0);
    expect(off.out).toMatch(/\[outside the bundle\]/);
    const all = await lineage(root, "--flagged", "--strict");
    expect(all.code).toBe(1);
    expect(all.out).toMatch(/2 edge\(s\) into linked brains: 1 followed, 1 ended at the border/);
  });

  it("never shows what the linked brain keeps to itself: no title, no body, no flag from it", async () => {
    const root = await pair();
    for (const args of [["work/plan.md"], ["work/plan.md", "--json"], ["work/quote.md", "--json", "--depth", "9"], ["--flagged", "--json"]]) {
      const r = await lineage(root, ...args);
      expect(r.out).not.toContain(SECRET_TITLE);
      expect(r.out).not.toContain(SECRET_BODY);
      expect(r.out).not.toContain("2026-12-10");
    }
    // The edge to the unshared fact carries an as-of older than its date, and still cannot flag.
    const strict = await lineage(root, "work/plan.md", "--strict");
    expect(strict.code).toBe(0);
    expect(strict.out).toMatch(/\[not shared with this brain \(or does not exist\)\]/);
  });

  it("a marking the link does not clear cuts the edge; clearing it restores it", async () => {
    const root = await pair();
    const file = path.join(root, "brain-acme/bundle/facts/rate.md");
    await writeFile(file, (await readFile(file, "utf8")).replace("share: [me]", "share: [me]\nmarkings: [finance]"));
    const cut = await lineage(root, "work/quote.md", "--strict");
    expect(cut.code).toBe(0);
    expect(cut.out).toMatch(/brain:\/\/acme\/facts\/rate\.md {2}\[not shared with this brain \(or does not exist\)\]/);
    const cfg = path.join(root, "brain-acme/animamesh.config.json");
    const config = JSON.parse(await readFile(cfg, "utf8"));
    config.links[0].grants = { markings: ["finance"] };
    await writeFile(cfg, JSON.stringify(config));
    expect((await lineage(root, "work/quote.md", "--strict")).code).toBe(1);
  });

  it("a one-sided link reads nothing, and says so on the edge", async () => {
    const root = await pair();
    const cfg = path.join(root, "brain-acme/animamesh.config.json");
    const config = JSON.parse(await readFile(cfg, "utf8"));
    config.links = [];
    await writeFile(cfg, JSON.stringify(config));
    const r = await lineage(root, "work/quote.md", "--strict");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/\[acme not read: 'acme' declares no link to 'me' - a link is live only when both brains declare it\]/);
  });

  it("reads past the export cap: the 61st shared concept is still followed", async () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 61; i++) many[`a/n${String(i).padStart(2, "0")}.md`] = fm(["type: fact", "share: [me]"]);
    const root = await pair({ ...many, "zz/last.md": fm(["type: fact", "title: Last", "share: [me]"]) });
    const file = path.join(root, "brain-me/bundle/work/plan.md");
    await writeFile(file, quote("{ id: last, resource: brain://acme/zz/last.md, x-animamesh-role: evidence }"));
    expect((await lineage(root, "work/plan.md")).out).toMatch(/brain:\/\/acme\/zz\/last\.md {2}\[shared by acme\]/);
  });

  it("brains counts references in frontmatter too, once per file and target", async () => {
    const root = await pair();
    const file = path.join(root, "brain-me/bundle/work/plan.md");
    await writeFile(file, fm(["type: proposal", 'mirror-of: "brain://acme/facts/rate.md"', "sources:", "  - { id: secret, resource: brain://acme/facts/secret.md }"], "See brain://acme/facts/secret.md."));
    const c = capture();
    await main(["brains", "--instance", path.join(root, "brain-me")], c.io);
    expect(c.out()).toContain("Cross-brain references: 3 found, 1 unresolvable from here");
    expect(c.out()).toMatch(/brains\/ref-not-shared @ work\/plan\.md - brain:\/\/acme\/facts\/secret\.md is not shared/);
  });
});

describe("cross-brain lineage: path rules inside a shared view", () => {
  it("never applies the pre-0.3 root fallback across a link", async () => {
    // facts/rate.md cites `policy.md`: by the current rules that is facts/policy.md, which is not shared.
    // A shared root policy.md must not be picked up in its place.
    const view = shared({
      "facts/rate.md": fm(["type: fact", "sources:", "  - { id: policy, resource: policy.md, x-animamesh-role: guidance }"]),
      "policy.md": fm(["type: fact", "title: Root policy"]),
    });
    const bundle = await home({ "work/quote.md": quote("{ id: rate, resource: brain://acme/facts/rate.md, x-animamesh-role: evidence }") });
    const text = formatLineage(bundle, "work/quote.md", 4, lineageIndex(bundle, linkedTo(view)));
    expect(text).toMatch(/<- guidance: policy\.md {2}\[not shared with this brain \(or does not exist\)\]/);
    expect(text).not.toContain("Root policy");
  });
});
