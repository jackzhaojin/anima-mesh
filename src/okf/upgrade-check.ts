import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept, isConcept } from "./bundle-core.js";
import type { ConformanceReport } from "./conformance.js";
import type { MigrationResult } from "./migrate.js";
import { BLOCKING_LEFTOVERS } from "./migrate.js";
import {
  AS_OF_KEY,
  DATE_INFERRED_KEY,
  HISTORY_KEY,
  isMarked32,
  READ_AT_KEY,
  RETIRED_REASON_KEY,
  resolvePathField,
  successorRefs,
  SUPERSEDED_BY_KEY,
} from "./facts.js";
import {
  asList,
  isAbsent,
  isPreV03,
  LINEAGE_ROLE_KEY,
  parseActor,
  lifecycle,
  OKF_VERSION,
  trustTier,
  verifications,
  type TrustTier,
} from "./trust.js";

/**
 * `anima-mesh okf upgrade-check --since <rev>` (v3.0.1): the upgrade's
 * validation gates as one deterministic command, so an operator - or an AI
 * session nobody can watch - proves an upgrade instead of describing it.
 * Pure: compares the bundle at a baseline revision with the bundle now,
 * given the current migrate dry run and conformance report. Gates U0-U11.
 * A brain without git passes `--baseline <folder>` instead (v3.0.2): a copy
 * of itself taken before the upgrade, read the same way.
 *
 * FAIL is something the runbook says must never happen (a check rewritten
 * or lost, a timestamp moved by a link repair, a frozen file edited, a tier
 * raised without a new check, a replacement that does not resolve). WARN is
 * a judgment a person should see once (a tier drop, a warning kept, a new
 * decision without typed lineage). Exit 1 on any FAIL.
 */

export type CheckStatus = "pass" | "warn" | "fail";

export interface UpgradeCheck {
  id: string;
  title: string;
  status: CheckStatus;
  details: string[];
}

const TIER_RANK: Record<TrustTier, number> = { unverified: 0, "machine-confirmed": 1, "human-reviewed": 2 };

/** The pre-v0.3 reading: every well-formed verification counts, current or not. */
function legacyTier(fm: Record<string, unknown>): TrustTier {
  const list = verifications(fm);
  if (list.length === 0) return "unverified";
  return list.some((v) => parseActor(v.by)?.kind === "human") ? "human-reviewed" : "machine-confirmed";
}

/** Keys a link repair or lifecycle change may touch without being a content edit. */
const TRIVIAL_KEYS = new Set(["status", "superseded_by", SUPERSEDED_BY_KEY, RETIRED_REASON_KEY]);

/** Canonical JSON: object keys sorted at every level, so key order never reads as a change. */
function json(v: unknown): string {
  const canon = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(canon);
    if (x instanceof Date) return x.toISOString();
    if (typeof x === "object" && x !== null) {
      return Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon((x as Record<string, unknown>)[k])]));
    }
    return x;
  };
  return JSON.stringify(canon(v ?? null));
}

function generatedAtOf(c: Concept): number | null {
  const g = c.frontmatter.generated;
  if (typeof g !== "object" || g === null) return null;
  const at = (g as Record<string, unknown>).at;
  const t = at instanceof Date ? at.getTime() : typeof at === "string" ? Date.parse(at) : NaN;
  return Number.isNaN(t) ? null : t;
}

