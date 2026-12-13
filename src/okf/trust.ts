import { isConcept, type Bundle, type Concept } from "./bundle-core.js";
import type { Frontmatter } from "./frontmatter.js";

/**
 * OKF v0.3 - provenance, trust, and lifecycle (SPEC §5, §7, §10).
 *
 * v0.2 made "where did this come from, how much should I trust it, is it
 * still current" answerable from frontmatter, for a corpus that agents keep
 * writing. This module is the CONSUMER side of those families: pure and
 * Workers-safe, so the harness, the CLI, and conformance all derive the same
 * answers from the same fields.
 *
 * ```yaml
 * generated: { by: claude-code/claude-opus-5-5, at: 2026-10-11T14:00:00-04:00 }
 * verified:  { by: human:ada, at: 2026-10-11T15:00:00-04:00 }   # or a list
 * status: deprecated                 # draft | stable | deprecated (absent = stable)
 * superseded_by: /facts/identity.md  # v0.3, with deprecated
 * stale_after: 2027-04-15T00:00:00Z  # absolute instant (a date alone = UTC midnight)
 * sources:
 *   - { id: ein-letter, resource: "onedrive:Legal/irs-ein/CP575.pdf", title: IRS CP575 notice }
 * ```
 *
 * Everything here is advisory signal, never access control (SPEC §5.3):
 * the gatekeeper does not read trust tiers, and nothing is rejected for
 * missing a family (SPEC §11).
 */

export const OKF_VERSION = "0.3";

/** The canonical home of the spec (the GoogleCloudPlatform repo was deprecated 2026-11-18). */
export const OKF_SPEC_URL = "https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md";

/**
 * SPEC §12.1: bundles that declare 0.2 or earlier, or nothing, get the
 * fallbacks (bare path fields MAY resolve from the bundle root).
 */
export function isPreV03(declared: unknown): boolean {
  if (declared === undefined || declared === null || declared === "") return true;
  const m = /^(\d+)\.(\d+)(?:\.\d+)?$/.exec(String(declared).trim());
  if (!m) return false;
  return Number(m[1]) === 0 && Number(m[2]) <= 2;
}

export type TrustTier = "unverified" | "machine-confirmed" | "human-reviewed";
export type Lifecycle = "draft" | "stable" | "deprecated";
export const LIFECYCLE_VALUES: readonly Lifecycle[] = ["draft", "stable", "deprecated"];

/** The keys OKF gives meaning to (v0.3 adds `superseded_by`). A domain must not reuse them for something else. */
export const OKF_RESERVED_KEYS = [
  "type",
  "title",
  "description",
  "resource",
  "tags",
  "sources",
  "usage_window",
  "generated",
  "verified",
  "status",
  "superseded_by",
  "stale_after",
] as const;

/**
 * AnimaMesh's medium-level lineage (docs/okf-v0.3.md#lineage): an OKF v0.3
 * extension key (§4.1) on a `sources` ENTRY that types the derivation edge
 * the entry already is. It means nothing on a concept itself.
 */
export const LINEAGE_ROLE_KEY = "x-animamesh-role";
export const LINEAGE_ROLES = ["intent", "evidence", "prior", "guidance"] as const;
export type LineageRole = (typeof LINEAGE_ROLES)[number];

export interface Actor {
  /** `other` is any `<scheme>:<id>` beyond human/process (v0.3 defines `team:`); it is never human. */
  kind: "human" | "process" | "agent" | "other";
  /** The scheme of a `<scheme>:<id>` actor (`human`, `team`, ...); absent for `<producer>/<version>`. */
  scheme?: string;
  /** The id after the scheme, or the whole `<producer>/<version>` string (agent). */
  id: string;
  raw: string;
}

/**
 * SPEC §7: `<scheme>:<id>` (human, team, process, or any other scheme) or
 * `<producer>/<version>`. Only `human:` reaches the human-reviewed tier;
 * other schemes are accepted and read as non-human. Null when it fits neither.
 */
