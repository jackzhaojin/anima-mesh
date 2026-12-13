import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept, isConcept } from "./bundle-core.js";
import { checkConformance } from "./conformance.js";
import {
  AS_OF_KEY,
  DATE_INFERRED_KEY,
  DEFAULT_SOURCE_OF_TRUTH_TYPES,
  HISTORY_KEY,
  MEMORY_LAYER_KEY,
  RETIRED_REASON_KEY,
  SUPERSEDED_BY_KEY,
  asOfDate,
  edgeAsOf,
  isDated,
  isFrozen,
  resolvePathField,
  sourcesOfTruth,
  successorRefs,
  successors,
  typedSourcesOfTruth,
} from "./facts.js";
import { flaggedReport } from "./lineage.js";
import { asList, generatedAt, isAbsent, lifecycle, LINEAGE_ROLE_KEY, parseActor } from "./trust.js";
import { runBundleGates, type UpgradeCheck } from "./upgrade-check.js";
import { markingsOf } from "../brains/core.js";

/**
 * Dreaming, the code half (v3.2.0, docs/dreaming.md). Agentic first: the
 * dream skill reads, groups, writes and retires; this module only GUIDES it
 * (`okf dream plan`: what may be absorbed, what never is, sizes) and GATES
 * it (`okf dream check`: a deterministic pass or fail before the commit).
 * Pure and Workers-safe; the CLI copies baselines and reads git.
 *
 * A dream folds working and episodic notes into fewer `memory-layer:
 * semantic` pages and retires them (`status: deprecated` with a successor);
 * nothing is deleted, and lineage follows the successor.
 */

const CANDIDATE_LAYERS = new Set(["working", "episodic"]);

export interface DreamCandidate {
  path: string;
  folder: string;
  layer: string;
  words: number;
  tokens: number;
  markings: string[];
  /** Concepts that cite it as `evidence`: still a candidate, lineage follows the successor. */
  citedAsEvidenceBy: number;
}

export interface DreamPlan {
  candidates: DreamCandidate[];
  /** What a dream never absorbs, counted. */
  excluded: {
    decisions: number;
    immutable: number;
    constitution: number;
    sourcesOfTruth: number;
    dreamPages: number;
    log: number;
  };
  /** Sources of truth with no valid `date` (a dream must not invent one). */
  undatedTruths: string[];
  /** Flagged edges in the bundle now (`okf lineage --flagged`). */
  flaggedEdges: number;
  /** Candidates that carry a marking: the dream page must carry the union, or split. */
  markedCandidates: number;
  sizes: { candidates: Size; bundle: Size };
}

export interface Size {
  files: number;
  words: number;
  tokens: number;
}

/** Words in a concept's body (the prose, not its frontmatter). */
export function wordsOf(body: string): number {
  return body.split(/\s+/).filter(Boolean).length;
}

/** A rough token estimate: about four characters a token. */
export function tokensOf(body: string): number {
  return Math.ceil(body.length / 4);
}

function folderOf(relPath: string): string {
  const i = relPath.lastIndexOf("/");
  return i === -1 ? "." : relPath.slice(0, i + 1);
}

/** Why a concept is never offered, or null when it is a candidate. */
export function neverOffered(c: Concept, typedTruths: ReadonlySet<string>): string | null {
  const fm = c.frontmatter;
  if (fm.type === "decision") return "decision";
  if (fm.type === "constitution" || fm.type === "inherited-constitution") return "constitution";
  if (fm.immutable === true || isFrozen(fm)) return "immutable";
  if (typedTruths.has(c.relPath)) return "source of truth";
  if (fm[MEMORY_LAYER_KEY] === "semantic") return "dream page";
  return null;
}

/**
 * `okf dream plan`: candidates by folder, what is never offered, what to
 * watch. Grouping candidates by topic is the agent's call, not code's.
 */