/** Frontmatter with path values, lineage annotations and lifecycle removed: what a trivial edit must leave alone. */
function substance(c: Concept, ignoreDate = false): string {
  const fm: Record<string, unknown> = {};
  // v3.2: a `date` migration added (with its flag) is not content; the
  // caller decides that per pair. Confirming a date (deleting the flag,
  // the value unchanged) is not content either: the flag never counts.
  const inferred = ignoreDate;
  for (const [k, v] of Object.entries(c.frontmatter)) {
    if (TRIVIAL_KEYS.has(k) || k === "generated" || k === DATE_INFERRED_KEY) continue;
    if (k === "resource" || k === "computation") continue;
    if (k === "date" && inferred) continue;
    if (k === "sources") {
      fm.sources = asList(v).map((s) => {
        if (typeof s !== "object" || s === null) return s;
        const { resource: _r, last_modified: _l, [LINEAGE_ROLE_KEY]: _x, [AS_OF_KEY]: _a, [READ_AT_KEY]: _t, ...rest } = s as Record<string, unknown>;
        return rest;
      });
      continue;
    }
    fm[k] = v;
  }
  // Link targets in the body may be repaired too; compare the prose around
  // them, with whitespace normalized so reflowing is not content.
  const body = c.body.replace(/\]\([^)]*\)/g, "]()").replace(/\s+/g, " ").trim();
  return json(fm) + "\n" + body;
}

function frozen(c: Concept): boolean {
  const t = c.frontmatter.type;
  return c.frontmatter.immutable === true || t === "constitution" || t === "inherited-constitution";
}

export interface UpgradeCheckOptions {
  migrate: MigrationResult;
  conformance: ConformanceReport;
  baselineLabel?: string;
  /** v3.2: a `--to 3.2` dry run, so U0 can say why the marker is held. */
  migrate32?: MigrationResult;
}

/** What every gate reads: both bundles, their concepts, and the shared derivations (v3.2.0: one function per gate, 02 R13). */
interface GateContext {
  before: Bundle;
  after: Bundle;
  beforeConcepts: Map<string, Concept>;
  afterConcepts: Map<string, Concept>;
  /** Concepts present now and not at the baseline. */
  added: string[];
  /** The baseline already declares v0.3: the upgrade is the 3.2 opt-in. */
  mode32: boolean;
  opts: UpgradeCheckOptions;
  add: (id: string, title: string, fails: string[], warns?: string[], passNote?: string) => void;
}

function gateContext(before: Bundle, after: Bundle, opts: UpgradeCheckOptions, out: UpgradeCheck[]): GateContext {
  const beforeConcepts = new Map(before.concepts.filter(isConcept).map((c) => [c.relPath, c]));
  const afterConcepts = new Map(after.concepts.filter(isConcept).map((c) => [c.relPath, c]));
  return {
    before,
    after,
    beforeConcepts,
    afterConcepts,
    added: [...afterConcepts.keys()].filter((p) => !beforeConcepts.has(p)),
    mode32: !isPreV03(getConcept(before, "index.md")?.frontmatter.okf_version),
    opts,
    add: (id, title, fails, warns = [], passNote) =>
      out.push({
        id,
        title,
        status: fails.length ? "fail" : warns.length ? "warn" : "pass",
        details: [...fails.map((f) => `FAIL ${f}`), ...warns.map((w) => `WARN ${w}`), ...(fails.length + warns.length === 0 && passNote ? [passNote] : [])],
      }),
  };
}

function gateU0(ctx: GateContext): void {
  const { before, after, beforeConcepts, afterConcepts, opts, add } = ctx;
  // U0 - the baseline is the bundle BEFORE the upgrade. A baseline that
  // already declares this version (say `--since HEAD` after committing)
  // compares the upgrade with itself and proves nothing. v3.2: a v0.3
  // baseline is fine when the upgrade is the 3.2 opt-in - the baseline has
  // no marker and the bundle now carries it.
  const baseDeclared = getConcept(before, "index.md")?.frontmatter.okf_version;
  const mode32 = !isPreV03(baseDeclared);
  const changed = [...afterConcepts].filter(([p, a]) => {
    const b = beforeConcepts.get(p);
    return !b || json(b.frontmatter) !== json(a.frontmatter) || b.body !== a.body;
  }).length + [...beforeConcepts.keys()].filter((p) => !afterConcepts.has(p)).length;
  const u0: string[] = [];
  if (mode32) {
    if (isMarked32(before)) {
      u0.push("the baseline already carries the 3.2 marker - pass the commit, or the copy of the brain, from before the upgrade");
    } else if (!isMarked32(after)) {
      const held = (opts.migrate32?.leftovers ?? []).filter((l) => BLOCKING_LEFTOVERS.has(l.rule) && l.rule !== "marker-held");
      u0.push(
        opts.migrate32?.leftovers.some((l) => l.rule === "marker-held")
          ? `the 3.2 marker is held: migrate listed ${held.length} leftover(s); fix them and rerun \`okf migrate --to 3.2 --write\``
          : `the baseline already declares okf_version ${JSON.stringify(baseDeclared)} and the bundle does not carry the 3.2 marker - run \`okf migrate --to 3.2 --write\`, or pass the commit, or the copy of the brain, from before the upgrade`,
      );
    }
  }
  add(
    "U0",
    "the baseline is the bundle before the upgrade",
    u0,
    [],
    `${opts.baselineLabel ? `${opts.baselineLabel}, ` : ""}declares ${JSON.stringify(baseDeclared ?? null)}${mode32 ? " (the 3.2 opt-in)" : ""}; ${changed} concept(s) differ`,
  );
}