export function parseActor(raw: unknown): Actor | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  const prefixed = /^([a-z][a-z0-9+.-]*):([^\s:/][^\s]*)$/.exec(s);
  if (prefixed) {
    const scheme = prefixed[1]!;
    const kind = scheme === "human" ? "human" : scheme === "process" ? "process" : "other";
    return { kind, scheme, id: prefixed[2]!, raw: s };
  }
  if (/^[^\s/:]+\/[^\s]+$/.test(s)) return { kind: "agent", id: s, raw: s };
  return null;
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar date in `YYYY-MM-DD` form (2026-02-30 is not one). */
export function isDateOnly(v: unknown): boolean {
  if (typeof v !== "string") return false;
  const m = DATE_ONLY_RE.exec(v.trim());
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/**
 * SPEC §5 (v0.3): a timestamp is an RFC 3339 date-time WITH an offset, or a
 * date only, which means the start of that day in UTC. A YAML timestamp the
 * parser already turned into a Date counts. A date-time without an offset
 * stays invalid.
 */
export function isOkfDateTime(v: unknown): boolean {
  if (v instanceof Date) return !Number.isNaN(v.getTime());
  if (typeof v !== "string") return false;
  if (isDateOnly(v)) return true;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(v.trim())) return false;
  return !Number.isNaN(Date.parse(v));
}

export function toInstant(v: unknown): number | null {
  if (!isOkfDateTime(v)) return null;
  if (v instanceof Date) return v.getTime();
  const s = (v as string).trim();
  const m = DATE_ONLY_RE.exec(s);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Date.parse(s);
}

/** SPEC §11.2 rule 1: null, an empty string and an empty list read as absent. */
export function isAbsent(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);
}

/** SPEC §11.2 rule 2: one item where a list is expected is a one-item list. */
/**
 * A YAML scalar as text: strings trimmed, and a bare number or boolean as
 * written (`was: 140` and `id: 1` parse as numbers, but a reader means the
 * text). Null for anything else or an empty string.
 */
export function scalarText(v: unknown): string | null {
  if (typeof v === "string") return v.trim() ? v.trim() : null;
  if ((typeof v === "number" && Number.isFinite(v)) || typeof v === "boolean") return String(v);
  return null;
}

export function asList(v: unknown): unknown[] {
  if (isAbsent(v)) return [];
  return Array.isArray(v) ? v : [v];
}

export interface Verification {
  by: string;
  at?: unknown;
}

/**
 * SPEC §5.2: a bare `{ by, at }` mapping is a one-element list, and an event
 * needs BOTH `by` and a readable `at` (v0.3); consumers ignore the rest
 * (conformance warns about them).
 */
export function verifications(fm: Frontmatter): Verification[] {
  return asList(fm.verified).filter(
    (x): x is Verification =>
      typeof x === "object" && x !== null && parseActor((x as Verification).by) !== null && toInstant((x as Verification).at) !== null,
  );
}

/**
 * SPEC §5.3 (v0.3): a verification is CURRENT when its `at` is at or after
 * `generated.at`, or when the concept records no generation. Earlier events
 * stay in the file as history ("verified before the last change") and do
 * not count toward the tier. A `generated` whose `at` cannot be read gives
 * nothing to compare against; the engine then counts no event as current
 * (the safe direction: a tier can be understated, never forged).
 */
export function currentVerifications(fm: Frontmatter): Verification[] {
  if (!recordsGeneration(fm)) return verifications(fm);
  const gen = generatedAt(fm);
  if (gen === null) return [];
  return verifications(fm).filter((v) => toInstant(v.at)! >= gen);
}

/** Verification events that predate the last content change: history, not trust. */
export function outdatedVerifications(fm: Frontmatter): Verification[] {
  const current = new Set(currentVerifications(fm));
  return verifications(fm).filter((v) => !current.has(v));
}

/** SPEC §5.3: derived from CURRENT events only, never stored. */
export function trustTier(fm: Frontmatter): TrustTier {
  const list = currentVerifications(fm);
  if (list.length === 0) return "unverified";
  return list.some((v) => parseActor(v.by)?.kind === "human") ? "human-reviewed" : "machine-confirmed";
}

