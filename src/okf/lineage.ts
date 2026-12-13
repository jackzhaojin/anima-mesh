import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept } from "./bundle-core.js";
import {
  asOfDate,
  DATE_INFERRED_KEY,
  edgeAsOf,
  isExternalResource,
  READ_AT_KEY,
  resolvePathField,
  sourceIdOf,
  successors,
  valueAsOf,
} from "./facts.js";
import {
  asList,
  generatedAt,
  isReservedFile,
  lifecycle,
  toInstant,
  LINEAGE_ROLE_KEY,
  LINEAGE_ROLES,
  type LineageRole,
} from "./trust.js";

/**
 * Medium-level lineage (v3.0.0, docs/okf-v0.3.md#lineage; v3.2.0 adds
 * dated facts and successors). Pure and Workers-safe.
 *
 * OKF v0.3 has no lineage field: a `sources` entry whose `resource` is a
 * concept in the bundle is already a derivation edge (SPEC §5.1, §6.4).
 * AnimaMesh types that edge with one extension key on the ENTRY,
 * `x-animamesh-role` (intent | evidence | prior | guidance), and derives
 * everything else. The role belongs to the edge, never to the cited
 * concept: one decision can be intent for one deliverable and guidance for
 * another. An entry without a role is an untyped source.
 *
 *  - edges point BACKWARD, from the derived concept to what it was made
 *    from. Nothing writes forward pointers, so immutable records (decisions,
 *    events) never need editing when something is later built on them;
 *    downstream is computed by scanning.
 *  - "upstream changed" compares the source's `generated.at` with the
 *    snapshot on the edge: `sources[].last_modified` (a spec key, §5.1),
 *    written as the source's `generated.at` when it was read. Re-reading
 *    a source and finding nothing to change moves only that snapshot - a
 *    trivial edit that does not bump the derived concept's `generated.at`
 *    (so its verifications stay current). Without a snapshot the edge falls
 *    back to the derived concept's own `generated.at`.
 *  - "fact changed since cited" (v3.2): the edge's `x-animamesh-as-of` is
 *    older than the cited concept's `date` (its as-of); the history entry
 *    in force at the edge's as-of names the value it relied on.
 *  - an edge into a deprecated concept follows its successors (v3.2):
 *    "absorbed into <successor>", a label, never a date compare. It flags
 *    only "upstream changed via <successor>", when one of the successor's
 *    own non-prior edges flags - so a dream keeps lineage instead of
 *    silencing it.
 *  - quiet (never flags): `prior` edges, every edge of a citing concept
 *    that is deprecated or `immutable: true`, and an edge into a deprecated
 *    concept with no live successor ("retired").
 *
 * Nothing here gates anything; it is a reading aid for agents and people.
 */

/** Path resolution moved to facts.ts (v3.2.0); re-exported for existing importers. */
export { resolvePathField };

export interface FactChange {
  /** The as-of the citing file relied on (the edge's `x-animamesh-as-of`). */
  citedAsOf: string;
  /** The cited concept's as-of now (its `date`). */
  currentAsOf: string;
  /** The value in force at `citedAsOf`, from `x-animamesh-history`; null when it predates the recorded history. */
  was: string | null;
}

export interface LineageEdge {
  /** The `sources[].id`, when the entry has one. */
  id?: string;
  resource: string;
  title?: string;
  /** The role declared on the entry, if any. */
  role: LineageRole | null;
  /** The in-bundle concept the resource resolves to, or null (external, descriptor, broken). */
  target: string | null;
  /** The edge's `x-animamesh-as-of` (v3.2), when it is a real date. */
  asOf?: string;
  /** The edge's `x-animamesh-read-at` (v3.2), as written. */
  readAt?: string;
  /** The edge's `last_modified` snapshot, as written. */
  lastModified?: string;
  /** True when a live target changed meaningfully after the snapshot on the edge (or after this concept, without one). */
  upstreamChanged: boolean;
  /** "Fact changed since cited" (v3.2): the cited concept's as-of moved past the edge's. */
  factChanged: FactChange | null;
  /** The target is deprecated and its knowledge lives on in these live successors (v3.2). Null otherwise. */
  absorbedInto: string[] | null;
  /** The target is deprecated with no live successor (v3.2): history, never a flag. */
  retired: boolean;
  /** "Upstream changed via <successor>" (v3.2): the successor this edge reached a flag through. */
  via: string | null;
}

