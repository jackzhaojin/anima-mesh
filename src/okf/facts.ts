import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept, isConcept } from "./bundle-core.js";
import type { Frontmatter } from "./frontmatter.js";
import { asList, isAbsent, isDateOnly, isOkfDateTime, isPreV03, isReservedFile, lifecycle, LINEAGE_ROLE_KEY, scalarText } from "./trust.js";

export { scalarText };

/**
 * Dated facts and successors (v3.2.0, "traceable memory"). Pure and
 * Workers-safe: lineage, conformance, migrate, upgrade-check and the
 * agent's reads all derive the same answers from the same helpers.
 *
 * ```yaml
 * date: 2026-12-01                  # the as-of: when the fact was true or observed
 * x-animamesh-history:              # the values it had before, oldest first
 *   - { as_of: 2026-10-01, was: "Rate 140 per hour", sources: [rate-card-2026] }
 * sources:
 *   - { id: rate, resource: /facts/rate-card.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-12-01 }
 *   - { id: report, resource: "https://example.org/r.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-12-01 }
 * ```
 *
 *  - A SOURCE OF TRUTH is a concept with no `memory-layer` whose type is in
 *    the configured list (default fact, reference, event, decision), plus
 *    any concept another concept cites as `evidence`. A layered note
 *    (working, episodic, semantic memory) is never one by its type: the
 *    memory layout types every supporting note `reference`.
 *  - Its `date` is its as-of. `generated.at` stays the recorded time.
 *  - A fact that changes is edited in place; the old value goes into
 *    `x-animamesh-history`, and an edge whose `x-animamesh-as-of` is older
 *    than the cited `date` reads "fact changed since cited".
 *  - A deprecated concept's SUCCESSORS (`superseded_by`, or
 *    `x-animamesh-superseded-by` as one path or a list for a split) are
 *    followed through chains to live concepts, so lineage survives a dream.
 *
 * Nothing here gates anything by itself: conformance turns the shapes into
 * warnings (one error, after the opt-in migration), and lineage reports.
 */

/** The opt-in marker on the bundle-root index: set by `okf migrate --to 3.2 --write`, written by `init`. */
export const OKF_PROFILE_KEY = "x-animamesh-okf-profile";
export const OKF_PROFILE_3_2 = "3.2";
export const HISTORY_KEY = "x-animamesh-history";
/** On a `sources` entry: the cited concept's as-of that the citing file relied on (`YYYY-MM-DD`). */
export const AS_OF_KEY = "x-animamesh-as-of";
/** On a `sources` entry that cites an external record: when it was read (a convention in v3.2.0). */
export const READ_AT_KEY = "x-animamesh-read-at";
/** A `date` that migration inferred; a person who confirms it deletes the key. */
export const DATE_INFERRED_KEY = "x-animamesh-date-inferred";
/** One path or a list: the successors of a deprecated concept, for a split. */
export const SUPERSEDED_BY_KEY = "x-animamesh-superseded-by";
/** Why a deprecated concept has no successor (a prune). */
export const RETIRED_REASON_KEY = "x-animamesh-retired-reason";
export const MEMORY_LAYER_KEY = "memory-layer";

export const DEFAULT_SOURCE_OF_TRUTH_TYPES: readonly string[] = ["fact", "reference", "event", "decision"];

/** Successor chains end at a live concept within this many hops. */
export const MAX_SUCCESSOR_HOPS = 8;

/**
 * Every rule id v3.2 adds. In a brain without the 3.2 marker the edit hook
 * drops these findings, so an engine commit never changes what an unmarked
 * brain's hook says; the post-run verifier never fails on one.
 */
export const V32_RULES: ReadonlySet<string> = new Set([
  "animamesh/undated-truth",
  "animamesh/history",
  "animamesh/edge-date",
  "animamesh/edge-as-of",
  "animamesh/successors",
  "animamesh/footnote-no-sources",
  "animamesh/uncited-source",
  "animamesh/split-candidate",
  "animamesh/unsourced-output",
  "animamesh/intent-only-claim",
  "animamesh/actor-member",
  "animamesh/okf-config",
  // v3.2.3: a shared brain citing a brain its readers cannot be assumed to open
  "animamesh/source-not-open",
  // v3.2.4: a claim section missing its evidence, argument or what it serves;
  // a source entry naming a claim its claims file does not have
  "animamesh/claim-incomplete",
  "animamesh/claim-not-found",
]);