/** The latest verification instant, or null. "How recently" is the latest `at` (SPEC §5.2). */
export function lastVerifiedAt(fm: Frontmatter): number | null {
  let best: number | null = null;
  for (const v of verifications(fm)) {
    const t = toInstant(v.at);
    if (t !== null && (best === null || t > best)) best = t;
  }
  return best;
}

/**
 * SPEC §5.4: absent ⇒ stable. v0.3: a value outside the vocabulary is NOT
 * stable - it reads as `unknown`, filters to current knowledge exclude it,
 * and readers show the raw value (conformance warns).
 */
export function lifecycle(fm: Frontmatter): Lifecycle | "unknown" {
  if (isAbsent(fm.status)) return "stable";
  return LIFECYCLE_VALUES.includes(fm.status as Lifecycle) ? (fm.status as Lifecycle) : "unknown";
}

/** SPEC §5.4: the replacement of a deprecated concept, if it names one. */
export function supersededBy(fm: Frontmatter): string | null {
  return typeof fm.superseded_by === "string" && fm.superseded_by.trim() ? fm.superseded_by.trim() : null;
}

/**
 * SPEC §5.5: stale when now >= stale_after. Absent or empty means no review
 * date. v0.3: a value that does not parse is never fresh, so it reads as
 * stale here and conformance reports it as malformed.
 */
export function isStale(fm: Frontmatter, now: Date = new Date()): boolean {
  if (isAbsent(fm.stale_after)) return false;
  const t = toInstant(fm.stale_after);
  return t === null || now.getTime() >= t;
}

export interface SourceEntry {
  resource: string;
  id?: string;
  title?: string;
  author?: string;
  usage_count?: number;
  last_modified?: unknown;
}

/** SPEC §5.1: the well-formed provenance entries (objects carrying `resource`); one mapping is a one-item list. */
export function provenance(fm: Frontmatter): SourceEntry[] {
  return asList(fm.sources).filter(
    (s): s is SourceEntry =>
      typeof s === "object" && s !== null && typeof (s as SourceEntry).resource === "string",
  );
}

/**
 * When the content last meaningfully changed: `generated.at`; only when
 * `generated` is absent, the v0.1 `timestamp` (Appendix B). Null when
 * neither is readable.
 */
export function generatedAt(fm: Frontmatter): number | null {
  const g = fm.generated;
  if (!isAbsent(g)) {
    return typeof g === "object" && g !== null && !Array.isArray(g) ? toInstant((g as Record<string, unknown>).at) : null;
  }
  return toInstant(fm.timestamp);
}

/** True when the concept records a generation (`generated`, or a legacy `timestamp`). */
function recordsGeneration(fm: Frontmatter): boolean {
  return !isAbsent(fm.generated) || !isAbsent(fm.timestamp);
}

export interface FamilyIssue {
  level: "warning";
  rule: string;
  path: string;
  message: string;
}

const FOOTNOTE_REF_RE = /\[\^([^\]\s]+)\](?!:)/g;

/**
 * The OKF v0.3 family shapes, checked as warnings (plus AnimaMesh's
 * lineage key). SPEC §11 makes every family
 * soft guidance: a consumer MUST NOT reject a concept for them, so neither
 * does conformance. A wrong shape is still worth saying out loud, because a
 * malformed `verified` silently reads as "unverified" everywhere downstream.
 */