/** A flag a person should act on: a re-read, or a rewrite. */
export function isFlagged(e: LineageEdge): boolean {
  return e.upstreamChanged || e.factChanged !== null || e.via !== null;
}

function roleOf(v: unknown): LineageRole | null {
  return LINEAGE_ROLES.includes(v as LineageRole) ? (v as LineageRole) : null;
}

/** A citing concept whose edges never flag: it is history (deprecated) or a frozen record (immutable). */
function quietCiter(c: Concept): boolean {
  return lifecycle(c.frontmatter) === "deprecated" || c.frontmatter.immutable === true;
}

function sourceEntries(c: Concept): Array<Record<string, unknown> & { resource: string }> {
  return asList(c.frontmatter.sources).filter(
    (s): s is Record<string, unknown> & { resource: string } =>
      typeof s === "object" && s !== null && !Array.isArray(s) && typeof (s as Record<string, unknown>).resource === "string",
  );
}

const asText = (v: unknown): string | undefined => (typeof v === "string" ? v : v instanceof Date ? v.toISOString() : undefined);

/** One concept's edges with every flag that needs no other concept's flags (no "via" yet). */
function baseEdges(bundle: Bundle, concept: Concept): LineageEdge[] {
  const mine = generatedAt(concept.frontmatter);
  const quiet = quietCiter(concept);
  const out: LineageEdge[] = [];
  for (const e of sourceEntries(concept)) {
    const target = resolvePathField(bundle, concept.relPath, e.resource);
    const source = target ? getConcept(bundle, target)! : null;
    const role = roleOf(e[LINEAGE_ROLE_KEY]);
    const asOf = edgeAsOf(e);
    const succ = target ? successors(bundle, target) : null;
    // A deprecated target: its knowledge lives in its live successors. A
    // draft whose only successor is the citing file is this file's own past.
    const others = succ ? succ.live.filter((p) => p !== concept.relPath) : [];
    // Compare with the cited concept itself, live or absorbed; never with a
    // successor (a dream page's fresh dates would flag every dependent). An
    // absorbed note is frozen (retiring changes only lifecycle keys), so this
    // repeats a flag that existed before the dream and never adds one: a
    // dream never clears a flag. A pruned note (no successor) is history:
    // its edges go quiet.
    const comparable = source !== null && !(succ !== null && succ.live.length === 0);
    const counts = !quiet && role !== "prior";
    const snapshot = toInstant(e.last_modified) ?? mine;
    const theirs = comparable ? generatedAt(source!.frontmatter) : null;
    const current = comparable ? asOfDate(source!.frontmatter) : null;
    out.push({
      ...(sourceIdOf(e as unknown as Record<string, unknown>) !== null ? { id: sourceIdOf(e as unknown as Record<string, unknown>)! } : {}),
      resource: e.resource,
      ...(typeof e.title === "string" ? { title: e.title } : {}),
      role,
      target,
      ...(asOf ? { asOf } : {}),
      ...(asText(e[READ_AT_KEY]) ? { readAt: asText(e[READ_AT_KEY])! } : {}),
      ...(asText(e.last_modified) ? { lastModified: asText(e.last_modified)! } : {}),
      upstreamChanged: counts && comparable && snapshot !== null && theirs !== null && theirs > snapshot,
      factChanged:
        counts && asOf !== null && current !== null && asOf < current
          ? { citedAsOf: asOf, currentAsOf: current, was: valueAsOf(source!.frontmatter, asOf)?.was ?? null }
          : null,
      absorbedInto: others.length ? others : null,
      retired: succ !== null && succ.live.length === 0,
      via: null,
    });
  }
  return out;
}