/**
 * A config list of type names (`okf.sourceOfTruthTypes`, `okf.outwardTypes`):
 * the non-empty string entries of an array, trimmed. Null when the value is
 * absent or not a list, so a malformed value is ignored (and reported by
 * `okfConfigIssues`), never matched as a substring or thrown on.
 */
export function typeList(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim());
}

/** Warnings for a malformed `okf.sourceOfTruthTypes` or `okf.outwardTypes` (raw config JSON). */
export function okfConfigIssues(okf: unknown): string[] {
  if (typeof okf !== "object" || okf === null) return [];
  const out: string[] = [];
  for (const key of ["sourceOfTruthTypes", "outwardTypes"]) {
    const v = (okf as Record<string, unknown>)[key];
    if (v === undefined) continue;
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !x.trim())) {
      out.push(`okf.${key} must be a list of type names, e.g. ["proposal"]; ${Array.isArray(v) ? "only its string entries count" : "it is ignored until it is a list"}`);
    }
  }
  return out;
}

// ── paths (SPEC §6) ────────────────────────────────────────────────────────

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

function resolveFrom(relPath: string, target: string): string | null {
  const parts = relPath.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join("/");
}

/**
 * Resolve a path field to a concept in the bundle (SPEC §6): a scheme is
 * external, a leading `/` is the bundle root, anything else is the file's
 * directory - with the §12.1 root fallback for a bundle that declares 0.2
 * or earlier. Whitespace marks a scope descriptor, never a path.
 */