export function checkFamilies(c: Concept): FamilyIssue[] {
  const fm = c.frontmatter;
  const out: FamilyIssue[] = [];
  const warn = (rule: string, message: string) => out.push({ level: "warning", rule, path: c.relPath, message });

  if (!isAbsent(fm.status) && !LIFECYCLE_VALUES.includes(fm.status as Lifecycle)) {
    warn(
      "okf/status",
      `\`status\` is the OKF lifecycle (draft | stable | deprecated), got ${JSON.stringify(fm.status)} - ` +
        "v0.3 reads an unknown value as NOT stable, so filters to current knowledge drop it; " +
        "move trust into `verified:` and domain workflow state into its own key (e.g. `stage:`)",
    );
  }

  if (!isAbsent(fm.superseded_by)) {
    if (typeof fm.superseded_by !== "string") {
      warn("okf/superseded-by", "`superseded_by` is one path to the replacing concept (SPEC §5.4)");
    } else if (lifecycle(fm) !== "deprecated") {
      warn("okf/superseded-by", "`superseded_by` has a meaning only with `status: deprecated` (SPEC §5.4)");
    }
  }

  if (!isAbsent(fm.generated)) {
    const g = fm.generated;
    if (typeof g !== "object" || g === null || Array.isArray(g)) {
      warn("okf/generated", "`generated` must be a `{ by, at }` mapping");
    } else {
      const gm = g as Record<string, unknown>;
      if (!parseActor(gm.by)) warn("okf/actor", `\`generated.by\` must be an actor (<scheme>:<id> such as human:<id> | <producer>/<version>), got ${JSON.stringify(gm.by)}`);
      if (!isAbsent(gm.at) && !isOkfDateTime(gm.at)) warn("okf/datetime", `\`generated.at\` must be an RFC 3339 date-time with an offset (or a date), got ${JSON.stringify(gm.at)}`);
      else if (isDateOnly(gm.at)) warn("okf/datetime-precision", "`generated.at` is a date only; v0.3 compares it with `verified[].at`, so write a date-time with an offset");
    }
  }

  if (!isAbsent(fm.verified)) {
    for (const v of asList(fm.verified)) {
      if (typeof v !== "object" || v === null || Array.isArray(v)) {
        warn("okf/verified", "each `verified` entry must be a `{ by, at }` mapping");
        continue;
      }
      const vm = v as Record<string, unknown>;
      if (!parseActor(vm.by)) warn("okf/actor", `\`verified[].by\` must be an actor (<scheme>:<id> such as human:<id> | <producer>/<version>), got ${JSON.stringify(vm.by)} - an event without both \`by\` and \`at\` is ignored`);
      if (!isOkfDateTime(vm.at)) warn("okf/datetime", `\`verified[].at\` must be an RFC 3339 date-time with an offset, got ${JSON.stringify(vm.at)} - an event without a readable \`at\` is ignored`);
      else if (isDateOnly(vm.at)) warn("okf/datetime-precision", "`verified[].at` is a date only; v0.3 compares it with `generated.at`, so write a date-time with an offset");
    }
  }

  if (!isAbsent(fm.stale_after) && !isOkfDateTime(fm.stale_after)) {
    warn("okf/datetime", `\`stale_after\` does not parse (RFC 3339 date-time with an offset, or a date), got ${JSON.stringify(fm.stale_after)} - v0.3 never reads it as fresh`);
  }

  const ids = new Set<string>();
  if (!isAbsent(fm.sources)) {
    if (typeof fm.sources !== "object") {
      warn("okf/sources", "`sources` is a list (or one mapping) of `{ resource, id?, title? }` entries");
    } else {
      for (const s of asList(fm.sources)) {
        if (typeof s !== "object" || s === null || typeof (s as SourceEntry).resource !== "string") {
          warn("okf/sources", `each \`sources\` entry needs a \`resource\` (a URL, a bundle path, or a scope descriptor), got ${JSON.stringify(s)}`);
          continue;
        }
        const e = s as SourceEntry;
        // String ids only, as in v3.1.0: `okf/footnote-source` is a v3.1 rule
        // and an unmarked brain's edit hook must say what it said then. The
        // v3.2 checks (claims, dream D9) read numeric ids as text.
        if (typeof e.id === "string") ids.add(e.id);
        if (!isAbsent(e.author) && !parseActor(e.author)) {
          warn("okf/actor", `\`sources[].author\` should be an actor, got ${JSON.stringify(e.author)}`);
        }
        if (!isAbsent(e.last_modified) && !isOkfDateTime(e.last_modified)) {
          warn("okf/datetime", `\`sources[].last_modified\` must be an RFC 3339 date-time with an offset, or a date`);
        }
        const role = (e as unknown as Record<string, unknown>)[LINEAGE_ROLE_KEY];
        if (!isAbsent(role) && !LINEAGE_ROLES.includes(role as LineageRole)) {
          warn("animamesh/lineage-role", `\`sources[].${LINEAGE_ROLE_KEY}\` is one of ${LINEAGE_ROLES.join(" | ")}, got ${JSON.stringify(role)}`);
        }
      }
    }
  }
  for (const m of c.body.matchAll(FOOTNOTE_REF_RE)) {
    const label = m[1]!;
    // Footnote labels are the join key into `sources` (SPEC §5.1); a label
    // with no matching id is a citation that attributes nothing.
    if (ids.size > 0 && !ids.has(label)) {
      warn("okf/footnote-source", `footnote [^${label}] matches no \`sources[].id\``);
    }
  }

  if (!isAbsent(fm[LINEAGE_ROLE_KEY])) {
    warn("animamesh/lineage-role", `\`${LINEAGE_ROLE_KEY}\` types a \`sources\` entry (an edge); on a concept it has no effect - put it on the entries that cite this concept`);
  }

  if (fm.timestamp !== undefined) {
    warn("okf/legacy-timestamp", "`timestamp` is OKF v0.1; v0.2+ records the last content change as `generated: { by, at }`");
  }
  if (/^#{1,6}\s+Citations\s*$/m.test(c.body)) {
    warn("okf/legacy-citations", "a body `# Citations` list is OKF v0.1; v0.2+ records provenance in frontmatter `sources`");
  }

  if (fm.type === "Attested Computation") {
    if (typeof fm.runtime !== "string" || !fm.runtime.trim()) {
      warn("okf/computation-runtime", "an Attested Computation must declare `runtime` (SPEC §10.2)");
    }
    const hasFence = /^#{1,6}\s+Computation\s*$/m.test(c.body);
    if (!hasFence && typeof fm.computation !== "string") {
      warn("okf/computation-body", "an Attested Computation needs a `# Computation` body block or a `computation:` path (SPEC §10.3)");
    }
  }
  return out;
}