/** Every concept's edges, flags included: computed once per bundle and passed around. */
export interface LineageIndex {
  edges: Map<string, LineageEdge[]>;
}

/**
 * Build the edges of every concept, then carry "upstream changed via
 * <successor>" to a fixpoint: an edge into an absorbed note flags when one
 * of its successors carries a flagged non-prior edge (directly or through
 * its own successors). Computed over the whole bundle so the answer never
 * depends on the order concepts are visited in.
 */
export function lineageIndex(bundle: Bundle): LineageIndex {
  const edges = new Map<string, LineageEdge[]>();
  const quiet = new Set<string>();
  for (const c of bundle.concepts) {
    if (isReservedFile(c.relPath) || c.missingFrontmatter || c.parseError) continue;
    edges.set(c.relPath, baseEdges(bundle, c));
    if (quietCiter(c)) quiet.add(c.relPath);
  }
  const flagged = (p: string) => (edges.get(p) ?? []).some((e) => e.role !== "prior" && isFlagged(e));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [p, es] of edges) {
      if (quiet.has(p)) continue;
      for (const e of es) {
        if (e.via !== null || e.absorbedInto === null || e.role === "prior") continue;
        const through = e.absorbedInto.find(flagged);
        if (through) {
          e.via = through;
          changed = true;
        }
      }
    }
  }
  return { edges };
}

/** The typed upstream edges of one concept, with every flag. */
export function upstream(bundle: Bundle, concept: Concept, index: LineageIndex = lineageIndex(bundle)): LineageEdge[] {
  return index.edges.get(concept.relPath) ?? baseEdges(bundle, concept);
}

/** Concepts whose `sources` resolve to `relPath`: what was built on it (computed, never stored). */
export function downstream(bundle: Bundle, relPath: string): Array<{ relPath: string; role: LineageRole | null }> {
  const out: Array<{ relPath: string; role: LineageRole | null }> = [];
  for (const c of bundle.concepts) {
    if (isReservedFile(c.relPath) || c.missingFrontmatter || c.parseError || c.relPath === relPath) continue;
    for (const e of sourceEntries(c)) {
      if (resolvePathField(bundle, c.relPath, e.resource) === relPath) out.push({ relPath: c.relPath, role: roleOf(e[LINEAGE_ROLE_KEY]) });
    }
  }
  return out;
}

export interface LineageNode {
  relPath: string;
  title?: string;
  edges: Array<LineageEdge & { node?: LineageNode; successors?: LineageNode[]; cycle?: boolean }>;
}

/**
 * The upstream tree of a concept, `depth` levels deep, cycle-safe (a cycle
 * is a path back to an ancestor). A non-prior edge into an absorbed note
 * continues into its successors; a `prior` edge continues into the note
 * itself, to show history.
 */
export function lineageTree(
  bundle: Bundle,
  relPath: string,
  depth = 3,
  ancestors: ReadonlySet<string> = new Set(),
  index: LineageIndex = lineageIndex(bundle),
): LineageNode | null {
  const c = getConcept(bundle, relPath);
  if (!c || c.missingFrontmatter || c.parseError) return null;
  const seen = new Set(ancestors).add(relPath);
  const node: LineageNode = {
    relPath,
    ...(typeof c.frontmatter.title === "string" ? { title: c.frontmatter.title } : {}),
    edges: [],
  };
  for (const edge of upstream(bundle, c, index)) {
    if (edge.absorbedInto && edge.role !== "prior") {
      const fresh = edge.absorbedInto.filter((s) => !seen.has(s));
      const cycle = fresh.length < edge.absorbedInto.length;
      const kids =
        depth > 1 ? fresh.map((s) => lineageTree(bundle, s, depth - 1, seen, index)).filter((n): n is LineageNode => n !== null) : [];
      node.edges.push({ ...edge, ...(kids.length ? { successors: kids } : {}), ...(cycle ? { cycle: true } : {}) });
    } else if (edge.target && seen.has(edge.target)) {
      node.edges.push({ ...edge, cycle: true });
    } else if (edge.target && depth > 1) {
      const child = lineageTree(bundle, edge.target, depth - 1, seen, index);
      node.edges.push(child ? { ...edge, node: child } : edge);
    } else {
      node.edges.push(edge);
    }
  }
  return node;
}