export function dreamPlan(bundle: Bundle, opts: { sourceOfTruthTypes?: readonly string[] } = {}): DreamPlan {
  const types = opts.sourceOfTruthTypes ?? DEFAULT_SOURCE_OF_TRUTH_TYPES;
  const typed = typedSourcesOfTruth(bundle, types);
  const cites = new Map<string, number>();
  for (const c of bundle.concepts) {
    if (!isConcept(c) || lifecycle(c.frontmatter) === "deprecated") continue;
    for (const e of asList(c.frontmatter.sources)) {
      const r = typeof e === "object" && e !== null ? (e as Record<string, unknown>) : null;
      if (!r || r[LINEAGE_ROLE_KEY] !== "evidence" || typeof r.resource !== "string") continue;
      const t = resolvePathField(bundle, c.relPath, r.resource);
      if (t && t !== c.relPath) cites.set(t, (cites.get(t) ?? 0) + 1);
    }
  }
  const plan: DreamPlan = {
    candidates: [],
    excluded: { decisions: 0, immutable: 0, constitution: 0, sourcesOfTruth: 0, dreamPages: 0, log: 0 },
    undatedTruths: [],
    flaggedEdges: flaggedReport(bundle).counts.flaggedEdges,
    markedCandidates: 0,
    sizes: { candidates: { files: 0, words: 0, tokens: 0 }, bundle: { files: 0, words: 0, tokens: 0 } },
  };
  for (const c of bundle.concepts) {
    if (c.relPath === "log.md") plan.excluded.log++;
    if (!isConcept(c)) continue;
    plan.sizes.bundle.files++;
    plan.sizes.bundle.words += wordsOf(c.body);
    plan.sizes.bundle.tokens += tokensOf(c.body);
    if (lifecycle(c.frontmatter) === "deprecated") continue;
    const why = neverOffered(c, typed);
    if (why === "decision") plan.excluded.decisions++;
    else if (why === "constitution") plan.excluded.constitution++;
    else if (why === "immutable") plan.excluded.immutable++;
    else if (why === "source of truth") plan.excluded.sourcesOfTruth++;
    else if (why === "dream page") plan.excluded.dreamPages++;
    const layer = String(c.frontmatter[MEMORY_LAYER_KEY] ?? "");
    if (why !== null || !CANDIDATE_LAYERS.has(layer)) continue;
    const markings = markingsOf(c);
    plan.candidates.push({
      path: c.relPath,
      folder: folderOf(c.relPath),
      layer,
      words: wordsOf(c.body),
      tokens: tokensOf(c.body),
      markings,
      citedAsEvidenceBy: cites.get(c.relPath) ?? 0,
    });
    if (markings.length) plan.markedCandidates++;
  }
  plan.candidates.sort((a, b) => a.folder.localeCompare(b.folder) || a.path.localeCompare(b.path));
  for (const c of plan.candidates) {
    plan.sizes.candidates.files++;
    plan.sizes.candidates.words += c.words;
    plan.sizes.candidates.tokens += c.tokens;
  }
  for (const p of [...sourcesOfTruth(bundle, types)].sort()) {
    if (!isDated(getConcept(bundle, p)!.frontmatter.date)) plan.undatedTruths.push(p);
  }
  return plan;
}