export function resolvePathField(bundle: Bundle, fromRelPath: string, value: string): string | null {
  const v = value.trim().replace(/[#?].*$/, "");
  if (!v || SCHEME_RE.test(v) || /\s/.test(v)) return null;
  const has = (p: string | null) => (p !== null && getConcept(bundle, p) && !isReservedFile(p) ? p : null);
  if (v.startsWith("/")) return has(resolveFrom("index.md", v.slice(1)));
  const fromDir = has(resolveFrom(fromRelPath, v));
  if (fromDir) return fromDir;
  const declared = getConcept(bundle, "index.md")?.frontmatter.okf_version;
  return isPreV03(declared) ? has(resolveFrom("index.md", v)) : null;
}

/** A `sources` resource that names nothing in a bundle by design: a URL, a store path, words. */
export function isExternalResource(resource: string): boolean {
  const v = resource.trim();
  return SCHEME_RE.test(v) || /\s/.test(v) || !/\.md$/i.test(v.replace(/[#?].*$/, ""));
}

// ── dates ──────────────────────────────────────────────────────────────────

/**
 * "Dated" (v3.2): `YYYY-MM-DD`, or an RFC 3339 date-time with an offset. A
 * month alone, or a date-time without an offset, is undated.
 */
export function isDated(v: unknown): boolean {
  if (v instanceof Date) return !Number.isNaN(v.getTime());
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (isDateOnly(s)) return true;
  return /^\d{4}-\d{2}-\d{2}T/.test(s) && isOkfDateTime(s) && isDateOnly(s.slice(0, 10));
}

/** The calendar date of a dated value, as written (no time-zone math), or null. */
export function datePart(v: unknown): string | null {
  if (!isDated(v)) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return (v as string).trim().slice(0, 10);
}

/** A concept's as-of: the date part of its `date`, or null when undated. */
export function asOfDate(fm: Frontmatter): string | null {
  return datePart(fm.date);
}

/** A `sources` entry's `x-animamesh-as-of`, when it is a real `YYYY-MM-DD` date. */
export function edgeAsOf(entry: Record<string, unknown>): string | null {
  const v = entry[AS_OF_KEY];
  return typeof v === "string" && isDateOnly(v) ? v.trim() : null;
}

// ── the marker ─────────────────────────────────────────────────────────────

/** The root index's `x-animamesh-okf-profile`, as written ("3.2", or 3.2 from unquoted YAML). */
export function okfProfile(bundle: Bundle): string | null {
  const root = getConcept(bundle, "index.md");
  if (!root || root.parseError) return null;
  const v = root.frontmatter[OKF_PROFILE_KEY];
  return typeof v === "string" || typeof v === "number" ? String(v).trim() : null;
}

/** A marker value that opts into the 3.2 rules: "3.2" or later, as a string or an unquoted number. */
export function isMarker32Value(v: unknown): boolean {
  if (typeof v !== "string" && typeof v !== "number") return false;
  const m = /^(\d+)\.(\d+)$/.exec(String(v).trim());
  if (!m) return false;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major > 3 || (major === 3 && minor >= 2);
}

/** True when the bundle opted into the 3.2 rules (the marker says 3.2 or later). */
export function isMarked32(bundle: Bundle): boolean {
  return isMarker32Value(okfProfile(bundle));
}

// ── frozen, layered, sources of truth ──────────────────────────────────────

/**
 * Frozen (02, R15a): what the engine never rewrites - an `immutable` record,
 * the constitution or an inherited one, or one side of a mirrored pair.
 */
export function isFrozen(fm: Frontmatter): boolean {
  return fm.immutable === true || fm.type === "constitution" || fm.type === "inherited-constitution" || !isAbsent(fm["mirror-of"]);
}

/** Working, episodic or semantic memory: any `memory-layer` value. */
export function isLayered(fm: Frontmatter): boolean {
  return !isAbsent(fm[MEMORY_LAYER_KEY]);
}

function entries(fm: Frontmatter): Array<Record<string, unknown>> {
  return asList(fm.sources).filter(
    (s): s is Record<string, unknown> => typeof s === "object" && s !== null && !Array.isArray(s) && typeof (s as Record<string, unknown>).resource === "string",
  );
}

/** Concepts some other concept cites with `x-animamesh-role: evidence` (resolved in-bundle edges only). */
export function evidenceTargets(bundle: Bundle): Set<string> {
  const out = new Set<string>();
  for (const c of bundle.concepts) {
    if (!isConcept(c)) continue;
    for (const e of entries(c.frontmatter)) {
      if (e[LINEAGE_ROLE_KEY] !== "evidence") continue;
      const t = resolvePathField(bundle, c.relPath, e.resource as string);
      if (t && t !== c.relPath && isConcept(getConcept(bundle, t)!)) out.add(t);
    }
  }
  return out;
}

/**
 * Sources of truth by type alone (no `memory-layer`, not deprecated): what
 * `okf dream plan` never offers. Evidence-cited working notes are NOT in it:
 * a dream may absorb them, and lineage follows the successor (02, R16).
 */
export function typedSourcesOfTruth(bundle: Bundle, types: readonly string[] = DEFAULT_SOURCE_OF_TRUTH_TYPES): Set<string> {
  const out = new Set<string>();
  for (const c of bundle.concepts) {
    if (!isConcept(c) || isLayered(c.frontmatter) || lifecycle(c.frontmatter) === "deprecated") continue;
    if (types.includes(String(c.frontmatter.type))) out.add(c.relPath);
  }
  return out;
}

/**
 * The sources of truth (02, R1): non-layered concepts of the configured
 * types, plus every evidence target. `types` replaces the default list. A
 * deprecated concept is history, not a current source of truth: it is left
 * out (lineage follows its successor).
 */
export function sourcesOfTruth(bundle: Bundle, types: readonly string[] = DEFAULT_SOURCE_OF_TRUTH_TYPES): Set<string> {
  const out = new Set<string>();
  for (const p of evidenceTargets(bundle)) {
    if (lifecycle(getConcept(bundle, p)!.frontmatter) !== "deprecated") out.add(p);
  }
  for (const c of bundle.concepts) {
    if (!isConcept(c) || isLayered(c.frontmatter) || lifecycle(c.frontmatter) === "deprecated") continue;
    if (types.includes(String(c.frontmatter.type))) out.add(c.relPath);
  }
  return out;
}

// ── history ────────────────────────────────────────────────────────────────

export interface HistoryEntry {
  as_of: string;
  was: string;
  sources?: string[];
  recorded?: string;
}

/** A `sources` entry's id as the text a footnote names (`[^1]` matches `id: 1`). */
export function sourceIdOf(e: Record<string, unknown>): string | null {
  return scalarText(e.id);
}

/** The well-formed `x-animamesh-history` entries (an `as_of` date and a `was`), in file order. */
export function historyEntries(fm: Frontmatter): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const h of asList(fm[HISTORY_KEY])) {
    if (typeof h !== "object" || h === null || Array.isArray(h)) continue;
    const r = h as Record<string, unknown>;
    const was = scalarText(r.was);
    if (typeof r.as_of !== "string" || !isDateOnly(r.as_of) || was === null) continue;
    out.push({
      as_of: r.as_of.trim(),
      was,
      ...(Array.isArray(r.sources) ? { sources: r.sources.map(scalarText).filter((s): s is string => s !== null) } : {}),
      ...(typeof r.recorded === "string" ? { recorded: r.recorded } : {}),
    });
  }
  return out;
}

/**
 * The value an edge relied on: the history entry with the latest `as_of` on
 * or before the edge's as-of. Null when the cited value predates the
 * recorded history.
 */
export function valueAsOf(fm: Frontmatter, asOf: string): HistoryEntry | null {
  let best: HistoryEntry | null = null;
  for (const h of historyEntries(fm)) {
    if (h.as_of <= asOf && (best === null || h.as_of >= best.as_of)) best = h;
  }
  return best;
}

/** The R21 shape of `x-animamesh-history`, as messages (conformance reports them as `animamesh/history` warnings). */
export function checkHistory(c: Concept): string[] {
  const fm = c.frontmatter;
  const raw = fm[HISTORY_KEY];
  if (isAbsent(raw)) return [];
  const out: string[] = [];
  if (typeof raw !== "object" || raw === null) {
    return [`\`${HISTORY_KEY}\` is a list of \`{ as_of, was, sources?, recorded? }\` entries, oldest first`];
  }
  const ids = new Set(entries(fm).map(sourceIdOf).filter((x): x is string => x !== null));
  const current = asOfDate(fm);
  if (current === null) out.push(`\`${HISTORY_KEY}\` needs the concept's current \`date\` (the as-of the history leads up to)`);
  let previous: string | null = null;
  asList(raw).forEach((h, i) => {
    const at = `${HISTORY_KEY}[${i}]`;
    if (typeof h !== "object" || h === null || Array.isArray(h)) {
      out.push(`\`${at}\` must be a \`{ as_of, was }\` mapping`);
      return;
    }
    const r = h as Record<string, unknown>;
    const asOf = typeof r.as_of === "string" && isDateOnly(r.as_of) ? r.as_of.trim() : null;
    if (asOf === null) out.push(`\`${at}.as_of\` must be a YYYY-MM-DD date, got ${JSON.stringify(r.as_of)}`);
    const was = scalarText(r.was);
    if (was === null) out.push(`\`${at}.was\` must name the old value in one line`);
    else if (/\n/.test(was)) out.push(`\`${at}.was\` is one line: the old value, not its story`);
    if (!isAbsent(r.sources)) {
      for (const s0 of asList(r.sources)) {
        const s = scalarText(s0);
        if (s === null) out.push(`\`${at}.sources\` lists ids of this file's \`sources\` entries, got ${JSON.stringify(s0)}`);
        else if (!ids.has(s)) out.push(`\`${at}.sources\` names ${JSON.stringify(s)}, which matches no \`sources[].id\` here - keep the old source as a \`prior\` entry`);
      }
    }
    if (!isAbsent(r.recorded) && !(isOkfDateTime(r.recorded) && !isDateOnly(r.recorded))) {
      out.push(`\`${at}.recorded\` must be an RFC 3339 date-time with an offset, got ${JSON.stringify(r.recorded)}`);
    }
    if (asOf !== null) {
      // Equal is fine: two notes a dream merged may each have recorded a value for one date.
      if (previous !== null && asOf < previous) out.push(`\`${at}.as_of\` ${asOf} is before the entry before it (${previous}): history is oldest first`);
      if (current !== null && asOf >= current) out.push(`\`${at}.as_of\` ${asOf} is not before the concept's \`date\` ${current}: the current value lives in the body and \`date\``);
      previous = asOf;
    }
  });
  return out;
}

// ── successors ─────────────────────────────────────────────────────────────

/** The successor paths a concept names, as written: `superseded_by`, then `x-animamesh-superseded-by`. */
export function successorRefs(fm: Frontmatter): string[] {
  const out: string[] = [];
  if (typeof fm.superseded_by === "string" && fm.superseded_by.trim()) out.push(fm.superseded_by.trim());
  for (const v of asList(fm[SUPERSEDED_BY_KEY])) if (typeof v === "string" && v.trim()) out.push(v.trim());
  return [...new Set(out)];
}

export interface Successors {
  /** The live concepts the chain ends at (a split has several). Empty means retired. */
  live: string[];
  /** Successor paths that resolve to nothing (upgrade-check U9 fails them). */
  unresolved: string[];
  /** The chain came back to a concept it had already visited. */
  cycle: boolean;
  /** The chain was cut at MAX_SUCCESSOR_HOPS. */
  capped: boolean;
}

/**
 * Where a deprecated concept's knowledge lives now: its successors,
 * followed through deprecated ones to live concepts (at most
 * MAX_SUCCESSOR_HOPS, cycle-safe). Null for a concept that is not
 * deprecated (or not there).
 */
export function successors(bundle: Bundle, relPath: string): Successors | null {
  const start = getConcept(bundle, relPath);
  if (!start || start.parseError || lifecycle(start.frontmatter) !== "deprecated") return null;
  const out: Successors = { live: [], unresolved: [], cycle: false, capped: false };
  const seen = new Set([relPath]);
  let frontier: Array<{ path: string; hop: number }> = [{ path: relPath, hop: 0 }];
  while (frontier.length) {
    const next: Array<{ path: string; hop: number }> = [];
    for (const { path, hop } of frontier) {
      for (const ref of successorRefs(getConcept(bundle, path)!.frontmatter)) {
        const t = resolvePathField(bundle, path, ref);
        if (!t) {
          if (!out.unresolved.includes(ref)) out.unresolved.push(ref);
          continue;
        }
        if (seen.has(t)) {
          out.cycle = true;
          continue;
        }
        seen.add(t);
        const tc = getConcept(bundle, t)!;
        if (tc.parseError || lifecycle(tc.frontmatter) !== "deprecated") {
          out.live.push(t);
        } else if (hop + 1 >= MAX_SUCCESSOR_HOPS) {
          out.capped = true;
        } else next.push({ path: t, hop: hop + 1 });
      }
    }
    frontier = next;
  }
  return out;
}

/** A deprecated concept whose knowledge lives on in at least one live successor. */
export function isAbsorbed(bundle: Bundle, relPath: string): boolean {
  return (successors(bundle, relPath)?.live.length ?? 0) > 0;
}

/** Shape of the successor keys (v3.2, WP2): conformance reports these as `animamesh/successors` warnings. */
export function checkSuccessorKeys(c: Concept): string[] {
  const fm = c.frontmatter;
  const out: string[] = [];
  const list = fm[SUPERSEDED_BY_KEY];
  if (!isAbsent(list)) {
    if (!asList(list).every((x) => typeof x === "string" && x.trim())) out.push(`\`${SUPERSEDED_BY_KEY}\` is one path or a list of paths (a split)`);
    if (lifecycle(fm) !== "deprecated") out.push(`\`${SUPERSEDED_BY_KEY}\` has a meaning only with \`status: deprecated\``);
  }
  const reason = fm[RETIRED_REASON_KEY];
  if (!isAbsent(reason)) {
    if (typeof reason !== "string") out.push(`\`${RETIRED_REASON_KEY}\` is one line of words: why the note was retired with no successor`);
    if (lifecycle(fm) !== "deprecated") out.push(`\`${RETIRED_REASON_KEY}\` has a meaning only with \`status: deprecated\``);
    if (successorRefs(fm).length) out.push(`\`${RETIRED_REASON_KEY}\` is for a prune; this note names a successor too`);
  }
  return out;
}
