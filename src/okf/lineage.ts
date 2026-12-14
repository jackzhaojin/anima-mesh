import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept } from "./bundle-core.js";
import { claimIdsOf } from "./claims.js";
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
 *  - cross-brain edges (v3.2.3): a resource written `brain://<id>/<path>`
 *    names a concept in a linked brain. The caller hands in what each
 *    linked brain SHARES with this one (`LinkedBrains`), and such an edge
 *    is then read like a local one: same snapshot and as-of compares, same
 *    successors. Without that input the edge stays "outside the bundle",
 *    as before. Everything is read from the reader's side: an unshared
 *    concept and a missing one look the same, on purpose.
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

/** `brain://<id>/<path>`: a concept in a linked brain (docs/layered-brains.md, "Reading linked brains"). */
const BRAIN_RESOURCE_RE = /^brain:\/\/([a-z0-9][a-z0-9-]*)\/(.+)$/;

/** The brain id and bundle path a `brain://` resource names, or null for anything else. */
export function parseBrainResource(resource: string): { id: string; path: string } | null {
  const m = BRAIN_RESOURCE_RE.exec(resource.trim().replace(/[#?].*$/, ""));
  const path = m?.[2]!.replace(/^\/+/, "");
  return m && path ? { id: m[1]!, path } : null;
}

/** How a concept in a linked brain is written. */
export function brainResource(id: string, path: string): string {
  return `brain://${id}/${path}`;
}

/**
 * What one linked brain shares with this one, as lineage reads it (v3.2.3).
 * The caller builds `bundle` from the EXPORTER's own export view and from
 * nothing else (brains/linked-core.ts), so it holds the shared concepts
 * only. Lineage cannot tell an unshared concept from one that does not
 * exist, and never tries to.
 */
export interface LinkedBrainView {
  bundle?: Bundle;
  /** Why the brain was not read (no link, not mutual, not reachable); set when `bundle` is absent. */
  problem?: string;
}

export interface LinkedBrains {
  /** This brain's own id: a `brain://<self>/...` reference met in a linked brain's concept comes home. */
  self: string;
  views: ReadonlyMap<string, LinkedBrainView>;
  /** Why no link at all was read (this brain's own link map is invalid). */
  problem?: string;
}

/** Where a `brain://` edge ended. */
export interface LinkedTarget {
  brain: string;
  /** The path in that brain's bundle. */
  path: string;
  /**
   * shared: the linked brain gives this concept to this brain, and the edge
   * was read. home: a concept a linked brain shares cites one of this
   * brain's own. not-shared: the link is live and the concept is not in
   * what it gives (or does not exist). unread: that brain was not read at
   * all; `reason` says why. missing: a reference to this brain's own id
   * that names no concept here.
   */
  state: "shared" | "home" | "not-shared" | "unread" | "missing";
  reason?: string;
}

export interface LineageEdge {
  /** The `sources[].id`, when the entry has one. */
  id?: string;
  resource: string;
  title?: string;
  /** The role declared on the entry, if any. */
  role: LineageRole | null;
  /** The in-bundle concept the resource resolves to, or null (external, descriptor, broken, or in another brain). */
  target: string | null;
  /** A `brain://` edge, when linked brains were read (v3.2.3): where it ended. Absent on every other edge. */
  linked?: LinkedTarget;
  /**
   * The cited concept lives in a linked brain, was replaced there, and no
   * replacement is shared with this brain (v3.2.3). Such an edge is quiet,
   * and reads "replaced there", never "retired".
   */
  replacementNotShared?: boolean;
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
  /**
   * The target is deprecated and its knowledge lives on in these live
   * successors (v3.2). Null otherwise. A path is in the citing concept's
   * own bundle; a successor in another brain is written `brain://<id>/<path>`.
   */
  absorbedInto: string[] | null;
  /** The target is deprecated with no live successor (v3.2): history, never a flag. */
  retired: boolean;
  /** "Upstream changed via <successor>" (v3.2): the successor this edge reached a flag through. */
  via: string | null;
  /** The claim ids the entry names (`x-animamesh-claims`, v3.2.4): which claims of the cited claims file this concept took. */
  claims?: string[];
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

/** Where a path is read: this brain's bundle (`brain` null), or what one linked brain shares. */
interface Scope {
  brain: string | null;
  bundle: Bundle;
}

/** A concept lineage can stand on: there, and not a reserved file. */
function usable(bundle: Bundle, relPath: string): boolean {
  return getConcept(bundle, relPath) !== undefined && !isReservedFile(relPath);
}

/**
 * Read a `brain://` reference the way THIS brain may: its own bundle for
 * its own id, else what that brain shares with it. The answer never
 * depends on which concept holds the reference.
 */
function resolveLinked(home: Bundle, linked: LinkedBrains, ref: { id: string; path: string }): { target: LinkedTarget; scope?: Scope } {
  const at = { brain: ref.id, path: ref.path };
  if (ref.id === linked.self) {
    return usable(home, ref.path) ? { target: { ...at, state: "home" }, scope: { brain: null, bundle: home } } : { target: { ...at, state: "missing" } };
  }
  const view = linked.views.get(ref.id);
  if (!view) return { target: { ...at, state: "unread", reason: linked.problem ?? `this brain declares no link to '${ref.id}'` } };
  if (!view.bundle) return { target: { ...at, state: "unread", reason: view.problem ?? "not read" } };
  return usable(view.bundle, ref.path) ? { target: { ...at, state: "shared" }, scope: { brain: ref.id, bundle: view.bundle } } : { target: { ...at, state: "not-shared" } };
}

/**
 * Where a successor or "via" reference written on an edge lives: a bare
 * path is in the citing concept's own scope, `brain://<id>/<path>` is in
 * that brain (this one, for its own id).
 */
function locate(from: Scope, ref: string, home: Bundle, linked: LinkedBrains | undefined): { scope: Scope; path: string } | null {
  // `ref` was written by this module (keyOf), so it is read exactly: no fragment is cut from it.
  const m = linked ? BRAIN_RESOURCE_RE.exec(ref) : null;
  const b = m ? { id: m[1]!, path: m[2]! } : null;
  if (!b) return { scope: from, path: ref };
  if (b.id === linked!.self) return { scope: { brain: null, bundle: home }, path: b.path };
  const view = linked!.views.get(b.id)?.bundle;
  return view ? { scope: { brain: b.id, bundle: view }, path: b.path } : null;
}

/** The one name a concept has across every bundle read: its path here, `brain://<id>/<path>` elsewhere. */
const keyOf = (brain: string | null, relPath: string): string => (brain === null ? relPath : brainResource(brain, relPath));

/** One concept's edges with every flag that needs no other concept's flags (no "via" yet). */
function baseEdges(scope: Scope, concept: Concept, home: Bundle = scope.bundle, linked?: LinkedBrains): LineageEdge[] {
  const bundle = scope.bundle;
  const mine = generatedAt(concept.frontmatter);
  const quiet = quietCiter(concept);
  const here = scope.brain ?? linked?.self ?? null;
  const out: LineageEdge[] = [];
  for (const e of sourceEntries(concept)) {
    const ref = linked ? parseBrainResource(e.resource) : null;
    let target: string | null = null;
    let far: { target: LinkedTarget; scope?: Scope } | null = null;
    if (ref && ref.id === here) {
      // A reference to the concept's own brain is a local edge, however it is written.
      if (usable(bundle, ref.path)) target = ref.path;
      else far = { target: { brain: ref.id, path: ref.path, state: scope.brain === null ? "missing" : "not-shared" } };
    } else if (ref) {
      far = resolveLinked(home, linked!, ref);
    } else {
      target = resolvePathField(bundle, concept.relPath, e.resource);
      // Inside what a linked brain shares, a path that resolves to nothing is
      // a concept this brain was not given (or one that is not there).
      if (!target && scope.brain !== null && !isExternalResource(e.resource)) {
        far = { target: { brain: scope.brain, path: e.resource.trim(), state: "not-shared" } };
      }
    }
    // The bundle the cited concept lives in: this one, or another brain's shared view.
    const srcScope: Scope | null = far?.scope ?? (target ? scope : null);
    const srcPath = far?.scope ? far.target.path : target;
    const source = srcScope && srcPath ? getConcept(srcScope.bundle, srcPath)! : null;
    const role = roleOf(e[LINEAGE_ROLE_KEY]);
    const asOf = edgeAsOf(e);
    const succ = srcScope && srcPath ? successors(srcScope.bundle, srcPath) : null;
    const sameScope = srcScope !== null && srcScope.brain === scope.brain;
    // A deprecated target: its knowledge lives in its live successors. A
    // draft whose only successor is the citing file is this file's own past.
    const others = succ ? succ.live.filter((p) => !(sameScope && p === concept.relPath)) : [];
    // Replaced in a linked brain by something this brain was not given: say so, never "retired".
    const outOfSight = srcScope !== null && srcScope.brain !== null && succ !== null && succ.live.length === 0 && succ.unresolved.length > 0;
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
      ...(far ? { linked: far.target } : {}),
      ...(outOfSight ? { replacementNotShared: true } : {}),
      ...(asOf ? { asOf } : {}),
      ...(asText(e[READ_AT_KEY]) ? { readAt: asText(e[READ_AT_KEY])! } : {}),
      ...(asText(e.last_modified) ? { lastModified: asText(e.last_modified)! } : {}),
      upstreamChanged: counts && comparable && snapshot !== null && theirs !== null && theirs > snapshot,
      factChanged:
        counts && asOf !== null && current !== null && asOf < current
          ? { citedAsOf: asOf, currentAsOf: current, was: valueAsOf(source!.frontmatter, asOf)?.was ?? null }
          : null,
      absorbedInto: others.length ? others.map((p) => (sameScope ? p : brainResource(srcScope!.brain ?? linked!.self, p))) : null,
      retired: succ !== null && succ.live.length === 0,
      via: null,
      ...(claimIdsOf(e as unknown as Record<string, unknown>).length ? { claims: claimIdsOf(e as unknown as Record<string, unknown>) } : {}),
    });
  }
  return out;
}

/** Every concept's edges, flags included: computed once per bundle and passed around. */
export interface LineageIndex {
  edges: Map<string, LineageEdge[]>;
  /** v3.2.3: the linked brains this index was built with, when there were any. */
  linked?: LinkedBrains;
  /** v3.2.3: the edges of the concepts linked brains share, keyed `brain://<id>/<path>`. */
  linkedEdges?: Map<string, LineageEdge[]>;
  /** v3.2.3: the same entries with their brain and path, so neither is ever parsed back out of a key. */
  linkedConcepts?: Array<{ brain: string; relPath: string; edges: LineageEdge[] }>;
}

/** The edges of a concept in any bundle the index covers. */
function edgesAt(index: LineageIndex, scope: Scope, relPath: string): LineageEdge[] | undefined {
  return scope.brain === null ? index.edges.get(relPath) : index.linkedEdges?.get(keyOf(scope.brain, relPath));
}

/**
 * Build the edges of every concept, then carry "upstream changed via
 * <successor>" to a fixpoint: an edge into an absorbed note flags when one
 * of its successors carries a flagged non-prior edge (directly or through
 * its own successors). Computed over the whole bundle so the answer never
 * depends on the order concepts are visited in.
 *
 * With `linked` (v3.2.3) the same is done for the concepts each linked
 * brain shares, so a `brain://` edge reads like a local one and a tree
 * can continue on the other side.
 */
export function lineageIndex(bundle: Bundle, linked?: LinkedBrains): LineageIndex {
  const home: Scope = { brain: null, bundle };
  const edges = new Map<string, LineageEdge[]>();
  const linkedEdges = new Map<string, LineageEdge[]>();
  const linkedConcepts: NonNullable<LineageIndex["linkedConcepts"]> = [];
  const index: LineageIndex = linked ? { edges, linked, linkedEdges, linkedConcepts } : { edges };
  const quiet = new Set<string>();
  const all: Array<{ scope: Scope; relPath: string; edges: LineageEdge[] }> = [];
  const scopes: Scope[] = [home];
  for (const [id, view] of linked?.views ?? []) if (view.bundle && id !== linked!.self) scopes.push({ brain: id, bundle: view.bundle });
  for (const scope of scopes) {
    for (const c of scope.bundle.concepts) {
      if (isReservedFile(c.relPath) || c.missingFrontmatter || c.parseError) continue;
      const es = baseEdges(scope, c, bundle, linked);
      const key = keyOf(scope.brain, c.relPath);
      (scope.brain === null ? edges : linkedEdges).set(key, es);
      if (scope.brain !== null) linkedConcepts.push({ brain: scope.brain, relPath: c.relPath, edges: es });
      all.push({ scope, relPath: c.relPath, edges: es });
      if (quietCiter(c)) quiet.add(key);
    }
  }
  const flaggedAt = (from: Scope, ref: string) => {
    const spot = locate(from, ref, bundle, linked);
    return spot !== null && (edgesAt(index, spot.scope, spot.path) ?? []).some((e) => e.role !== "prior" && isFlagged(e));
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const { scope, relPath, edges: es } of all) {
      if (quiet.has(keyOf(scope.brain, relPath))) continue;
      for (const e of es) {
        if (e.via !== null || e.absorbedInto === null || e.role === "prior") continue;
        const through = e.absorbedInto.find((p) => flaggedAt(scope, p));
        if (through) {
          e.via = through;
          changed = true;
        }
      }
    }
  }
  return index;
}

/** The typed upstream edges of one concept, with every flag. */
export function upstream(bundle: Bundle, concept: Concept, index: LineageIndex = lineageIndex(bundle)): LineageEdge[] {
  return index.edges.get(concept.relPath) ?? baseEdges({ brain: null, bundle }, concept, bundle, index.linked);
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

/**
 * What linked brains built on `relPath` (v3.2.3): the concepts they SHARE
 * with this brain that cite it. A concept a linked brain keeps to itself is
 * never listed, so this is a floor, not the whole answer.
 */
export function linkedDownstream(index: LineageIndex, relPath: string): Array<{ brain: string; relPath: string; role: LineageRole | null }> {
  const out: Array<{ brain: string; relPath: string; role: LineageRole | null }> = [];
  for (const c of index.linkedConcepts ?? []) {
    for (const e of c.edges) {
      if (e.linked?.state === "home" && e.linked.path === relPath) out.push({ brain: c.brain, relPath: c.relPath, role: e.role });
    }
  }
  return out;
}

/**
 * `downstream`, plus the concepts of this bundle that cite `relPath` the
 * long way (`brain://<this brain>/...`): with linked brains read, upstream
 * treats those as local edges, so downstream lists them too.
 */
function downstreamWith(bundle: Bundle, relPath: string, index: LineageIndex): Array<{ relPath: string; role: LineageRole | null }> {
  const out = downstream(bundle, relPath);
  if (!index.linked) return out;
  for (const [p, es] of index.edges) {
    if (p === relPath || out.some((d) => d.relPath === p)) continue;
    const e = es.find((x) => x.target === relPath && parseBrainResource(x.resource) !== null);
    if (e) out.push({ relPath: p, role: e.role });
  }
  return out;
}

export interface LineageNode {
  relPath: string;
  /** The linked brain this concept lives in (v3.2.3); absent for a concept of this brain. */
  brain?: string;
  title?: string;
  edges: Array<LineageEdge & { node?: LineageNode; successors?: LineageNode[]; cycle?: boolean }>;
}

/**
 * The upstream tree of a concept, `depth` levels deep, cycle-safe (a cycle
 * is a path back to an ancestor). A non-prior edge into an absorbed note
 * continues into its successors; a `prior` edge continues into the note
 * itself, to show history. With linked brains in the index (v3.2.3) a
 * `brain://` edge to a shared concept continues on the other side, through
 * what that brain shares and nothing else.
 */
export function lineageTree(
  bundle: Bundle,
  relPath: string,
  depth = 3,
  ancestors: ReadonlySet<string> = new Set(),
  index: LineageIndex = lineageIndex(bundle),
): LineageNode | null {
  return treeIn({ brain: null, bundle }, bundle, relPath, depth, ancestors, index);
}

function treeIn(scope: Scope, home: Bundle, relPath: string, depth: number, ancestors: ReadonlySet<string>, index: LineageIndex): LineageNode | null {
  const c = getConcept(scope.bundle, relPath);
  if (!c || c.missingFrontmatter || c.parseError) return null;
  const seen = new Set(ancestors).add(keyOf(scope.brain, relPath));
  const node: LineageNode = {
    relPath,
    ...(scope.brain !== null ? { brain: scope.brain } : {}),
    ...(typeof c.frontmatter.title === "string" ? { title: c.frontmatter.title } : {}),
    edges: [],
  };
  const visited = (spot: { scope: Scope; path: string }) => seen.has(keyOf(spot.scope.brain, spot.path));
  for (const edge of edgesAt(index, scope, relPath) ?? baseEdges(scope, c, home, index.linked)) {
    // The concept on the far side of a brain:// edge, when this brain may read it.
    const far =
      edge.linked?.state === "shared" || edge.linked?.state === "home" ? locate(scope, brainResource(edge.linked.brain, edge.linked.path), home, index.linked) : null;
    if (edge.absorbedInto && edge.role !== "prior") {
      const spots = edge.absorbedInto.map((s) => locate(scope, s, home, index.linked)).filter((x): x is { scope: Scope; path: string } => x !== null);
      const fresh = spots.filter((s) => !visited(s));
      const cycle = fresh.length < spots.length;
      const kids =
        depth > 1 ? fresh.map((s) => treeIn(s.scope, home, s.path, depth - 1, seen, index)).filter((n): n is LineageNode => n !== null) : [];
      node.edges.push({ ...edge, ...(kids.length ? { successors: kids } : {}), ...(cycle ? { cycle: true } : {}) });
    } else if (far ? visited(far) : edge.target !== null && seen.has(keyOf(scope.brain, edge.target))) {
      node.edges.push({ ...edge, cycle: true });
    } else if ((far || edge.target) && depth > 1) {
      const child = far ? treeIn(far.scope, home, far.path, depth - 1, seen, index) : treeIn(scope, home, edge.target!, depth - 1, seen, index);
      node.edges.push(child ? { ...edge, node: child } : edge);
    } else {
      node.edges.push(edge);
    }
  }
  return node;
}

/** What a brain:// edge's end reads as. */
function linkedNote(l: LinkedTarget): string {
  if (l.state === "unread") return `${l.brain} not read: ${l.reason ?? "no reason given"}`;
  if (l.state === "missing") return "no concept at this path in this brain";
  if (l.state === "home") return "in this brain";
  if (l.state === "not-shared") return "not shared with this brain (or does not exist)";
  return `shared by ${l.brain}`;
}

/**
 * The bracketed notes of one edge, in reading order. `brain` is the linked
 * brain the citing concept lives in (null: this brain); a successor named
 * by a bare path is in that brain, and is printed with it.
 */
export function edgeNotes(e: LineageEdge & { cycle?: boolean }, brain: string | null = null): string[] {
  const notes: string[] = [];
  const named = (p: string) => (BRAIN_RESOURCE_RE.test(p) ? p : keyOf(brain, p));
  if (e.claims?.length) notes.push(`claim${e.claims.length > 1 ? "s" : ""} ${e.claims.join(", ")}`);
  if (e.upstreamChanged) notes.push("upstream changed since");
  if (e.factChanged) {
    const f = e.factChanged;
    notes.push(
      `fact changed since cited: as of ${f.citedAsOf}, now ${f.currentAsOf}; ` +
        (f.was !== null ? `was ${JSON.stringify(f.was)}` : "the cited value predates the recorded history"),
    );
  }
  if (e.absorbedInto) notes.push(`absorbed into ${e.absorbedInto.map(named).join(", ")}`);
  if (e.via) notes.push(`upstream changed via ${named(e.via)}`);
  if (e.retired && !e.replacementNotShared) notes.push("retired");
  if (e.cycle) notes.push("cycle");
  if (e.replacementNotShared) notes.push("replaced there, and the replacement is not shared with this brain");
  if (e.linked) notes.push(linkedNote(e.linked));
  else if (!e.target) notes.push(/\s/.test(e.resource.trim()) ? "described, not a path" : "outside the bundle");
  return notes;
}

/** One edge as a line; `brain` is the linked brain the citing concept lives in (null: this brain). */
function edgeLine(e: LineageEdge & { cycle?: boolean }, indent: string, brain: string | null = null): string {
  const notes = edgeNotes(e, brain);
  const where = e.target ? keyOf(brain, e.target) : e.resource;
  return `${indent}<- ${e.role ?? "source"}: ${where}${e.title && !e.target ? ` (${e.title})` : ""}${notes.length ? `  [${notes.join("; ")}]` : ""}`;
}

/** Plain-text rendering for the CLI. */
export function formatLineage(bundle: Bundle, relPath: string, depth = 3, index: LineageIndex = lineageIndex(bundle)): string {
  const root = lineageTree(bundle, relPath, depth, new Set(), index);
  if (!root) return `no concept at ${relPath}`;
  const lines = [`${root.relPath}${root.title ? ` - ${root.title}` : ""}`];
  const walk = (n: LineageNode, indent: string) => {
    for (const e of n.edges) {
      lines.push(edgeLine(e, indent, n.brain ?? null));
      if (e.node) walk(e.node, `${indent}   `);
      for (const s of e.successors ?? []) {
        lines.push(`${indent}   => ${keyOf(s.brain ?? null, s.relPath)}${s.title ? ` - ${s.title}` : ""}`);
        walk(s, `${indent}      `);
      }
    }
  };
  walk(root, "  ");
  const down = downstreamWith(bundle, relPath, index);
  const far = linkedDownstream(index, relPath);
  if (down.length || far.length) {
    lines.push("", "built on it:");
    for (const d of down) lines.push(`  -> ${d.relPath}${d.role ? ` (as ${d.role})` : ""}`);
    for (const d of far) lines.push(`  -> ${brainResource(d.brain, d.relPath)}${d.role ? ` (as ${d.role})` : ""}`);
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

/** A `brain://` edge this brain could not read to its end (v3.2.3): information, never a flag. */
export interface UnfollowedEdge {
  path: string;
  edge: LineageEdge;
}

export interface FlaggedReport {
  flagged: FlaggedConcept[];
  builtOn: BuiltOnFlag[];
  /** v3.2.3, only when linked brains were read: the brain:// edges that ended at the border. */
  unfollowed?: UnfollowedEdge[];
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
    /**
     * v3.2.3, only when linked brains were read: the brain:// edges of live
     * concepts. `followed` reached a shared concept; `undated` of those have
     * nothing to compare (no as-of, no snapshot, and a citing concept with
     * no `generated.at`), so they stay quiet whatever changes.
     */
    crossBrain?: { followed: number; unfollowed: number; undated: number };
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
  const unfollowed: UnfollowedEdge[] = [];
  let absorbedEdges = 0;
  let unreadExternalEvidence = 0;
  let inferredDates = 0;
  let followed = 0;
  let undated = 0;
  for (const p of [...index.edges.keys()].sort()) {
    const c = getConcept(bundle, p)!;
    const es = index.edges.get(p)!;
    if (c.frontmatter[DATE_INFERRED_KEY] === true) inferredDates++;
    const mine = es.filter(isFlagged);
    if (mine.length) flagged.push({ path: p, edges: mine });
    if (lifecycle(c.frontmatter) === "deprecated") continue;
    for (const e of es) {
      if (e.role !== "prior" && e.absorbedInto) absorbedEdges++;
      if (e.linked?.state === "missing") {
        // a broken reference to this brain itself: the tree says so; it is no edge into a linked brain
      } else if (e.linked) {
        if (e.linked.state !== "shared") unfollowed.push({ path: p, edge: e });
        else {
          followed++;
          const comparable = !e.retired && !e.absorbedInto && e.role !== "prior" && c.frontmatter.immutable !== true;
          if (comparable && !isFlagged(e) && !e.asOf && !e.lastModified && generatedAt(c.frontmatter) === null) undated++;
        }
      } else if (e.target === null && e.role === "evidence" && isExternalResource(e.resource) && !e.readAt && !e.lastModified) unreadExternalEvidence++;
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
    ...(index.linked ? { unfollowed } : {}),
    counts: {
      flaggedEdges: flagged.reduce((n, f) => n + f.edges.length, 0),
      flaggedConcepts: flagged.length,
      builtOn: builtOn.length,
      absorbedEdges,
      unreadExternalEvidence,
      inferredDates,
      ...(index.linked ? { crossBrain: { followed, unfollowed: unfollowed.length, undated } } : {}),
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
  if (report.unfollowed?.length) {
    lines.push("edges into linked brains that end at the border (not flags):");
    for (const u of report.unfollowed) lines.push(`  ${u.path} <- ${u.edge.resource}  [${linkedNote(u.edge.linked!)}]`);
    lines.push("");
  }
  const k = report.counts;
  const x = k.crossBrain;
  lines.push(
    `${k.flaggedEdges} flagged edge(s) in ${k.flaggedConcepts} concept(s); ${k.builtOn} built on them; ` +
      `${k.absorbedEdges} edge(s) into absorbed or replaced concepts; ` +
      `${k.unreadExternalEvidence} external evidence citation(s) with no read date; ` +
      `${k.inferredDates} inferred date(s) to confirm` +
      (x && x.followed + x.unfollowed > 0
        ? `; ${x.followed + x.unfollowed} edge(s) into linked brains: ${x.followed} followed, ${x.unfollowed} ended at the border` +
          (x.undated ? ` (${x.undated} followed with no date to compare, so they stay quiet)` : "")
        : ""),
  );
  return lines.join("\n");
}

/** The JSON contract of `okf lineage` (documented in docs/lineage.md). */
export const LINEAGE_SCHEMA = "anima-mesh/lineage@1";

export function lineageJson(bundle: Bundle, relPath: string, depth = 3, index: LineageIndex = lineageIndex(bundle)): Record<string, unknown> {
  const far = linkedDownstream(index, relPath);
  return {
    schema: LINEAGE_SCHEMA,
    concept: lineageTree(bundle, relPath, depth, new Set(), index),
    builtOnIt: downstreamWith(bundle, relPath, index),
    ...(far.length ? { builtOnItInLinkedBrains: far } : {}),
  };
}

export function flaggedJson(report: FlaggedReport): Record<string, unknown> {
  return { schema: LINEAGE_SCHEMA, ...report };
}