function gateU1(ctx: GateContext): void {
  const { after, mode32, add } = ctx;
  // U1 - the bundle declares the version this engine writes (and, for the
  // 3.2 opt-in, carries the marker).
  const declared = getConcept(after, "index.md")?.frontmatter.okf_version;
  add(
    "U1",
    mode32 ? `declares okf_version "${OKF_VERSION}" and the 3.2 marker` : `declares okf_version "${OKF_VERSION}"`,
    [
      ...(String(declared) === OKF_VERSION ? [] : [`bundle-root index.md declares ${JSON.stringify(declared ?? null)}`]),
      ...(mode32 && !isMarked32(after) ? ["bundle-root index.md does not carry x-animamesh-okf-profile: \"3.2\""] : []),
    ],
  );
}

function gateU2(ctx: GateContext): void {
  const { opts, add } = ctx;
  // U2 - nothing mechanical pending, no path left unsettled.
  const blocking = opts.migrate.leftovers.filter((l) => BLOCKING_LEFTOVERS.has(l.rule));
  add(
    "U2",
    "okf migrate has nothing pending",
    [
      ...[...opts.migrate.files.keys()].map((p) => `${p}: migrate would still rewrite it`),
      ...blocking.map((l) => `${l.path}: [${l.rule}] ${l.detail}`),
    ],
    [],
    (() => {
      const counts = new Map<string, number>();
      for (const l of opts.migrate.leftovers) counts.set(l.rule, (counts.get(l.rule) ?? 0) + 1);
      return counts.size ? `non-blocking leftovers: ${[...counts].map(([r, n]) => `${n} ${r}`).join(", ")} (run okf migrate to read them)` : "no leftovers";
    })(),
  );
}

function gateU3(ctx: GateContext): void {
  const { opts, add } = ctx;
  // U3 - conformance: no errors; warnings are seen, not hidden.
  const errors = opts.conformance.issues.filter((i) => i.level === "error");
  const warnings = opts.conformance.issues.filter((i) => i.level === "warning");
  const byRule = new Map<string, number>();
  for (const w of warnings) byRule.set(w.rule, (byRule.get(w.rule) ?? 0) + 1);
  add(
    "U3",
    `validate (${opts.conformance.profile}) passes`,
    errors.map((e) => `${e.path ?? ""} [${e.rule}] ${e.message}`),
    [...byRule].map(([rule, n]) => `${n} x ${rule} - fix, or record why it stays`),
    `${opts.conformance.conceptCount} file(s), 0 errors, 0 warnings`,
  );
}

function gateU4(ctx: GateContext): void {
  const { before, after, beforeConcepts, afterConcepts, add } = ctx;
  // U4 - no concept lost.
  const lost = [...beforeConcepts.keys()].filter((p) => !afterConcepts.has(p));
  const added = [...afterConcepts.keys()].filter((p) => !beforeConcepts.has(p));
  add(
    "U4",
    "no concept lost",
    lost.map((p) => `${p} existed at the baseline and is gone (a move keeps a deprecated stub with superseded_by)`),
    [],
    `${beforeConcepts.size} before, ${afterConcepts.size} after (${added.length} added)`,
  );
}