/** The bracketed notes of one edge, in reading order. */
export function edgeNotes(e: LineageEdge & { cycle?: boolean }): string[] {
  const notes: string[] = [];
  if (e.upstreamChanged) notes.push("upstream changed since");
  if (e.factChanged) {
    const f = e.factChanged;
    notes.push(
      `fact changed since cited: as of ${f.citedAsOf}, now ${f.currentAsOf}; ` +
        (f.was !== null ? `was ${JSON.stringify(f.was)}` : "the cited value predates the recorded history"),
    );
  }
  if (e.absorbedInto) notes.push(`absorbed into ${e.absorbedInto.join(", ")}`);
  if (e.via) notes.push(`upstream changed via ${e.via}`);
  if (e.retired) notes.push("retired");
  if (e.cycle) notes.push("cycle");
  if (!e.target) notes.push(/\s/.test(e.resource.trim()) ? "described, not a path" : "outside the bundle");
  return notes;
}

function edgeLine(e: LineageEdge & { cycle?: boolean }, indent: string): string {
  const notes = edgeNotes(e);
  const where = e.target ?? e.resource;
  return `${indent}<- ${e.role ?? "source"}: ${where}${e.title && !e.target ? ` (${e.title})` : ""}${notes.length ? `  [${notes.join("; ")}]` : ""}`;
}

/** Plain-text rendering for the CLI. */
export function formatLineage(bundle: Bundle, relPath: string, depth = 3, index: LineageIndex = lineageIndex(bundle)): string {
  const root = lineageTree(bundle, relPath, depth, new Set(), index);
  if (!root) return `no concept at ${relPath}`;
  const lines = [`${root.relPath}${root.title ? ` - ${root.title}` : ""}`];
  const walk = (n: LineageNode, indent: string) => {
    for (const e of n.edges) {
      lines.push(edgeLine(e, indent));
      if (e.node) walk(e.node, `${indent}   `);
      for (const s of e.successors ?? []) {
        lines.push(`${indent}   => ${s.relPath}${s.title ? ` - ${s.title}` : ""}`);
        walk(s, `${indent}      `);
      }
    }
  };
  walk(root, "  ");
  const down = downstream(bundle, relPath);
  if (down.length) {
    lines.push("", "built on it:");
    for (const d of down) lines.push(`  -> ${d.relPath}${d.role ? ` (as ${d.role})` : ""}`);
  }
  return lines.join("\n");
}

// ── the bundle-wide report (okf lineage --flagged) ──────────────────────────

export interface FlaggedConcept {
  path: string;
  /** Only its flagged edges. */
  edges: LineageEdge[];
}

export interface BuiltOnFlag {
  path: string;
  /** The way back to the flag: this concept, what it cites, ..., the flagged concept. */
  through: string[];
}

export interface FlaggedReport {
  flagged: FlaggedConcept[];
  builtOn: BuiltOnFlag[];
  counts: {
    flaggedEdges: number;
    flaggedConcepts: number;
    builtOn: number;
    /** Non-prior edges from live concepts into absorbed or replaced concepts: information, not a flag. */
    absorbedEdges: number;
    /** External `evidence` citations with neither `x-animamesh-read-at` nor `last_modified` (02, R20). */
    unreadExternalEvidence: number;
    /** Concepts whose `date` migration inferred, still to confirm (02, R21). */
    inferredDates: number;
  };
}

/**
 * Every flag in the bundle, then the ripple (02, R6): every concept built
 * on a flagged one, transitively and cycle-safe, with the way back. The
 * ripple follows non-prior edges from concepts that are not deprecated; an
 * edge into an absorbed note also counts as built on its successors. A
 * concept with a flag of its own is listed once, under the flags.
 */