export function formatDreamPlan(plan: DreamPlan, baseline?: string): string {
  const n = (x: number) => x.toLocaleString("en-US");
  const lines = [`okf dream plan - ${plan.candidates.length} candidate note(s) (working or episodic memory), by folder`];
  if (!plan.candidates.length) {
    lines.push(
      "",
      "No candidates. A dream folds notes tagged `memory-layer: working` or `memory-layer: episodic`;",
      "if this brain's supporting notes carry no tag, tag them first (the dream skill's playbook says how).",
    );
  }
  let folder = "";
  for (const c of plan.candidates) {
    if (c.folder !== folder) {
      folder = c.folder;
      const inFolder = plan.candidates.filter((x) => x.folder === folder);
      lines.push("", `${folder} (${inFolder.length} note(s), ${n(inFolder.reduce((s, x) => s + x.words, 0))} words)`);
    }
    const notes = [
      c.layer,
      `${n(c.words)} words`,
      ...(c.markings.length ? [`marked: ${c.markings.join(", ")}`] : []),
      ...(c.citedAsEvidenceBy ? [`cited as evidence by ${c.citedAsEvidenceBy}; lineage will follow the successor`] : []),
    ];
    lines.push(`  ${c.path}  [${notes.join("; ")}]`);
  }
  const x = plan.excluded;
  lines.push(
    "",
    `Never offered: ${x.decisions} decision(s), ${x.immutable} immutable record(s), ${x.constitution} constitution(s), ` +
      `${x.sourcesOfTruth} source(s) of truth with no memory-layer, ${x.dreamPages} dream page(s) (memory-layer: semantic), and log.md.`,
  );
  if (plan.undatedTruths.length) {
    lines.push("", `Undated sources of truth (${plan.undatedTruths.length}) - never invent a date; cite them as they are:`, ...plan.undatedTruths.map((p) => `  ${p}`));
  }
  lines.push(
    "",
    `Flagged edges in the brain: ${plan.flaggedEdges} (okf lineage --flagged). A dream keeps every flag it touches.`,
    `Marked candidates: ${plan.markedCandidates}. A dream page carries the union of its notes' markings, or the marked notes get a page of their own.`,
    "",
    `Sizes: candidates ${n(plan.sizes.candidates.files)} file(s), ${n(plan.sizes.candidates.words)} words, ~${n(plan.sizes.candidates.tokens)} tokens; ` +
      `whole bundle ${n(plan.sizes.bundle.files)} file(s), ${n(plan.sizes.bundle.words)} words, ~${n(plan.sizes.bundle.tokens)} tokens.`,
  );
  if (baseline) lines.push("", `Baseline: the bundle as it is now, copied to ${baseline}`, `Before the commit: okf dream check --baseline ${baseline}`);
  return lines.join("\n");
}

// ── okf dream check ─────────────────────────────────────────────────────────

export interface DreamRule {
  id: string;
  title: string;
  fails: string[];
}

export interface DreamCheckResult {
  /** The pages this dream wrote: new `memory-layer: semantic` pages and the successors of notes it retired. */
  pages: string[];
  /** The notes it retired. */
  absorbed: string[];
  rules: DreamRule[];
  /** Upgrade-check gates U4 to U9, reused. */
  gates: UpgradeCheck[];
  ok: boolean;
}

function canon(v: unknown): string {
  const sort = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(sort);
    if (typeof x === "object" && x !== null) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort((x as Record<string, unknown>)[k])]));
    return x;
  };
  return JSON.stringify(sort(v ?? null));
}

type Entry = Record<string, unknown> & { resource: string };
function entries(c: Concept): Entry[] {
  return asList(c.frontmatter.sources).filter((s): s is Entry => typeof s === "object" && s !== null && !Array.isArray(s) && typeof (s as Entry).resource === "string");
}

/** An actor pattern: an exact actor, or a `*` wildcard (`claude-code/*`). */
function actorMatches(actor: string, pattern: string): boolean {
  const re = new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
  return re.test(actor);
}

const FOOTNOTE_REF_RE = /\[\^([^\]\s]+)\](?!:)/g;
const COUNT_RE = (word: string) => new RegExp(`(\\d[\\d,]*)\\s+${word}`, "i");

/**
 * `okf dream check`: the bundle now against the bundle before the dream.
 * Fails on any of the spec's rules (D1 to D15, D12a), and on any FAIL of
 * the reused upgrade-check gates U4 to U9.
 */
