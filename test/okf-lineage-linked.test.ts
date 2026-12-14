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
    expect(cut).toMatchObject({ absorbedInto: null, via: null, replacementNotShared: true, linked: { state: "shared" } });
    expect(isFlagged(cut!)).toBe(false);
    expect(formatLineage(bundle, "work/quote.md", 4, hidden)).toMatch(/\[replaced there, and the replacement is not shared with this brain; shared by acme\]/);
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
    expect(text).toMatch(/; 3 edge\(s\) into linked brains: 2 followed, 1 ended at the border \(1 followed with no date to compare, so they stay quiet\)$/);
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
      for (const text of [r.out, r.err]) {
        expect(text).not.toContain(SECRET_TITLE);
        expect(text).not.toContain(SECRET_BODY);
        expect(text).not.toContain("2026-12-10");
      }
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

describe("cross-brain lineage: what the review of v3.2.3 found", () => {
  it("an unshared concept and a missing one print the same, byte for byte, in text and JSON", async () => {
    const root = await pair();
    const plan = path.join(root, "brain-me/bundle/work/plan.md");
    const edge = (name: string) => quote(`{ id: x, resource: brain://acme/facts/${name}.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-01-01 }`);
    const outputs: string[] = [];
    for (const name of ["secret", "absent"]) {
      await writeFile(plan, edge(name));
      for (const args of [["work/plan.md"], ["work/plan.md", "--json"], ["--flagged"], ["--flagged", "--json"]]) {
        const r = await lineage(root, ...args);
        outputs.push((r.out + r.err).replaceAll(name, "NAME"));
      }
    }
    expect(outputs.slice(0, 4)).toEqual(outputs.slice(4));
  });

  it("a link that cannot be read is named in fixed words: no error text, no path, nothing from the other side's config", async () => {
    const root = await pair();
    const cfg = path.join(root, "brain-acme/animamesh.config.json");
    // the other side's link map is invalid, and names a brain this one was never told about
    const config = JSON.parse(await readFile(cfg, "utf8"));
    config.links = [{ id: "hidden-partner", relation: "peer-of" }, { id: "hidden-partner", relation: "peer-of" }];
    await writeFile(cfg, JSON.stringify(config));
    const invalid = await lineage(root, "work/quote.md", "--json");
    expect(invalid.code).toBe(0);
    expect(invalid.out + invalid.err).not.toContain("hidden-partner");
    expect(invalid.out).toContain("that brain's link config is invalid");
    // the other checkout's config does not even parse: lineage of this brain still works
    await writeFile(cfg, "{ not json");
    const broken = await lineage(root, "work/quote.md");
    expect(broken.code).toBe(0);
    expect(broken.out).toMatch(/\[acme not read: (that brain could not be read this run|not reachable on this tier - no brain found at \.\.\/brain-acme)\]/);
    expect(broken.out + broken.err).not.toMatch(/JSON|Expected|brain-acme\/bundle/);
  });

  it("an invalid link map in this brain reads no link, says so, and never breaks a local trace", async () => {
    const root = await pair();
    const cfg = path.join(root, "brain-me/animamesh.config.json");
    for (const links of [[null], {}, [{ id: 42, repo: "a/b" }]]) {
      const config = JSON.parse(await readFile(cfg, "utf8"));
      config.links = links;
      await writeFile(cfg, JSON.stringify(config));
      const r = await lineage(root, "work/quote.md");
      expect(r.code, r.err).toBe(0);
      expect(r.out).toMatch(/\[acme not read: this brain's link config is invalid - run `anima-mesh validate`\]/);
    }
  });

  it("a materialized parent constitution is followed, and neither brains nor --flagged reports it", async () => {
    const root = await makeTree({
      ...instance(
        "brain-team",
        { brain: { id: "team", kind: "team", name: "Team" }, links: [{ id: "org", relation: "child-of", localPath: "../brain-org" }] },
        { "constitution.md": concept("constitution", { immutable: true }, "# Team law\n") },
      ),
      ...instance(
        "brain-org",
        { brain: { id: "org", kind: "org", name: "Org" }, links: [{ id: "team", relation: "parent-of", localPath: "../brain-team" }] },
        { "constitution.md": concept("constitution", { immutable: true, "gated-actions": ["wire-transfer"] }, "# Org law\n") },
      ),
    });
    roots.push(root);
    const team = path.join(root, "brain-team");
    const sync = capture();
    expect(await main(["brains", "sync", "--instance", team], sync.io), sync.err()).toBe(0);
    const brains = capture();
    await main(["brains", "--instance", team], brains.io);
    expect(brains.out()).not.toMatch(/ref-not-shared|ref-unlinked/);
    const one = capture();
    expect(await main(["okf", "lineage", "inherited/org/constitution.md", "--instance", team], one.io)).toBe(0);
    expect(one.out()).toMatch(/brain:\/\/org\/constitution\.md.*\[shared by org\]/);
    const all = capture();
    await main(["okf", "lineage", "--flagged", "--instance", team], all.io);
    expect(all.out()).not.toMatch(/end at the border/);
    expect(all.out()).toMatch(/1 edge\(s\) into linked brains: 1 followed, 0 ended at the border/);
  });

  it("a shared file whose name holds '#' is named whole in 'built on it', and never crashes the trace", async () => {
    const bundle = await home({ "work/local.md": fm(["type: fact", "title: Local"]) });
    const view = shared({ "notes/c#-tips.md": fm(["type: reference", "sources:", "  - { id: l, resource: brain://me/work/local.md, x-animamesh-role: evidence }"]) });
    const index = lineageIndex(bundle, linkedTo(view));
    expect(linkedDownstream(index, "work/local.md")).toEqual([{ brain: "acme", relPath: "notes/c#-tips.md", role: "evidence" }]);
    expect(formatLineage(bundle, "work/local.md", 3, index)).toContain("-> brain://acme/notes/c#-tips.md (as evidence)");
  });

  it("inside a linked brain's node, a successor is named with its brain, and a note replaced out of sight never reads 'retired'", async () => {
    const view = shared({
      "facts/rate.md": fm(["type: fact", "title: Rate", "sources:", "  - { id: old, resource: ../notes/old.md, x-animamesh-role: evidence }", "  - { id: gone, resource: ../notes/gone.md, x-animamesh-role: evidence }"]),
      "notes/old.md": fm(["type: reference", "status: deprecated", "superseded_by: ../topics/pricing.md"]),
      "notes/gone.md": fm(["type: reference", "status: deprecated", "superseded_by: ../topics/hidden.md"]),
      "topics/pricing.md": fm(["type: reference", "title: Pricing"]),
    });
    // this brain has a topics/pricing.md of its own: the names must not be confused
    const bundle = await home({
      "topics/pricing.md": fm(["type: reference", "title: Mine"]),
      "work/quote.md": quote("{ id: rate, resource: brain://acme/facts/rate.md, x-animamesh-role: evidence }"),
    });
    const text = formatLineage(bundle, "work/quote.md", 4, lineageIndex(bundle, linkedTo(view)));
    expect(text).toContain("<- evidence: brain://acme/notes/old.md  [absorbed into brain://acme/topics/pricing.md]");
    expect(text).toContain("=> brain://acme/topics/pricing.md - Pricing");
    expect(text).toContain("<- evidence: brain://acme/notes/gone.md  [replaced there, and the replacement is not shared with this brain]");
    expect(text).not.toMatch(/retired/);
    expect(text).not.toContain("Mine");
  });

  it("a retired concept of this brain reached from a linked one still reads 'retired'", async () => {
    const view = shared({ "facts/rate.md": fm(["type: fact", "sources:", "  - { id: ask, resource: brain://me/asks/old.md, x-animamesh-role: evidence }"]) });
    const bundle = await home({
      "asks/old.md": fm(["type: reference", "status: deprecated", "superseded_by: nowhere.md"]),
      "work/quote.md": quote("{ id: rate, resource: brain://acme/facts/rate.md, x-animamesh-role: evidence }"),
    });
    expect(formatLineage(bundle, "work/quote.md", 4, lineageIndex(bundle, linkedTo(view)))).toContain("<- evidence: brain://me/asks/old.md  [retired; in this brain]");
  });

  it("counts: a flagged edge is never also 'no date to compare', and a broken reference to this brain is not an edge into a linked one", async () => {
    const view = shared({
      "notes/call.md": fm(["type: reference", "date: 2026-09-01", "status: deprecated", "superseded_by: ../topics/pricing.md"]),
      "facts/rate.md": rate(),
      "topics/pricing.md": fm(["type: reference", "sources:", '  - { id: rate, resource: ../facts/rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: "2026-10-01T10:00:00Z" }']),
    });
    const bundle = await home({
      // no generated.at, no as-of, no snapshot: flagged all the same, through the page that absorbed the note
      "work/a.md": fm(["type: proposal", "sources:", "  - { id: call, resource: brain://acme/notes/call.md, x-animamesh-role: evidence }"]),
      "work/b.md": fm(["type: proposal", "sources:", "  - { id: gone, resource: brain://me/facts/gone.md, x-animamesh-role: evidence }"]),
      "work/c.md": fm(["type: proposal", "sources:", "  - { id: a, resource: brain://me/work/a.md, x-animamesh-role: evidence }"]),
    });
    const index = lineageIndex(bundle, linkedTo(view));
    const report = flaggedReport(bundle, index);
    expect(report.flagged.map((f) => f.path)).toEqual(["work/a.md"]);
    expect(report.counts.crossBrain).toEqual({ followed: 1, unfollowed: 0, undated: 0 });
    expect(report.unfollowed).toEqual([]);
    // the long way of writing a local path is a local edge both ways: upstream and "built on it"
    expect(report.builtOn.map((b) => b.path)).toEqual(["work/c.md"]);
    expect(formatLineage(bundle, "work/a.md", 2, index)).toMatch(/built on it:\n {2}-> work\/c\.md \(as evidence\)/);
  });

  it("a shared root index that declares an old version does not bring the root fallback back", async () => {
    const view = sharedBundle("acme", [
      { relPath: "index.md", type: "", content: `---\nokf_version: "0.2"\n---\n\n# Index\n` },
      { relPath: "facts/rate.md", type: "fact", content: fm(["type: fact", "sources:", "  - { id: policy, resource: policy.md, x-animamesh-role: guidance }"]) },
      { relPath: "policy.md", type: "fact", content: fm(["type: fact", "title: Root policy"]) },
    ]);
    const bundle = await home({ "work/quote.md": quote("{ id: rate, resource: brain://acme/facts/rate.md, x-animamesh-role: evidence }") });
    const text = formatLineage(bundle, "work/quote.md", 4, lineageIndex(bundle, linkedTo(view)));
    expect(text).toMatch(/<- guidance: policy\.md {2}\[not shared with this brain \(or does not exist\)\]/);
    expect(text).not.toContain("Root policy");
  });
});

describe("a shared brain's lineage rests only on what every reader can open (v3.2.3)", () => {
  const talk = fm(["type: event", "title: Talk", "share: [groups]", "date: 2026-08-04"]);
  async function trio() {
    const root = await makeTree({
      ...instance(
        "brain-me",
        { identity: { principal: { name: "Me" } }, brain: { id: "me", kind: "person", name: "Me" }, links: [{ id: "acme", relation: "member-of", localPath: "../brain-acme" }] },
        { "constitution.md": concept("constitution", { immutable: true }, "# C\n"), "talks/t.md": talk, "work/plan.md": quote(RATE_EDGE) },
      ),
      ...instance(
        "brain-acme",
        {
          brain: { id: "acme", kind: "org", name: "Acme" },
          links: [
            { id: "me", relation: "has-member", localPath: "../brain-me" },
            { id: "team", relation: "parent-of", localPath: "../brain-team" },
          ],
        },
        {
          "constitution.md": concept("constitution", { immutable: true }, "# C\n"),
          "facts/rate.md": rate("2026-12-01", "2026-12-01T10:00:00Z", ["share: [me, team]"]),
          "facts/down.md": fm(["type: fact", "date: 2026-08-06", "sources:", "  - { id: t, resource: brain://me/talks/t.md, x-animamesh-role: evidence }", "  - { id: u, resource: brain://team/notes/n.md }"]),
          "decisions/old.md": fm(["type: decision", "immutable: true", "date: 2026-08-06", "sources:", "  - { id: t, resource: brain://me/talks/t.md }"]),
        },
      ),
      ...instance(
        "brain-team",
        { brain: { id: "team", kind: "team", name: "Team" }, links: [{ id: "acme", relation: "child-of", localPath: "../brain-acme" }] },
        { "constitution.md": concept("constitution", { immutable: true }, "# C\n"), "work/quote.md": quote(RATE_EDGE) },
      ),
    });
    roots.push(root);
    return root;
  }
  const validateOut = async (dir: string) => {
    const c = capture();
    await main(["validate", dir], c.io);
    return c.out() + c.err();
  };

  it("warns a shared brain that cites a member's brain or a brain it contains; frozen records are left alone", async () => {
    const root = await trio();
    const out = await validateOut(path.join(root, "brain-acme"));
    const hits = out.split("\n").filter((l) => l.includes("animamesh/source-not-open"));
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatch(/@ facts\/down\.md — a source rests on brain:\/\/me\/talks\/t\.md, in a member's own brain: a reader of this org brain cannot be assumed to open it/);
    expect(hits[1]).toMatch(/brain:\/\/team\/notes\/n\.md, in a brain this one contains/);
    expect(out).not.toMatch(/source-not-open @ decisions\/old\.md/);
  });

  it("says nothing to a person's brain or a child brain citing upward, and lineage still follows both", async () => {
    const root = await trio();
    for (const id of ["me", "team"]) {
      expect(await validateOut(path.join(root, `brain-${id}`))).not.toContain("source-not-open");
      const c = capture();
      const file = id === "me" ? "work/plan.md" : "work/quote.md";
      expect(await main(["okf", "lineage", file, "--instance", path.join(root, `brain-${id}`), "--strict"], c.io)).toBe(1);
      expect(c.out()).toMatch(/brain:\/\/acme\/facts\/rate\.md {2}\[upstream changed since; fact changed since cited.*shared by acme\]/);
    }
  });

  it("tells the agent the same in words: cite upward, read a member's brain as context only", async () => {
    const root = await trio();
    for (const dir of ["brain-acme", "brain-me"]) {
      await writeFile(
        path.join(root, dir, "bundle/agents/hub.md"),
        concept("agent", { name: "hub", level: "L1", model: "fake", harness: "fake", heartbeat: "daily", whitelist: [], "context-sources": ["brains"], commercial: false }, "# Hub\n\nReport.\n"),
      ).catch(async () => {
        const { mkdir } = await import("node:fs/promises");
        await mkdir(path.join(root, dir, "bundle/agents"), { recursive: true });
        await writeFile(
          path.join(root, dir, "bundle/agents/hub.md"),
          concept("agent", { name: "hub", level: "L1", model: "fake", harness: "fake", heartbeat: "daily", whitelist: [], "context-sources": ["brains"], commercial: false }, "# Hub\n\nReport.\n"),
        );
      });
    }
    const org = capture();
    expect(await main(["prompt", "hub", "--instance", path.join(root, "brain-acme")], org.io), org.err()).toBe(0);
    expect(org.out()).toMatch(/### `me` - .*\n\nCONTEXT ONLY\. Never list `brain:\/\/me\/\.\.\.` as a source in this brain/);
    expect(org.out()).toContain("propose that its owner CONTRIBUTE A COPY");
    const me = capture();
    expect(await main(["prompt", "hub", "--instance", path.join(root, "brain-me")], me.io), me.err()).toBe(0);
    expect(me.out()).toMatch(/### `acme` - .*\n\nYou may cite these as sources \(`brain:\/\/acme\/<path>`\)/);
  });
});

describe("the direction rule, what a second review found untested (v3.2.3)", () => {
  const down = (id: string, extra: string[] = []) => fm(["type: fact", "date: 2026-08-06", ...extra, "sources:", `  - { id: t, resource: brain://${id}/notes/n.md, x-animamesh-role: evidence }`]);
  async function peers(kind: "person" | "org") {
    const root = await makeTree({
      ...instance(
        "brain-a",
        { identity: { principal: { name: "A" } }, brain: { id: "a", kind, name: "A" }, links: [{ id: "b", relation: "peer-of", localPath: "../brain-b" }] },
        {
          "constitution.md": concept("constitution", { immutable: true }, "# C\n"),
          "facts/live.md": down("b"),
          "facts/retired.md": down("b", ["status: deprecated"]),
          "facts/mirror.md": down("b", ['mirror-of: "brain://b/notes/n.md"']),
          "decisions/frozen.md": down("b", ["immutable: true"]),
        },
      ),
      ...instance("brain-b", { brain: { id: "b", kind: "person", name: "B" }, links: [{ id: "a", relation: "peer-of", localPath: "../brain-a" }] }, { "constitution.md": concept("constitution", { immutable: true }, "# C\n") }),
    });
    roots.push(root);
    return path.join(root, "brain-a");
  }
  const run = async (...args: string[]) => {
    const c = capture();
    const code = await main(args, c.io);
    return { code, text: c.out() + c.err() };
  };

  it("a person's brain may cite a peer; a shared brain may not, and only its live, unfrozen files are warned", async () => {
    expect((await run("validate", await peers("person"))).text).not.toContain("source-not-open");
    const org = (await run("validate", await peers("org"))).text.split("\n").filter((l) => l.includes("animamesh/source-not-open"));
    expect(org).toHaveLength(1);
    expect(org[0]).toMatch(/@ facts\/live\.md — a source rests on brain:\/\/b\/notes\/n\.md, in a peer brain: a reader of this org brain/);
  });

  it("validate reports a malformed link map instead of crashing on it", async () => {
    const dir = await peers("org");
    const cfg = path.join(dir, "animamesh.config.json");
    for (const links of [[null], {}, [{ id: 42 }]]) {
      const config = JSON.parse(await readFile(cfg, "utf8"));
      config.links = links;
      config.identity.members = [{ id: "a", name: "A", role: "owner", brain: "elsewhere" }];
      await writeFile(cfg, JSON.stringify(config));
      const r = await run("validate", dir);
      expect(r.text).toContain("brains/config");
      expect(r.text).not.toMatch(/TypeError|is not iterable|Cannot read properties/);
    }
  });

  it("a member's brain that could not be read is still named context only", async () => {
    const dir = await peers("org");
    const cfg = path.join(dir, "animamesh.config.json");
    const config = JSON.parse(await readFile(cfg, "utf8"));
    config.links = [{ id: "gone", relation: "has-member", localPath: "../brain-gone" }];
    await writeFile(cfg, JSON.stringify(config));
    const { mkdir } = await import("node:fs/promises");
    await mkdir(path.join(dir, "bundle/agents"), { recursive: true });
    await writeFile(
      path.join(dir, "bundle/agents/hub.md"),
      concept("agent", { name: "hub", level: "L1", model: "fake", harness: "fake", heartbeat: "daily", whitelist: [], "context-sources": ["brains"], commercial: false }, "# Hub\n\nReport.\n"),
    );
    const r = await run("prompt", "hub", "--instance", dir);
    expect(r.code, r.text).toBe(0);
    expect(r.text).toMatch(/### `gone` - NOT READ[\s\S]*CONTEXT ONLY\. Never list `brain:\/\/gone\/\.\.\.` as a source in this brain/);
  });
});

