import type { Bundle, Concept } from "./bundle-core.js";
import { conceptsByType, getConcept, isConcept } from "./bundle-core.js";
import { checkSchemas } from "./schema.js";
import { asList, checkFamilies, isAbsent, isDateOnly, isPreV03, isReservedFile, lifecycle, LINEAGE_ROLE_KEY, OKF_VERSION } from "./trust.js";
import {
  AS_OF_KEY,
  checkHistory,
  checkSuccessorKeys,
  DEFAULT_SOURCE_OF_TRUTH_TYPES,
  edgeAsOf,
  evidenceTargets,
  isDated,
  isFrozen,
  isLayered,
  isMarked32,
  READ_AT_KEY,
  resolvePathField,
  sourcesOfTruth,
  V32_RULES,
} from "./facts.js";

export { V32_RULES };
import { checkLog } from "./log.js";
import { isoDatePath } from "./iso-dates.js";
import { conflictCopies, portabilityIssues } from "../instance/storage-core.js";
import { checkClaims } from "./claims.js";
import { EFFORTS } from "../providers/types.js";

/**
 * Conformance profiles:
 *  - `okf`       - OKF v0.3 (SPEC §11): every frontmatter block parses. A
 *                  `.md` without frontmatter or `type` is not a concept and
 *                  is a warning (§3.2), not an error. `index.md`/`log.md` are
 *                  reserved at any level and are NOT concepts; their §8/§9
 *                  structure, the provenance/trust/lifecycle families (§5),
 *                  path fields (§6.2) and the declared `okf_version` are
 *                  checked as warnings - the spec makes them soft guidance a
 *                  consumer must not reject on.
 *  - `animamesh` - okf plus the engine's operating requirements: every `.md`
 *                  in the bundle is a concept (errors), root
 *                  index.md + log.md present, a constitution concept marked
 *                  immutable, dated decisions/events, agent chokepoint fields.
 *
 * The same check validates a hand-built brain and the output of `init` —
 * the engine is tested by the same act that demos it.
 */
export type ConformanceProfile = "okf" | "animamesh";

export interface ConformanceIssue {
  level: "error" | "warning";
  rule: string;
  path?: string;
  message: string;
}

export interface ConformanceReport {
  ok: boolean;
  profile: ConformanceProfile;
  issues: ConformanceIssue[];
  conceptCount: number;
}

/** Folders below the bundle root: area, year or topic, one more level. */
export const MAX_LAYOUT_DEPTH = 3;
const YEAR_DIR_RE = /^\d{4}$/;