export function dreamCheck(
  before: Bundle,
  after: Bundle,
  opts: { sourceOfTruthTypes?: readonly string[]; dreamer?: string } = {},
): DreamCheckResult {
  const types = opts.sourceOfTruthTypes ?? DEFAULT_SOURCE_OF_TRUTH_TYPES;
  const b = (p: string) => getConcept(before, p);
  const a = (p: string) => getConcept(after, p);
  const live = (c: Concept | undefined) => c !== undefined && isConcept(c);

  // Which notes were retired, and which pages took them in.
  const newlyDeprecated = after.concepts
    .filter((c) => live(c) && lifecycle(c.frontmatter) === "deprecated")
    .filter((c) => {
      const old = b(c.relPath);
      return !old || lifecycle(old.frontmatter) !== "deprecated";
    })
    .map((c) => c.relPath);
  const pages = new Set<string>();
  for (const c of after.concepts) {
    if (!live(c) || lifecycle(c.frontmatter) === "deprecated" || c.frontmatter[MEMORY_LAYER_KEY] !== "semantic") continue;
    const old = b(c.relPath);
    if (!old || canon(old.frontmatter) !== canon(c.frontmatter) || old.body !== c.body) pages.add(c.relPath);
  }
  for (const p of newlyDeprecated) for (const s of successors(after, p)?.live ?? []) pages.add(s);
  const priorOn = (page: string) =>
    new Set(entries(a(page)!).filter((e) => e[LINEAGE_ROLE_KEY] === "prior").map((e) => resolvePathField(after, page, e.resource)).filter((t): t is string => t !== null));
  const absorbed = new Set(newlyDeprecated);
  const beforeCandidate = (p: string) => {
    const old = b(p);
    return old !== undefined && CANDIDATE_LAYERS.has(String(old.frontmatter[MEMORY_LAYER_KEY] ?? "")) && lifecycle(old.frontmatter) !== "deprecated";
  };
  for (const page of pages) for (const t of priorOn(page)) if (beforeCandidate(t)) absorbed.add(t);
  // Which page(s) each note went into: its live successors, and any page citing it as prior.
  const into = new Map<string, string[]>();
  for (const n of absorbed) {
    const list = new Set(successors(after, n)?.live ?? []);
    for (const page of pages) if (priorOn(page).has(n)) list.add(page);
    into.set(n, [...list].sort());
  }

  const rules: DreamRule[] = [];
  const rule = (id: string, title: string, fails: string[]) => rules.push({ id, title, fails });

  // D1 - nothing deleted, reserved files included.
  rule(
    "D1",
    "nothing deleted",
    before.concepts.filter((c) => c.relPath.endsWith(".md") && !a(c.relPath)).map((c) => `${c.relPath} existed before the dream and is gone - retire it (status: deprecated with a successor), never delete it`),
  );

  // D2 - every absorbed note is deprecated with a successor that resolves.
  const d2: string[] = [];
  const d4: string[] = [];
  for (const n of absorbed) {
    const c = a(n);
    if (!c) continue;
    if (lifecycle(c.frontmatter) !== "deprecated") {
      d2.push(`${n} is cited as prior by ${into.get(n)!.join(", ")} but is not \`status: deprecated\``);
      continue;
    }
    const refs = successorRefs(c.frontmatter);
    for (const r of refs) if (!resolvePathField(after, n, r)) d2.push(`${n}: successor ${r} does not resolve`);
    if (!refs.length && isAbsent(c.frontmatter[RETIRED_REASON_KEY])) {
      if (into.get(n)!.length) d2.push(`${n} is absorbed into ${into.get(n)!.join(", ")} but names no successor (superseded_by)`);
      else d4.push(`${n} is retired with no successor and no \`${RETIRED_REASON_KEY}\` - say why it was pruned`);
    }
  }
  rule("D2", "every absorbed note is deprecated with a successor", d2);

  // D3 - a split names every page in x-animamesh-superseded-by.
  const d3: string[] = [];
  for (const n of absorbed) {
    const targets = into.get(n)!;
    if (targets.length < 2) continue;
    const c = a(n)!;
    const listed = new Set(asList(c.frontmatter[SUPERSEDED_BY_KEY]).map((r) => (typeof r === "string" ? resolvePathField(after, n, r) : null)));
    const missing = targets.filter((t) => !listed.has(t));
    if (missing.length) d3.push(`${n} was split into ${targets.join(", ")}; \`${SUPERSEDED_BY_KEY}\` must list every page (missing: ${missing.join(", ")})`);
  }
  rule("D3", "a split lists every page in x-animamesh-superseded-by", d3);
  rule("D4", "a prune says why (x-animamesh-retired-reason)", d4);

  // D5, D6 - the page's generated is its own.
  const d5: string[] = [];
  const d6: string[] = [];
  for (const page of pages) {
    const c = a(page)!;
    const at = generatedAt(c.frontmatter);
    const mine = [...absorbed].filter((n) => into.get(n)!.includes(page));
    const latestInput = Math.max(-Infinity, ...mine.map((n) => generatedAt(b(n)?.frontmatter ?? {}) ?? -Infinity));
    const old = b(page);
    const oldAt = old ? generatedAt(old.frontmatter) : null;
    if (at === null) d5.push(`${page} has no readable \`generated.at\` - a dream page records when it was written`);
    else if (at <= latestInput) d5.push(`${page}: \`generated.at\` is not later than the notes it absorbed (copied from an input?)`);
    else if (oldAt !== null && at <= oldAt) d5.push(`${page} changed but its \`generated.at\` did not move forward`);
    const g = c.frontmatter.generated;
    const by = typeof g === "object" && g !== null && !Array.isArray(g) ? (g as Record<string, unknown>).by : undefined;
    if (typeof by !== "string" || !parseActor(by)) d6.push(`${page}: \`generated.by\` must name the dreamer as an actor, got ${JSON.stringify(by ?? null)}`);
    else if (opts.dreamer && !actorMatches(by.trim(), opts.dreamer)) d6.push(`${page}: \`generated.by\` is ${by}, not the dreamer ${opts.dreamer}`);
  }
  rule("D5", "each dream page's generated.at is fresh", d5);
  rule("D6", "each dream page's generated.by names the dreamer", d6);

  // D7 - every absorbed note is cited as prior on the page(s) it went into.
  const d7: string[] = [];
  for (const n of absorbed) {
    for (const page of successors(after, n)?.live ?? []) {
      if (pages.has(page) && !priorOn(page).has(n)) d7.push(`${page} does not cite ${n} as \`prior\``);
    }
  }
  rule("D7", "absorbed notes are cited as prior", d7);

  // D8, D12a - the originals the notes cited are cited as evidence, with an as-of no later than theirs.
  const d8: string[] = [];
  const d12a: string[] = [];
  for (const page of pages) {
    const pc = a(page)!;
    const pageEvidence = new Map<string, Entry>();
    for (const e of entries(pc)) {
      if (e[LINEAGE_ROLE_KEY] !== "evidence") continue;
      pageEvidence.set(resolvePathField(after, page, e.resource) ?? `external:${e.resource.trim()}`, e);
    }
    const mine = [...absorbed].filter((n) => into.get(n)!.includes(page));
    const originals = new Map<string, { label: string; asOf: string | null }>();
    for (const n of mine) {
      const old = b(n) ?? a(n)!;
      for (const e of entries(old)) {
        if (e[LINEAGE_ROLE_KEY] !== "evidence") continue;
        const t = resolvePathField(before, n, e.resource);
        if (t && mine.includes(t)) continue; // absorbed into the same page: its prior entry covers it
        const key = t ?? `external:${e.resource.trim()}`;
        const asOf = edgeAsOf(e);
        const seen = originals.get(key);
        originals.set(key, { label: t ?? e.resource.trim(), asOf: seen ? (seen.asOf === null ? asOf : asOf === null ? seen.asOf : asOf < seen.asOf ? asOf : seen.asOf) : asOf });
      }
    }
    for (const [key, o] of originals) {
      const e = pageEvidence.get(key);
      if (!e) {
        d8.push(`${page} does not cite ${o.label} as \`evidence\` (an absorbed note did)`);
        continue;
      }
      if (o.asOf !== null) {
        const mineAsOf = edgeAsOf(e);
        if (mineAsOf === null || mineAsOf > o.asOf) {
          d12a.push(`${page}: the evidence edge to ${o.label} carries ${mineAsOf ?? "no as-of"}, but an absorbed note relied on ${o.asOf} - keep the earliest, so a "fact changed since cited" flag survives the dream`);
        }
      }
    }
  }
  rule("D8", "the originals are cited as evidence", d8);

  // D9 - every footnote on a dream page resolves to one of its own sources.
  const d9: string[] = [];
  for (const page of pages) {
    const c = a(page)!;
    const ids = new Set(entries(c).map((e) => e.id).filter((x): x is string => typeof x === "string"));
    for (const m of c.body.matchAll(FOOTNOTE_REF_RE)) {
      if (!ids.has(m[1]!)) d9.push(`${page}: footnote [^${m[1]}] matches no \`sources[].id\` on the page`);
    }
  }
  rule("D9", "every footnote on a dream page resolves", [...new Set(d9)]);

  // D10, D11, D12 - markings, history and dates survive.
  const d10: string[] = [];
  const d11: string[] = [];
  const d12: string[] = [];
  for (const page of pages) {
    const pc = a(page)!;
    const pageMarks = new Set(markingsOf(pc));
    const history = new Set(asList(pc.frontmatter[HISTORY_KEY]).map((h) => (typeof h === "object" && h !== null ? `${String((h as Record<string, unknown>).as_of)}|${String((h as Record<string, unknown>).was)}` : "")));
    const priorAsOf = new Map<string, string | null>();
    for (const e of entries(pc)) {
      if (e[LINEAGE_ROLE_KEY] !== "prior") continue;
      const t = resolvePathField(after, page, e.resource);
      if (t) priorAsOf.set(t, edgeAsOf(e));
    }
    for (const n of [...absorbed].filter((x) => into.get(x)!.includes(page))) {
      const old = b(n) ?? a(n)!;
      for (const m of markingsOf(old)) if (!pageMarks.has(m)) d10.push(`${page} does not carry the marking ${m} of ${n}`);
      for (const h of asList(old.frontmatter[HISTORY_KEY])) {
        if (typeof h !== "object" || h === null) continue;
        const r = h as Record<string, unknown>;
        if (!history.has(`${String(r.as_of)}|${String(r.was)}`)) d11.push(`${page} lost ${n}'s history entry as_of ${String(r.as_of)} (was ${JSON.stringify(r.was)})`);
      }
      const d = asOfDate(old.frontmatter);
      if (d && priorAsOf.has(n) && priorAsOf.get(n) !== d) d12.push(`${page}: the prior entry for ${n} must record its date as \`${AS_OF_KEY}: ${d}\``);
    }
  }
  rule("D10", "a dream page carries the union of its notes' markings", d10);
  rule("D11", "every history entry survives on the dream page", d11);
  rule("D12", "each absorbed note's date is recorded on its prior entry", d12);
  rule("D12a", "evidence edges keep the earliest as-of the notes relied on", d12a);

  // D13 - nothing the plan excludes was retired or edited.
  const typed = typedSourcesOfTruth(before, types);
  const d13: string[] = [];
  const contentOf = (c: Concept) => {
    const fm = { ...c.frontmatter };
    // dating a cited original by inference is allowed (02, end of WP1)
    if (fm[DATE_INFERRED_KEY] === true) {
      delete fm.date;
      delete fm[DATE_INFERRED_KEY];
    }
    return canon(fm) + "\n" + c.body;
  };
  for (const old of before.concepts) {
    if (!isConcept(old) || lifecycle(old.frontmatter) === "deprecated") continue;
    const why = neverOffered(old, typed);
    if (why === null) continue;
    const now = a(old.relPath);
    if (!now) continue; // D1 reports it
    if (lifecycle(now.frontmatter) === "deprecated") d13.push(`${old.relPath} (${why}) was retired - a dream never absorbs it`);
    else if (contentOf(old) !== contentOf(now)) d13.push(`${old.relPath} (${why}) was edited - a dream only cites it`);
  }
  rule("D13", "nothing the plan excludes was retired or edited", d13);

  // D14 - the log gained an entry with files and words before and after, and kept every old line.
  const d14: string[] = [];
  if (pages.size || absorbed.size) {
    const oldLog = getConcept(before, "log.md")?.body ?? "";
    const newLog = getConcept(after, "log.md")?.body ?? "";
    const newLines = new Set(newLog.split("\n").map((l) => l.trimEnd()));
    const lost = oldLog.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() && !newLines.has(l));
    if (lost.length) d14.push(`log.md lost or rewrote ${lost.length} line(s) - old entries are never edited`);
    const oldLines = new Set(oldLog.split("\n").map((l) => l.trimEnd()));
    const added = newLog.split("\n").filter((l) => !oldLines.has(l.trimEnd())).join("\n");
    const before_ = /before\b[^\n]*/i.exec(added)?.[0] ?? "";
    const after_ = /after\b[^\n]*/i.exec(added)?.[0] ?? "";
    if (!added.trim()) d14.push("log.md has no entry for this dream");
    else if (!(COUNT_RE("files?").test(before_) && COUNT_RE("words?").test(before_) && COUNT_RE("files?").test(after_) && COUNT_RE("words?").test(after_))) {
      d14.push('the log entry must say files and words before and after (for example "Before: 12 files, 9,800 words. After: 3 files, 4,100 words.")');
    }
  }
  rule("D14", "the log has the dream's entry, with files and words before and after", d14);

  // D15 - no new error anywhere in the bundle: an evidence edge can turn a
  // file nobody touched into an error (02, end of WP1).
  const key = (i: { rule: string; path?: string; message: string }) => `${i.rule}|${i.path ?? ""}|${i.message}`;
  const errs = (bundle: Bundle) => checkConformance(bundle, "animamesh", { sourceOfTruthTypes: types }).issues.filter((i) => i.level === "error");
  const had = new Set(errs(before).map(key));
  rule(
    "D15",
    "no new validate error anywhere in the bundle",
    errs(after).filter((i) => !had.has(key(i))).map((i) => `${i.path ?? "(bundle)"} [${i.rule}] ${i.message}`),
  );

  const gates = runBundleGates(before, after, ["U4", "U5", "U6", "U7", "U8", "U9"]);
  return {
    pages: [...pages].sort(),
    absorbed: [...absorbed].sort(),
    rules,
    gates,
    ok: rules.every((r) => r.fails.length === 0) && gates.every((g) => g.status !== "fail"),
  };
}

export function formatDreamCheck(r: DreamCheckResult, since: string): string {
  const lines = [`okf dream check against ${since}`];
  if (!r.pages.length && !r.absorbed.length) lines.push("no dream since the baseline (no new dream page, no retired note); checking only that nothing was deleted or broken");
  else lines.push(`dream page(s): ${r.pages.join(", ") || "(none)"}`, `absorbed: ${r.absorbed.join(", ") || "(none)"}`);
  for (const rule of r.rules) {
    lines.push(`${rule.fails.length ? "FAIL" : "PASS"} ${rule.id.padEnd(4)} ${rule.title}`);
    for (const f of rule.fails) lines.push(`       FAIL ${f}`);
  }
  for (const g of r.gates) {
    lines.push(`${g.status.toUpperCase().padEnd(4)} ${g.id.padEnd(4)} ${g.title}`);
    for (const d of g.details) if (/^(FAIL|WARN) /.test(d)) lines.push(`       ${d}`);
  }
  const failed = r.rules.filter((x) => x.fails.length).length + r.gates.filter((g) => g.status === "fail").length;
  lines.push("", failed ? `FAIL - ${failed} rule(s) failed; fix and rerun before the commit` : "PASS - the dream kept lineage; commit it");
  return lines.join("\n");
}