export function flaggedReport(bundle: Bundle, index: LineageIndex = lineageIndex(bundle)): FlaggedReport {
  const flagged: FlaggedConcept[] = [];
  const rev = new Map<string, string[]>();
  let absorbedEdges = 0;
  let unreadExternalEvidence = 0;
  let inferredDates = 0;
  for (const p of [...index.edges.keys()].sort()) {
    const c = getConcept(bundle, p)!;
    const es = index.edges.get(p)!;
    if (c.frontmatter[DATE_INFERRED_KEY] === true) inferredDates++;
    const mine = es.filter(isFlagged);
    if (mine.length) flagged.push({ path: p, edges: mine });
    if (lifecycle(c.frontmatter) === "deprecated") continue;
    for (const e of es) {
      if (e.role !== "prior" && e.absorbedInto) absorbedEdges++;
      if (e.target === null && e.role === "evidence" && isExternalResource(e.resource) && !e.readAt && !e.lastModified) unreadExternalEvidence++;
      if (e.role === "prior" || e.target === null) continue;
      for (const t of [e.target, ...(e.absorbedInto ?? [])]) {
        const list = rev.get(t) ?? [];
        if (!list.includes(p)) list.push(p);
        rev.set(t, list);
      }
    }
  }
  const builtOn: BuiltOnFlag[] = [];
  const reached = new Set(flagged.map((f) => f.path));
  let queue = flagged.map((f) => ({ path: f.path, through: [f.path] }));
  while (queue.length) {
    const next: typeof queue = [];
    for (const { path, through } of queue) {
      for (const x of rev.get(path) ?? []) {
        if (reached.has(x)) continue;
        reached.add(x);
        const entry = { path: x, through: [x, ...through] };
        builtOn.push(entry);
        next.push(entry);
      }
    }
    queue = next;
  }
  return {
    flagged,
    builtOn,
    counts: {
      flaggedEdges: flagged.reduce((n, f) => n + f.edges.length, 0),
      flaggedConcepts: flagged.length,
      builtOn: builtOn.length,
      absorbedEdges,
      unreadExternalEvidence,
      inferredDates,
    },
  };
}

/** Plain-text rendering of the bundle-wide report. */
export function formatFlagged(report: FlaggedReport): string {
  const lines: string[] = [];
  for (const f of report.flagged) {
    lines.push(f.path);
    for (const e of f.edges) lines.push(edgeLine(e, "  "));
    lines.push("");
  }
  if (!report.flagged.length) lines.push("no flagged edges", "");
  if (report.builtOn.length) {
    lines.push("built on flagged concepts:");
    for (const b of report.builtOn) lines.push(`  ${b.through.join(" <- ")}`);
    lines.push("");
  }
  const k = report.counts;
  lines.push(
    `${k.flaggedEdges} flagged edge(s) in ${k.flaggedConcepts} concept(s); ${k.builtOn} built on them; ` +
      `${k.absorbedEdges} edge(s) into absorbed or replaced concepts; ` +
      `${k.unreadExternalEvidence} external evidence citation(s) with no read date; ` +
      `${k.inferredDates} inferred date(s) to confirm`,
  );
  return lines.join("\n");
}

/** The JSON contract of `okf lineage` (documented in docs/lineage.md). */
export const LINEAGE_SCHEMA = "anima-mesh/lineage@1";

export function lineageJson(bundle: Bundle, relPath: string, depth = 3, index: LineageIndex = lineageIndex(bundle)): Record<string, unknown> {
  return { schema: LINEAGE_SCHEMA, concept: lineageTree(bundle, relPath, depth, new Set(), index), builtOnIt: downstream(bundle, relPath) };
}

export function flaggedJson(report: FlaggedReport): Record<string, unknown> {
  return { schema: LINEAGE_SCHEMA, ...report };
}
