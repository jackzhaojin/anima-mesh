import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept } from "./bundle-core.js";
import {
  asList,
  generatedAt,
  isPreV03,
  isReservedFile,
  lifecycle,
  toInstant,
  LINEAGE_ROLE_KEY,
  LINEAGE_ROLES,
  type LineageRole,
} from "./trust.js";

/**
 * Medium-level lineage (v3.0.0, docs/okf-v0.3.md#lineage). Pure and
 * Workers-safe.
 *
 * OKF v0.3 has no lineage field: a `sources` entry whose `resource` is a
 * concept in the bundle is already a derivation edge (SPEC §5.1, §6.4).
 * AnimaMesh types that edge with one extension key on the ENTRY,
 * `x-animamesh-role` (intent | evidence | prior | guidance), and derives
 * everything else. The role belongs to the edge, never to the cited
 * concept: one decision can be intent for one deliverable and guidance for
 * another. An entry without a role is an untyped source.
 *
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
 *  - Frozen records never flag: a deprecated or `immutable: true` concept,
 *    and an edge to a deprecated source (a prior draft replaced by this one).
 *
 * Nothing here gates anything; it is a reading aid for agents and people.
 */

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

export interface LineageEdge {
  /** The `sources[].id`, when the entry has one. */
  id?: string;
  resource: string;
  title?: string;
  /** The role declared on the entry, if any. */
  role: LineageRole | null;
  /** The in-bundle concept the resource resolves to, or null (external, descriptor, broken). */
  target: string | null;
  /** True when the target changed meaningfully after the snapshot on the edge (or after this concept, without one). */
  upstreamChanged: boolean;
}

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

function roleOf(v: unknown): LineageRole | null {
  return LINEAGE_ROLES.includes(v as LineageRole) ? (v as LineageRole) : null;
}

/** The typed upstream edges of one concept. */
export function upstream(bundle: Bundle, concept: Concept): LineageEdge[] {
  const mine = generatedAt(concept.frontmatter);
  const frozen = lifecycle(concept.frontmatter) === "deprecated" || concept.frontmatter.immutable === true;
  const out: LineageEdge[] = [];
  for (const s of asList(concept.frontmatter.sources)) {
    if (typeof s !== "object" || s === null) continue;
    const e = s as Record<string, unknown>;
    if (typeof e.resource !== "string") continue;
    const target = resolvePathField(bundle, concept.relPath, e.resource);
    const source = target ? getConcept(bundle, target)! : null;
    const theirs = source ? generatedAt(source.frontmatter) : null;
    const snapshot = toInstant(e.last_modified) ?? mine;
    const quiet = frozen || (source !== null && lifecycle(source.frontmatter) === "deprecated");
    out.push({
      ...(typeof e.id === "string" ? { id: e.id } : {}),
      resource: e.resource,
      ...(typeof e.title === "string" ? { title: e.title } : {}),
      role: roleOf(e[LINEAGE_ROLE_KEY]),
      target,
      upstreamChanged: !quiet && snapshot !== null && theirs !== null && theirs > snapshot,
    });
  }
  return out;
}

/** Concepts whose `sources` resolve to `relPath`: what was built on it (computed, never stored). */
export function downstream(bundle: Bundle, relPath: string): Array<{ relPath: string; role: LineageRole | null }> {
  const out: Array<{ relPath: string; role: LineageRole | null }> = [];
  for (const c of bundle.concepts) {
    if (isReservedFile(c.relPath) || c.missingFrontmatter || c.parseError || c.relPath === relPath) continue;
    for (const edge of upstream(bundle, c)) {
      if (edge.target === relPath) out.push({ relPath: c.relPath, role: edge.role });
    }
  }
  return out;
}

export interface LineageNode {
  relPath: string;
  title?: string;
  edges: Array<LineageEdge & { node?: LineageNode; cycle?: boolean }>;
}

/** The upstream tree of a concept, `depth` levels deep, cycle-safe (a cycle is a path back to an ancestor). */
export function lineageTree(bundle: Bundle, relPath: string, depth = 3, ancestors: ReadonlySet<string> = new Set()): LineageNode | null {
  const c = getConcept(bundle, relPath);
  if (!c || c.missingFrontmatter || c.parseError) return null;
  const seen = new Set(ancestors).add(relPath);
  const node: LineageNode = {
    relPath,
    ...(typeof c.frontmatter.title === "string" ? { title: c.frontmatter.title } : {}),
    edges: [],
  };
  for (const edge of upstream(bundle, c)) {
    if (edge.target && seen.has(edge.target)) {
      node.edges.push({ ...edge, cycle: true });
    } else if (edge.target && depth > 1) {
      const child = lineageTree(bundle, edge.target, depth - 1, seen);
      node.edges.push(child ? { ...edge, node: child } : edge);
    } else {
      node.edges.push(edge);
    }
  }
  return node;
}

/** Plain-text rendering for the CLI. */
export function formatLineage(bundle: Bundle, relPath: string, depth = 3): string {
  const root = lineageTree(bundle, relPath, depth);
  if (!root) return `no concept at ${relPath}`;
  const lines = [`${root.relPath}${root.title ? ` - ${root.title}` : ""}`];
  const walk = (n: LineageNode, indent: string) => {
    for (const e of n.edges) {
      const role = e.role ?? "source";
      const where = e.target ?? e.resource;
      const outside = e.target ? "" : /\s/.test(e.resource.trim()) ? "described, not a path" : "outside the bundle";
      const flags = [e.upstreamChanged ? "upstream changed since" : "", e.cycle ? "cycle" : "", outside].filter(Boolean);
      lines.push(`${indent}<- ${role}: ${where}${e.title && !e.target ? ` (${e.title})` : ""}${flags.length ? `  [${flags.join(", ")}]` : ""}`);
      if (e.node) walk(e.node, `${indent}   `);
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