function gateU5(ctx: GateContext): void {
  const { after, beforeConcepts, afterConcepts, added, add } = ctx;
  // U5 - verification history is append-only; dates stay.
  const historyFails: string[] = [];
  const historyWarns: string[] = [];
  for (const [p, b] of beforeConcepts) {
    const a = afterConcepts.get(p);
    if (!a) continue;
    const kept = new Set(asList(a.frontmatter.verified).map(json));
    const had = new Set(asList(b.frontmatter.verified).map(json));
    for (const v of asList(b.frontmatter.verified)) {
      if (!kept.has(json(v))) historyFails.push(`${p}: verification ${json(v)} was changed or removed (add a new event instead)`);
    }
    for (const v of asList(a.frontmatter.verified)) {
      if (!had.has(json(v))) historyWarns.push(`${p}: new verification ${json(v)} - confirm that check really happened (human: only if that person made it)`);
    }
    for (const key of ["stale_after", "date"]) {
      if (json(b.frontmatter[key]) === json(a.frontmatter[key])) continue;
      if (key === "date") {
        // v3.2: a date migration inferred, from absent, with its flag; or a
        // fact edited in place, its old as-of kept in a new history entry.
        if (isAbsent(b.frontmatter.date) && a.frontmatter[DATE_INFERRED_KEY] === true) continue;
        const was = typeof b.frontmatter.date === "string" ? b.frontmatter.date.trim().slice(0, 10) : null;
        const now = typeof a.frontmatter.date === "string" ? a.frontmatter.date.trim().slice(0, 10) : null;
        const hadEntry = new Set(asList(b.frontmatter[HISTORY_KEY]).map(json));
        const newEntries = asList(a.frontmatter[HISTORY_KEY]).filter((h) => !hadEntry.has(json(h)));
        if (was && now && now > was && newEntries.some((h) => typeof h === "object" && h !== null && (h as Record<string, unknown>).as_of === was)) continue;
      }
      historyWarns.push(`${p}: \`${key}\` changed ${json(b.frontmatter[key])} -> ${json(a.frontmatter[key])} (only after a real re-check or a content correction)`);
    }
    // v3.2: a fact's history only grows.
    const keptHistory = new Set(asList(a.frontmatter[HISTORY_KEY]).map(json));
    for (const h of asList(b.frontmatter[HISTORY_KEY])) {
      if (!keptHistory.has(json(h))) historyFails.push(`${p}: x-animamesh-history entry ${json(h)} was changed or removed (history only grows)`);
    }
  }
  for (const p of added) {
    const a = afterConcepts.get(p)!;
    if (asList(a.frontmatter.verified).length) {
      historyWarns.push(`${p}: a new concept that carries verification - a copied or moved record keeps trust only if the check covered this text`);
    }
  }
  add("U5", "verification history kept; dates not moved", historyFails, historyWarns);
}