const LINK_RE = /\[[^\]]*\]\(([^)#?]+\.md)(?:[#?][^)]*)?\)/g;

/** SPEC §8.1: the bundle-root index may carry bundle metadata and extension keys. */
export const ROOT_INDEX_KEYS = ["okf_version", "title", "description", "license"] as const;

/** Files OKF expects to sit in a bundle without being concepts (SPEC §3.2 rule 2). */
const NON_CONCEPT_NAMES = new Set(["README.md", "AGENTS.md", "CLAUDE.md", "SKILL.md", "CONTRIBUTING.md"]);

/** `Area/sub/file.pdf`: no scheme, no whitespace, a folder and an extension. */
const STORE_PATH_RE = /^[^\s/.][^\s]*\/[^\s]+\.[A-Za-z0-9]{2,5}$/;

/** A path-field value that carries a URI scheme (`https:`, `brain:`, `gdrive:` ...) is external (SPEC §6 rule 1). */
const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

/**
 * The path fields of SPEC §6.2 that a concept carries, as [label, value]
 * pairs. `sources[].resource` may be a scope descriptor rather than a path;
 * the caller decides (whitespace means descriptor).
 */
function pathFields(fm: Record<string, unknown>): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const add = (label: string, v: unknown) => {
    if (typeof v === "string" && v.trim()) out.push([label, v.trim()]);
  };
  add("resource", fm.resource);
  add("superseded_by", fm.superseded_by);
  add("computation", fm.computation);
  for (const key of ["executor", "attester"]) {
    const m = fm[key];
    if (typeof m === "object" && m !== null && !Array.isArray(m)) add(`${key}.resource`, (m as Record<string, unknown>).resource);
  }
  for (const s of asList(fm.sources)) {
    if (typeof s === "object" && s !== null) add("sources[].resource", (s as Record<string, unknown>).resource);
  }
  return out;
}

/**
 * How R4 verifies a relative .md link. Default: pure bundle-membership —
 * resolve against the concept's relPath and require the target to be a
 * concept in this bundle (links escaping the bundle root are skipped: the
 * bundle cannot see outside itself remotely). Disk-backed callers may pass
 * an fs checker for full fidelity.
 */
export type LinkChecker = (concept: Concept, target: string) => boolean;

/** POSIX-only resolve of `target` against the directory of `relPath`; null if it escapes the root. */
function resolveRel(relPath: string, target: string): string | null {
  const baseParts = relPath.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (baseParts.length === 0) return null;
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return baseParts.join("/");
}

function membershipChecker(bundle: Bundle): LinkChecker {
  const relPaths = new Set(bundle.concepts.map((c) => c.relPath));
  return (concept, target) => {
    const resolved = resolveRel(concept.relPath, target);
    return resolved === null ? true : relPaths.has(resolved);
  };
}

export interface ConformanceOptions {
  linkExists?: LinkChecker;
  /** The brain's `okf.sourceOfTruthTypes` (v3.2); absent means the default list. */
  sourceOfTruthTypes?: readonly string[];
  /** The brain's `okf.outwardTypes` (v3.2): outward outputs the claims checks cover. */
  outwardTypes?: readonly string[];
}

export function checkConformance(bundle: Bundle, profile: ConformanceProfile = "okf", opts: ConformanceOptions = {}): ConformanceReport {
  const linkExists = opts.linkExists ?? membershipChecker(bundle);
  const issues: ConformanceIssue[] = [];
  const err = (rule: string, message: string, p?: string) =>
    issues.push({ level: "error", rule, message, path: p });
  const warn = (rule: string, message: string, p?: string) =>
    issues.push({ level: "warning", rule, message, path: p });

  // R1/R2 - reserved files (SPEC §3.1, §8, §9): structure, not concepts.
  for (const c of bundle.concepts.filter((x) => isReservedFile(x.relPath))) {
    if (c.parseError) {
      err("okf/frontmatter-parse", `frontmatter failed to parse: ${c.parseError}`, c.relPath);
      continue;
    }
    if (c.relPath.endsWith("log.md")) {
      for (const i of checkLog(c.body, { hadFrontmatter: !c.missingFrontmatter })) warn(i.rule, i.message, c.relPath);
      continue;
    }
    const keys = Object.keys(c.frontmatter);
    const isRoot = c.relPath === "index.md";
    const extra = keys.filter((k) => !(isRoot && ((ROOT_INDEX_KEYS as readonly string[]).includes(k) || k.startsWith("x-"))));
    if (extra.length > 0) {
      warn(
        "okf/index-frontmatter",
        isRoot
          ? `the bundle-root index carries only bundle metadata (${ROOT_INDEX_KEYS.join(", ")}) and x- extension keys (found: ${extra.join(", ")})`
          : `index files below the root carry no frontmatter (found: ${extra.join(", ")})`,
        c.relPath,
      );
    }
  }
  const rootIndex = getConcept(bundle, "index.md");
  const declared = rootIndex && !rootIndex.parseError ? rootIndex.frontmatter.okf_version : undefined;
  // SPEC §12.1: a bundle that declares 0.2 or earlier, or nothing, gets the
  // bundle-root fallback for bare path fields.
  const legacyPaths = isPreV03(declared);
  if (rootIndex && !rootIndex.parseError) {
    if (isAbsent(declared)) {
      warn("okf/version", `bundle-root index.md does not declare \`okf_version: "${OKF_VERSION}"\``, "index.md");
    } else if (String(declared) !== OKF_VERSION) {
      warn(
        "okf/version",
        legacyPaths
          ? `bundle declares okf_version ${JSON.stringify(declared)}; this engine writes OKF ${OKF_VERSION} and reads older bundles with the §12.1 fallbacks - run \`anima-mesh okf migrate\``
          : `bundle declares okf_version ${JSON.stringify(declared)}; this engine reads OKF ${OKF_VERSION} (best-effort)`,
        "index.md",
      );
    }
  }

  // R3 - every frontmatter block parses (an error: SPEC §11.1). A `.md`
  // without frontmatter or `type` is not a concept (§3.2) - a warning, in
  // every profile. An AnimaMesh brain adds its own error
  // (`animamesh/untyped-md`, below): an untyped file drops out of trust,
  // staleness, schema and markings checks.
  for (const c of bundle.concepts) {
    if (isReservedFile(c.relPath)) continue;
    if (c.parseError) {
      err("okf/frontmatter-parse", `frontmatter failed to parse: ${c.parseError}`, c.relPath);
      continue;
    }
    if (c.missingFrontmatter) {
      warn("okf/frontmatter-missing", "no YAML frontmatter block, so this file is not a concept (SPEC §3.2)", c.relPath);
      continue;
    }
    if (typeof c.frontmatter.type !== "string" || c.frontmatter.type.trim() === "") {
      warn("okf/type-required", "frontmatter declares no non-empty `type`, so this file is not a concept (SPEC §3.2)", c.relPath);
    }
  }

  // R4 - markdown links resolve (warning: knowledge graphs drift, and SPEC
  // §6.1 says a broken link is not-yet-written knowledge, never malformed).
  // Bundle-relative `/x.md` links (v0.3 accepts both forms) resolve from
  // the bundle root.
  const relPaths = new Set(bundle.concepts.map((x) => x.relPath));
  for (const c of bundle.concepts) {
    if (c.parseError || (c.missingFrontmatter && !isReservedFile(c.relPath))) continue;
    for (const match of c.body.matchAll(LINK_RE)) {
      const target = match[1]!;
      if (/^[a-z]+:\/\//i.test(target)) continue;
      if (target.startsWith("/")) {
        if (!relPaths.has(target.slice(1))) warn("okf/broken-link", `bundle-relative link does not resolve: ${target}`, c.relPath);
        continue;
      }
      if (!linkExists(c, target)) {
        warn("okf/broken-link", `relative link does not resolve: ${target}`, c.relPath);
      }
    }
  }

  // R6 - the OKF provenance / trust / lifecycle / computation families.
  for (const c of bundle.concepts) {
    if (!isConcept(c)) continue;
    for (const i of checkFamilies(c)) warn(i.rule, i.message, i.path);
    // v3.2 shapes (docs/okf-v0.3.md section 7): the history of a fact that
    // changed in place, and the dates on its edges. Warnings, as every
    // family is.
    for (const m of checkHistory(c)) warn("animamesh/history", m, c.relPath);
    for (const m of checkSuccessorKeys(c)) warn("animamesh/successors", m, c.relPath);
    for (const s of asList(c.frontmatter.sources)) {
      if (typeof s !== "object" || s === null || Array.isArray(s)) continue;
      const e = s as Record<string, unknown>;
      if (!isAbsent(e[AS_OF_KEY]) && !isDateOnly(e[AS_OF_KEY])) {
        warn("animamesh/edge-date", `\`sources[].${AS_OF_KEY}\` is the cited concept's as-of, a YYYY-MM-DD date; got ${JSON.stringify(e[AS_OF_KEY])}`, c.relPath);
      }
      if (!isAbsent(e[READ_AT_KEY]) && !isDated(e[READ_AT_KEY])) {
        warn("animamesh/edge-date", `\`sources[].${READ_AT_KEY}\` is when the record was read, a YYYY-MM-DD date (or a date-time with an offset); got ${JSON.stringify(e[READ_AT_KEY])}`, c.relPath);
      }
    }
  }

  // R7 - path fields (SPEC §6.2, v0.3): a value without a leading `/`
  // resolves from the directory of its file. Only values that name a
  // concept (`.md`) are checked - assets are not loaded, and a value with
  // a scheme or with whitespace is external or a scope descriptor. A v0.2
  // bundle may still resolve a bare value from the root (§12.1), which
  // `okf migrate` rewrites to the explicit `/` form.
  const storePaths: Array<[string, string, string]> = [];
  for (const c of bundle.concepts) {
    if (!isConcept(c)) continue;
    for (const [label, value] of pathFields(c.frontmatter)) {
      if (SCHEME_RE.test(value) || /\s/.test(value)) continue;
      const target = value.replace(/[#?].*$/, "");
      if (!target.endsWith(".md")) {
        // Not a concept: an asset, or a document-store path written without
        // a scheme, which v0.3 reads as a path inside this bundle.
        // Only a disk-backed check can tell an asset from a store path.
        if (STORE_PATH_RE.test(target) && opts.linkExists && !linkExists(c, target)) storePaths.push([c.relPath, label, value]);
        continue;
      }
      if (target.startsWith("/")) {
        const fromRootAbs = resolveRel("index.md", target.slice(1));
        if (fromRootAbs === null || !relPaths.has(fromRootAbs)) warn("okf/path-field", `\`${label}\` does not resolve: ${value}`, c.relPath);
        continue;
      }
      const fromDir = resolveRel(c.relPath, target);
      if (fromDir === null || relPaths.has(fromDir)) continue; // outside the root is external (§6)
      const fromRoot = resolveRel("index.md", target);
      if (fromRoot !== null && relPaths.has(fromRoot)) {
        warn(
          "okf/path-field-root",
          legacyPaths
            ? `\`${label}\` ${value} resolves only from the bundle root (a v0.2 reading); v0.3 resolves it from this file's directory - write /${fromRoot} (\`okf migrate\` does)`
            : `\`${label}\` ${value} resolves from this file's directory in v0.3 and is missing there; did you mean /${fromRoot}?`,
          c.relPath,
        );
        continue;
      }
      warn("okf/path-field", `\`${label}\` does not resolve: ${value}`, c.relPath);
    }
  }

  // R5 - the ontology: concepts whose type declares a schema (a
  // `concept-type` concept) satisfy it. Opt-in per type; warnings unless
  // the schema says `strict: true`.
  issues.push(...checkSchemas(bundle));

  if (profile === "animamesh") {
    // A9 - every .md in a brain's bundle is a concept (v3.0.0). OKF only
    // warns (okf/frontmatter-missing, okf/type-required); a brain errors,
    // because an untyped file escapes trust, schema and markings checks.
    // The handful of names OKF expects to be non-concepts may stay bare.
    for (const c of bundle.concepts) {
      if (isReservedFile(c.relPath) || c.parseError || isConcept(c)) continue;
      const name = c.relPath.replace(/^.*\//, "");
      if (c.missingFrontmatter && NON_CONCEPT_NAMES.has(name)) continue;
      err("animamesh/untyped-md", "every Markdown file in a brain's bundle is a concept: give it frontmatter with a `type`, or move it out of the bundle", c.relPath);
    }

    // A10 - document-store paths (v3.0.0): a store file named without a
    // scheme now reads as a path in this bundle (SPEC §6). Give it the
    // store's scheme (`onedrive:Legal/letter.pdf`), or words if it is a
    // description rather than a path. docs/okf-v0.3.md#document-store-paths
    for (const [p, label, value] of storePaths) {
      warn(
        "animamesh/store-path",
        `\`${label}\` ${value} reads as a path inside this bundle and nothing is there - if it is a document-store file, write it with the store's scheme (<store>:${value}, e.g. onedrive:), or describe it in words`,
        p,
      );
    }

    // A0 - the engine reads the root index and log every run (bundle context,
    // the agent card, brains sync): OKF makes them optional, AnimaMesh does not.
    if (!getConcept(bundle, "index.md")) err("okf/index", "bundle is missing reserved index.md at its root");
    if (!getConcept(bundle, "log.md")) err("okf/log", "bundle is missing reserved log.md at its root");

    // A1 — a constitution concept exists and is marked immutable.
    const constitutions = conceptsByType(bundle, "constitution");
    if (constitutions.length === 0) {
      err("animamesh/constitution", "no concept with type `constitution` found");
    } else {
      for (const c of constitutions) {
        if (c.frontmatter.immutable !== true) {
          err("animamesh/constitution-immutable", "constitution must set `immutable: true`", c.relPath);
        }
      }
    }

    // A2 — decisions and events are dated; decisions carry a status.
    for (const c of [...conceptsByType(bundle, "decision"), ...conceptsByType(bundle, "event")]) {
      if (!hasDate(c)) err("animamesh/dated", `${c.frontmatter.type} concepts must carry a date`, c.relPath);
    }

    // A11 - every source of truth is dated (v3.2.0, docs/lineage.md#dated-facts-v32).
    // A warning until the brain opts in (the 3.2 marker on the root index,
    // set by `okf migrate --to 3.2 --write` or by init); then an error,
    // except on a frozen record, which only its owner may amend. Decisions
    // and events are A2's. The post-run verifier never fails on it.
    const marked = isMarked32(bundle);
    const types = opts.sourceOfTruthTypes ?? DEFAULT_SOURCE_OF_TRUTH_TYPES;
    const evidence = evidenceTargets(bundle);
    const truths = sourcesOfTruth(bundle, types);
    for (const p of [...truths].sort()) {
      const c = getConcept(bundle, p)!;
      const t = c.frontmatter.type;
      if (t === "decision" || t === "event" || isDated(c.frontmatter.date)) continue;
      const why = evidence.has(p) && (isLayered(c.frontmatter) || !types.includes(String(t))) ? "another concept cites it as evidence" : `type \`${String(t)}\` is a source of truth`;
      const message =
        `a source of truth carries its as-of as \`date\` (YYYY-MM-DD: when it was true or observed) - ${why}` +
        (isAbsent(c.frontmatter.date) ? "" : `; got ${JSON.stringify(c.frontmatter.date)}`) +
        (marked ? "" : " (`okf migrate --to 3.2` dates what it can)");
      if (marked && !isFrozen(c.frontmatter)) err("animamesh/undated-truth", message, p);
      else warn("animamesh/undated-truth", message, p);
    }

    // A13 - one file, one lineage (v3.2.0, docs/lineage.md): claims files,
    // outward outputs and already-footnoted files. Warnings only; older
    // prose with sources and no footnotes is never flagged.
    for (const c of bundle.concepts) {
      for (const i of checkClaims(bundle, c, opts.outwardTypes ?? [])) warn(i.rule, i.message, c.relPath);
    }

    // A12 - once a brain opts in, an evidence edge to a dated source of
    // truth records the as-of it relied on, so "fact changed since cited"
    // can fire (v3.2.0). Never an error; history and frozen citers are left
    // alone.
    if (marked) {
      for (const c of bundle.concepts) {
        if (!isConcept(c) || lifecycle(c.frontmatter) === "deprecated" || isFrozen(c.frontmatter)) continue;
        for (const s of asList(c.frontmatter.sources)) {
          if (typeof s !== "object" || s === null || Array.isArray(s)) continue;
          const e = s as Record<string, unknown>;
          if (e[LINEAGE_ROLE_KEY] !== "evidence" || typeof e.resource !== "string" || edgeAsOf(e) !== null) continue;
          const target = resolvePathField(bundle, c.relPath, e.resource);
          if (!target || !truths.has(target) || !isDated(getConcept(bundle, target)!.frontmatter.date)) continue;
          warn(
            "animamesh/edge-as-of",
            `evidence edge to ${target} has no \`${AS_OF_KEY}\`: record the as-of you relied on (its \`date\`) so a later change flags this edge`,
            c.relPath,
          );
        }
      }
    }

    // A6 - the memory layout default (docs/memory-layout.md): an area, then a
    // calendar year or a topic, then at most one more level. Warnings only:
    // flat bundles stay valid and an engine upgrade never moves files.
    // A concept the constitution links to is pinned where it is: moving it
    // would mean editing the constitution, which a refactor never does.
    const pinned = new Set<string>();
    for (const law of conceptsByType(bundle, "constitution")) {
      for (const match of law.body.matchAll(LINK_RE)) {
        const resolved = resolveRel(law.relPath, match[1]!);
        if (resolved) pinned.add(resolved);
      }
    }
    for (const c of bundle.concepts) {
      if (isReservedFile(c.relPath) || pinned.has(c.relPath)) continue;
      const dirs = c.relPath.split("/").slice(0, -1);
      if (dirs.length > MAX_LAYOUT_DEPTH) {
        warn(
          "animamesh/layout-depth",
          `${dirs.length} folders deep; the layout allows ${MAX_LAYOUT_DEPTH} (area / year-or-topic / one more level)`,
          c.relPath,
        );
      }
    }
    // A7 - storage (v2.3.7): a sync client's conflict copies are two versions
    // of one concept, and names Windows/OneDrive/SharePoint refuse will not
    // sync. Warnings, for every brain: a git brain may move to a drive later.
    for (const { path: p, reason } of conflictCopies(bundle.concepts.map((x) => x.relPath))) {
      warn("storage/conflict-copy", `${reason}: merge it into the original and delete it`, p);
    }
    for (const { path: p, problem } of portabilityIssues(bundle.concepts.map((x) => x.relPath))) {
      warn("storage/portable-name", problem, p);
    }
    for (const c of [...conceptsByType(bundle, "decision"), ...conceptsByType(bundle, "event")]) {
      if (pinned.has(c.relPath)) continue;
      if (!c.relPath.split("/").slice(0, -1).some((d) => YEAR_DIR_RE.test(d))) {
        warn(
          "animamesh/layout-year",
          `dated ${c.frontmatter.type} records file under a calendar-year folder (e.g. ${c.relPath.split("/")[0]}/2026/)`,
          c.relPath,
        );
      }
    }

    // A8 - dated names (v2.4.1) use ISO dates, `2026-10-30-slug.md`, like the
    // `date:` metadata and the log headings; `okf iso-dates` renames old ones.
    for (const c of bundle.concepts) {
      const iso = isoDatePath(c.relPath);
      if (iso !== c.relPath) {
        warn("animamesh/iso-date-name", `dated names use ISO dates: ${iso} (run \`anima-mesh okf iso-dates\`)`, c.relPath);
      }
    }

    // A3 — agent concepts declare the chokepoint fields (D14) and a valid level (D6).
    for (const c of conceptsByType(bundle, "agent")) {
      for (const field of ["model", "harness"] as const) {
        if (typeof c.frontmatter[field] !== "string" || (c.frontmatter[field] as string).trim() === "") {
          err("animamesh/agent-chokepoint", `agent concept must declare \`${field}\``, c.relPath);
        }
      }
      const level = c.frontmatter.level;
      if (level !== "L1" && level !== "L2" && level !== "L3" && level !== "L4") {
        err("animamesh/agent-level", "agent concept must declare level L1|L2|L3|L4", c.relPath);
      }
      // v3.3: a value the model has no word for is dropped, so the agent runs at its default and nobody hears of it.
      if (c.frontmatter.effort !== undefined && !(EFFORTS as readonly unknown[]).includes(c.frontmatter.effort)) {
        warn("animamesh/agent-effort", `\`effort\` is one of ${EFFORTS.join(", ")}; this one is ignored and the model's default is used`, c.relPath);
      }
      // v2.2.0: OKF v0.2 reserves `sources:` for provenance; the read-source
      // opt-in is `context-sources:`. Legacy string entries still work.
      if (Array.isArray(c.frontmatter.sources) && c.frontmatter.sources.some((x) => typeof x === "string")) {
        warn(
          "animamesh/agent-context-sources",
          "read-source opt-ins moved to `context-sources:` (OKF `sources:` is provenance) - `anima-mesh okf migrate` rewrites it",
          c.relPath,
        );
      }
    }

    // A5 - materialized ancestor constitutions (brains sync) are law the
    // gatekeeper reads: immutable, attributed, dated.
    for (const c of conceptsByType(bundle, "inherited-constitution")) {
      if (c.frontmatter.immutable !== true) {
        err("animamesh/inherited-immutable", "inherited-constitution must set `immutable: true`", c.relPath);
      }
      if (typeof c.frontmatter.from !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(c.frontmatter.from)) {
        err("animamesh/inherited-from", "inherited-constitution must name its source brain (`from: <brain-id>`)", c.relPath);
      }
      const synced = c.frontmatter.synced;
      if (!(synced instanceof Date) && !(typeof synced === "string" && /^\d{4}-\d{2}-\d{2}/.test(synced))) {
        err("animamesh/inherited-synced", "inherited-constitution must carry its `synced:` date", c.relPath);
      }
    }

    // A4 — the schedule surface, when present, is machine-readable: the due
    // decision consumes this file in code, so shape errors here are silent
    // scheduling bugs. Names are cross-checked against the roster (warning:
    // a renamed agent leaves a stale wake behind).
    const agentNames = new Set(
      conceptsByType(bundle, "agent").map((c) =>
        typeof c.frontmatter.name === "string" && c.frontmatter.name.trim()
          ? c.frontmatter.name
          : c.relPath.replace(/^.*\//, "").replace(/\.md$/, ""),
      ),
    );
    const scheduleCadences = new Set(["daily", "weekly", "monthly", "quarterly"]);
    for (const c of conceptsByType(bundle, "schedule")) {
      for (const field of ["wake", "pause"] as const) {
        const value = c.frontmatter[field];
        if (value === undefined) continue;
        if (!Array.isArray(value) || !value.every((x) => typeof x === "string")) {
          err("animamesh/schedule-shape", `\`${field}\` must be an array of agent names`, c.relPath);
          continue;
        }
        for (const name of value) {
          if (!agentNames.has(name)) warn("animamesh/schedule-unknown-agent", `\`${field}\` names unknown agent '${name}'`, c.relPath);
        }
      }
      const cadence = c.frontmatter.cadence;
      if (cadence !== undefined) {
        if (typeof cadence !== "object" || cadence === null || Array.isArray(cadence)) {
          err("animamesh/schedule-shape", "`cadence` must be a map of agent name → cadence", c.relPath);
        } else {
          for (const [name, value] of Object.entries(cadence as Record<string, unknown>)) {
            if (typeof value !== "string" || !scheduleCadences.has(value)) {
              err(
                "animamesh/schedule-cadence",
                `cadence for '${name}' must be one of ${[...scheduleCadences].join("|")}, got ${JSON.stringify(value)}`,
                c.relPath,
              );
            }
            if (!agentNames.has(name)) warn("animamesh/schedule-unknown-agent", `\`cadence\` names unknown agent '${name}'`, c.relPath);
          }
        }
      }
    }
  }

  return {
    ok: !issues.some((i) => i.level === "error"),
    profile,
    issues,
    conceptCount: bundle.concepts.length,
  };
}

function hasDate(c: Concept): boolean {
  const d = c.frontmatter.date;
  if (d instanceof Date) return true;
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) return true;
  return false;
}

export function formatReport(report: ConformanceReport): string {
  const lines: string[] = [];
  lines.push(
    `${report.ok ? "PASS" : "FAIL"} — profile=${report.profile}, ${report.conceptCount} concept(s), ` +
      `${report.issues.filter((i) => i.level === "error").length} error(s), ` +
      `${report.issues.filter((i) => i.level === "warning").length} warning(s)`,
  );
  for (const issue of report.issues) {
    lines.push(`  [${issue.level}] ${issue.rule}${issue.path ? ` @ ${issue.path}` : ""} — ${issue.message}`);
  }
  return lines.join("\n");
}