export interface TrustDigest {
  tiers: Record<TrustTier, number>;
  lifecycle: Record<Lifecycle | "unknown", number>;
  stale: Concept[];
  drafts: Concept[];
  deprecated: Concept[];
  /** v0.3: a `status` outside the vocabulary is not stable - excluded from current knowledge. */
  unknownStatus: Concept[];
  /** Concepts carrying verification events that predate their last content change (v0.3 §5.3). */
  verifiedBeforeChange: Concept[];
  /** Concepts that declare no provenance at all (no `sources`, no `generated`). */
  unattributed: Concept[];
  total: number;
}

/** Roll the families up across a bundle - for the CLI view and the harness's ambient context. */
export function trustDigest(bundle: Bundle, now: Date = new Date()): TrustDigest {
  const d: TrustDigest = {
    tiers: { unverified: 0, "machine-confirmed": 0, "human-reviewed": 0 },
    lifecycle: { draft: 0, stable: 0, deprecated: 0, unknown: 0 },
    stale: [],
    drafts: [],
    deprecated: [],
    unknownStatus: [],
    verifiedBeforeChange: [],
    unattributed: [],
    total: 0,
  };
  for (const c of bundle.concepts) {
    if (!isConcept(c)) continue;
    d.total++;
    d.tiers[trustTier(c.frontmatter)]++;
    const life = lifecycle(c.frontmatter);
    d.lifecycle[life]++;
    if (life === "draft") d.drafts.push(c);
    if (life === "deprecated") d.deprecated.push(c);
    if (life === "unknown") d.unknownStatus.push(c);
    if (outdatedVerifications(c.frontmatter).length > 0) d.verifiedBeforeChange.push(c);
    if (isStale(c.frontmatter, now)) d.stale.push(c);
    if (provenance(c.frontmatter).length === 0 && isAbsent(c.frontmatter.generated)) d.unattributed.push(c);
  }
  return d;
}

/** SPEC §3.1: `index.md` and `log.md` are reserved at ANY level of the hierarchy. */
export function isReservedFile(relPath: string): boolean {
  const name = relPath.replace(/^.*\//, "");
  return name === "index.md" || name === "log.md";
}