function gateU6(ctx: GateContext): void {
  const { beforeConcepts, afterConcepts, add } = ctx;
  // U6 - generated.at moves only with content.
  const genFails: string[] = [];
  const genWarns: string[] = [];
  let contentEdits = 0;
  for (const [p, b] of beforeConcepts) {
    const a = afterConcepts.get(p);
    if (!a) continue;
    const sameGen = json(b.frontmatter.generated) === json(a.frontmatter.generated);
    // The date is left out only when this edit added it as inferred (the
    // migration). A changed value is content, flag or no flag: correcting a
    // wrongly inferred date may move `generated`.
    const dateAdded = isAbsent(b.frontmatter.date) && a.frontmatter[DATE_INFERRED_KEY] === true;
    const sameSubstance = substance(b, dateAdded) === substance(a, dateAdded);
    if (sameGen) {
      // Content changed but nobody said so: old checks keep counting for new text.
      if (!sameSubstance) genWarns.push(`${p}: content changed but \`generated\` did not - if the change is meaningful, set generated to the writer and now`);
      continue;
    }
    if (!isAbsent(b.frontmatter.generated) && isAbsent(a.frontmatter.generated)) {
      genFails.push(`${p}: \`generated\` was removed - that makes every old verification count again`);
      continue;
    }
    const tb = generatedAtOf(b);
    const ta = generatedAtOf(a);
    if (tb !== null && ta !== null && ta < tb) {
      genFails.push(`${p}: \`generated.at\` moved backward - that makes old verifications count again`);
      continue;
    }
    if (isAbsent(b.frontmatter.generated)) {
      contentEdits++;
      continue;
    }
    if (sameSubstance) {
      genFails.push(`${p}: \`generated\` moved on an edit that changed only paths, lineage or lifecycle - that voids its verifications`);
    } else contentEdits++;
  }
  add("U6", "generated moves only with content", genFails, genWarns, `${contentEdits} content edit(s) with a new generated`);
}

function gateU7(ctx: GateContext): void {
  const { before, beforeConcepts, afterConcepts, add } = ctx;
  // U7 - trust tiers only move for a reason. The baseline is read the way
  // its own version read it, so a drop caused by v0.3's current-check rule
  // shows up here too.
  const tierFails: string[] = [];
  const tierWarns: string[] = [];
  const baselineRule = isPreV03(getConcept(before, "index.md")?.frontmatter.okf_version) ? legacyTier : trustTier;
  for (const [p, b] of beforeConcepts) {
    const a = afterConcepts.get(p);
    if (!a) continue;
    const tb = baselineRule(b.frontmatter);
    const ta = trustTier(a.frontmatter);
    if (TIER_RANK[ta] > TIER_RANK[tb] && verifications(a.frontmatter).length <= verifications(b.frontmatter).length) {
      tierFails.push(`${p}: ${tb} -> ${ta} with no new verification`);
    } else if (TIER_RANK[ta] < TIER_RANK[tb]) {
      tierWarns.push(`${p}: ${tb} -> ${ta} - re-check it, or accept the drop and record that`);
    }
  }
  add("U7", "trust tiers move only for a reason", tierFails, tierWarns);
}

function gateU8(ctx: GateContext): void {
  const { beforeConcepts, afterConcepts, add } = ctx;
  // U8 - frozen records untouched; mirrored ones flagged for their twin.
  const frozenFails: string[] = [];
  const mirrorWarns: string[] = [];
  for (const [p, b] of beforeConcepts) {
    const a = afterConcepts.get(p);
    if (!a || (json(a.frontmatter) === json(b.frontmatter) && a.body === b.body)) continue;
    if (frozen(b)) frozenFails.push(`${p}: frozen (immutable or constitution) and changed - only its owner amends it`);
    else if (!isAbsent(b.frontmatter["mirror-of"])) mirrorWarns.push(`${p}: mirrored (${String(b.frontmatter["mirror-of"])}) - make the same change in its twin`);
  }
  add("U8", "frozen records untouched", frozenFails, mirrorWarns);
}

function gateU9(ctx: GateContext): void {
  const { after, beforeConcepts, afterConcepts, add } = ctx;
  // U9 - every replacement resolves (v3.2: superseded_by and the
  // x-animamesh-superseded-by list alike); a prune says why.
  const repFails: string[] = [];
  const repWarns: string[] = [];
  for (const [p, a] of afterConcepts) {
    if (lifecycle(a.frontmatter) !== "deprecated") continue;
    const refs = successorRefs(a.frontmatter);
    for (const to of refs) {
      if (!resolvePathField(after, p, to)) repFails.push(`${p}: successor ${to} does not resolve to a concept`);
    }
    if (!refs.length && isAbsent(a.frontmatter[RETIRED_REASON_KEY]) && beforeConcepts.has(p) && lifecycle(beforeConcepts.get(p)!.frontmatter) !== "deprecated") {
      repWarns.push(`${p}: newly deprecated with no superseded_by (or ${RETIRED_REASON_KEY} for a prune)`);
    }
  }
  add("U9", "replacements resolve", repFails, repWarns);
}

function gateU10(ctx: GateContext): void {
  const { afterConcepts, added, add } = ctx;
  // U10 - new decisions carry typed lineage (the convention; not enforced).
  const untyped = added.filter((p) => {
    const c = afterConcepts.get(p)!;
    if (c.frontmatter.type !== "decision") return false;
    return !asList(c.frontmatter.sources).some((s) => typeof s === "object" && s !== null && !isAbsent((s as Record<string, unknown>)[LINEAGE_ROLE_KEY]));
  });
  add(
    "U10",
    "new decisions carry typed lineage",
    [],
    untyped.map((p) => `${p}: no x-animamesh-role on any source`),
    `${added.filter((p) => afterConcepts.get(p)!.frontmatter.type === "decision").length} new decision(s)`,
  );
}

function gateU11(ctx: GateContext): void {
  const { before, after, add } = ctx;
  // U11 - the log only grows: every line it had is still there.
  const logBefore = getConcept(before, "log.md")?.body ?? "";
  const logAfter = new Set((getConcept(after, "log.md")?.body ?? "").split("\n").map((l) => l.trimEnd()));
  const dropped = logBefore.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() && !logAfter.has(l));
  add(
    "U11",
    "the log only grows",
    [],
    dropped.length ? [`${dropped.length} line(s) of bundle/log.md changed or removed - old entries are never rewritten (an edited intro line is fine; say so)`] : [],
  );
}

const GATES: Record<string, (ctx: GateContext) => void> = { U0: gateU0, U1: gateU1, U2: gateU2, U3: gateU3, U4: gateU4, U5: gateU5, U6: gateU6, U7: gateU7, U8: gateU8, U9: gateU9, U10: gateU10, U11: gateU11 };

export function checkUpgrade(before: Bundle, after: Bundle, opts: UpgradeCheckOptions): UpgradeCheck[] {
  const out: UpgradeCheck[] = [];
  const ctx = gateContext(before, after, opts, out);
  for (const gate of Object.values(GATES)) gate(ctx);
  return out;
}

/** The gates that compare two bundles and need nothing else, for reuse (okf dream check reuses U4 to U9). */
export const BUNDLE_GATES = ["U4", "U5", "U6", "U7", "U8", "U9", "U10", "U11"] as const;
export type BundleGate = (typeof BUNDLE_GATES)[number];

export function runBundleGates(before: Bundle, after: Bundle, ids: readonly BundleGate[]): UpgradeCheck[] {
  const out: UpgradeCheck[] = [];
  const ctx = gateContext(before, after, { migrate: { files: new Map(), changes: [], leftovers: [] }, conformance: { ok: true, profile: "animamesh", issues: [], conceptCount: 0 } }, out);
  for (const id of ids) GATES[id]!(ctx);
  return out;
}

/** `since` names the git baseline; with `folder` (v3.0.2) it is the path of a baseline copy. */
export function formatUpgradeChecks(checks: UpgradeCheck[], since: string, opts: { folder?: boolean } = {}): string {
  const lines = [opts.folder ? `upgrade-check against the copy in ${since}` : `upgrade-check since ${since}`];
  for (const c of checks) {
    lines.push(`${c.status.toUpperCase().padEnd(4)} ${c.id} ${c.title}`);
    for (const d of c.details) lines.push(`       ${d}`);
  }
  const fails = checks.filter((c) => c.status === "fail").length;
  const warns = checks.filter((c) => c.status === "warn").length;
  lines.push("", fails ? `FAIL - ${fails} check(s) failed, ${warns} to review` : warns ? `PASS with ${warns} check(s) to review` : "PASS");
  return lines.join("\n");
}
