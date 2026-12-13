import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept, isConcept } from "./bundle-core.js";
import { isExternalResource, isFrozen, MEMORY_LAYER_KEY, resolvePathField, scalarText, sourceIdOf } from "./facts.js";
import { asList, isAbsent, isReservedFile, LINEAGE_ROLE_KEY, parseActor, type LineageRole } from "./trust.js";

/**
 * Claims and multiplayer (v3.2.0, docs/lineage.md). Pure and Workers-safe.
 *
 * A claim is a footnoted statement: a sentence carrying `[^id]`, where the
 * id is one of the file's own `sources[].id`. One file, one lineage: its
 * `sources` is its whole lineage, and its claims cite into it.
 *
 *  - The checks are scoped to claims files (`type: claims`), outward outputs
 *    (types in the brain's `okf.outwardTypes`) and any file that already
 *    uses footnotes. Older prose files are never flagged: flagging them
 *    would tempt rewrites that void their checks. Every check is a warning.
 *  - Tiers are derived, never stored, like trust tiers: `stated` (a
 *    person said it: the source has `author: human:<id>`), `sourced` (a
 *    record or a concept), `inferred` (a descriptor that names its
 *    premises, `x-animamesh-premises`). The weakest tier propagates through
 *    the graph; a claim that cites only `intent` sources reads `unknown`.
 *    Advisory: `author` is typed text, so a tier is only as honest as its
 *    writer until identities are signed.
 */

export const PREMISES_KEY = "x-animamesh-premises";
export const CONFIRMED_KEY = "x-animamesh-confirmed";

export type ClaimTier = "unknown" | "inferred" | "stated" | "sourced";
const RANK: Record<ClaimTier, number> = { unknown: 0, inferred: 1, stated: 2, sourced: 3 };
const weakest = (a: ClaimTier, b: ClaimTier): ClaimTier => (RANK[a] <= RANK[b] ? a : b);

const FOOTNOTE_REF_RE = /\[\^([^\]\s]+)\](?!:)/g;
/** Inline code spans (`x`, ``x``): a footnote written there is an example, not a citation. */
const INLINE_CODE_RE = /(`+)[^\n]*?\1/g;

/** The body as prose: fenced blocks, inline code and footnote definitions removed. */
function proseOnly(body: string): string {
  const out: string[] = [];
  let fence = false;
  for (const line of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence || FOOTNOTE_DEF_RE.test(line)) continue;
    out.push(line.replace(INLINE_CODE_RE, " "));
  }
  return out.join("\n");
}
const FOOTNOTE_DEF_RE = /^\s*\[\^[^\]\s]+\]:/;

type Entry = Record<string, unknown> & { resource: string };

function entriesOf(c: Concept): Entry[] {
  return asList(c.frontmatter.sources).filter(
    (s): s is Entry => typeof s === "object" && s !== null && !Array.isArray(s) && typeof (s as Entry).resource === "string",
  );
}

const roleOf = (e: Entry): LineageRole | null => (typeof e[LINEAGE_ROLE_KEY] === "string" ? (e[LINEAGE_ROLE_KEY] as LineageRole) : null);

export interface Claim {
  /** 1-based, in reading order. */
  index: number;
  /** The sentence, footnote markers removed. */
  text: string;
  /** The footnote ids it carries, in order, unique. */
  ids: string[];
}

/**
 * The body's prose units: paragraphs with their wrapped lines joined, each
 * list item, heading, quote or table row on its own. Code fences and
 * footnote definitions are skipped.
 */
function proseUnits(body: string): string[] {
  const units: string[] = [];
  let cur = "";
  let kind: "text" | "quote" | "one" = "text";
  let fence = false;
  const flush = () => {
    if (cur.trim()) units.push(cur);
    cur = "";
    kind = "text";
  };
  for (const raw of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(raw)) {
      flush();
      fence = !fence;
      continue;
    }
    if (fence) continue;
    const line = raw.replace(INLINE_CODE_RE, " ");
    if (!line.trim() || FOOTNOTE_DEF_RE.test(line)) {
      flush();
      continue;
    }
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      // a quoted paragraph: its `>` lines join; a bare `>` breaks it
      if (!quote[1]!.trim()) flush();
      else if (kind === "quote") cur = `${cur} ${quote[1]!.trim()}`;
      else {
        flush();
        cur = quote[1]!;
        kind = "quote";
      }
      continue;
    }
    if (/^\s*(#{1,6}\s|\|)/.test(line)) {
      // a heading or a table row stands alone
      flush();
      cur = line;
      kind = "one";
      flush();
      continue;
    }
    if (/^\s*([-*+]\s|\d+[.)]\s)/.test(line)) {
      flush();
      cur = line;
      continue;
    }
    if (kind === "quote") flush();
    cur = cur ? `${cur} ${line.trim()}` : line;
  }
  flush();
  return units;
}

/** A sentence ends at . ! or ?, with its footnote markers either side of the stop. */
const SENTENCE_BREAK_RE = /(?<=[.!?](?:\[\^[^\]\s]+\])*)\s+(?=\S)/g;

/**
 * Where a prose unit's double-quoted spans run. Straight quotes pair in
 * order and curly quotes by nesting; quotes that do not pair up in the unit
 * protect nothing, so a stray inch mark never swallows a paragraph.
 */
function quotedSpans(unit: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  const straight = [...unit.matchAll(/"/g)].map((m) => m.index);
  if (straight.length % 2 === 0) for (let k = 0; k < straight.length; k += 2) spans.push([straight[k]!, straight[k + 1]!]);
  const curly: Array<[number, number]> = [];
  let depth = 0;
  let open = -1;
  for (const m of unit.matchAll(/[“”]/g)) {
    if (m[0] === "“") {
      if (depth === 0) open = m.index;
      depth++;
    } else if (--depth === 0) curly.push([open, m.index]);
    else if (depth < 0) break;
  }
  if (depth === 0) spans.push(...curly);
  return spans;
}

/**
 * The sentences of one prose unit. A stop inside a quoted span does not end
 * the sentence: a quoted form label such as "Where is your studio? (Town,
 * Region)" stays whole, so its claim does not start mid-label.
 */
export function sentencesOf(unit: string): string[] {
  const spans = quotedSpans(unit);
  const out: string[] = [];
  let start = 0;
  for (const m of unit.matchAll(SENTENCE_BREAK_RE)) {
    if (spans.some(([a, b]) => m.index > a && m.index < b)) continue;
    out.push(unit.slice(start, m.index));
    start = m.index + m[0].length;
  }
  out.push(unit.slice(start));
  return out;
}

/** The footnoted sentences of a concept's body (footnote definitions and code excluded). */
export function claimsOf(c: Concept): Claim[] {
  const out: Claim[] = [];
  for (const unit of proseUnits(c.body)) {
    for (const sentence of sentencesOf(unit)) {
      const ids = [...new Set([...sentence.matchAll(FOOTNOTE_REF_RE)].map((m) => m[1]!))];
      if (!ids.length) continue;
      const text = sentence.replace(FOOTNOTE_REF_RE, "").replace(/^[\s>*+#|-]+/, "").replace(/\s+/g, " ").trim();
      out.push({ index: out.length + 1, text: text.length > 200 ? `${text.slice(0, 197)}...` : text, ids });
    }
  }
  return out;
}

/** The files the claims checks look at (02, R24): claims files, outward outputs, and anything already footnoted. */
export function inClaimsScope(c: Concept, outwardTypes: readonly string[]): boolean {
  const t = String(c.frontmatter.type ?? "");
  return t === "claims" || outwardTypes.includes(t) || /\[\^[^\]\s]+\](?!:)/.test(proseOnly(c.body));
}

export interface ClaimIssue {
  rule: string;
  message: string;
}

/**
 * The one-file-one-lineage checks for one concept (warnings, all in
 * V32_RULES). `okf/footnote-source` (v3.1) is untouched and not repeated
 * here: this adds the cases v3.1 left out.
 */
export function checkClaims(bundle: Bundle, c: Concept, outwardTypes: readonly string[]): ClaimIssue[] {
  if (!isConcept(c) || !inClaimsScope(c, outwardTypes)) return [];
  // Frozen and retired files can never be fixed: an immutable record, the
  // constitution, a mirror, or a note a dream retired (like A11 and A12).
  if (isFrozen(c.frontmatter) || c.frontmatter.status === "deprecated") return [];
  const out: ClaimIssue[] = [];
  const entries = entriesOf(c);
  const byId = new Map(entries.filter((e) => sourceIdOf(e) !== null).map((e) => [sourceIdOf(e)!, e]));
  const refs = [...new Set([...proseOnly(c.body).matchAll(FOOTNOTE_REF_RE)].map((m) => m[1]!))];
  const claims = claimsOf(c);

  // 1. footnotes in a scoped file that declares no source ids (v3.1's rule fires only when it has some).
  if (refs.length && byId.size === 0) {
    out.push({ rule: "animamesh/footnote-no-sources", message: `${refs.length} footnote(s) but no \`sources[].id\` to cite: give each source an id the footnotes name` });
  }
  // 2. a source that no footnote cites (intent and guidance are exempt; a
  // source an x-animamesh-history entry names is cited by that entry).
  if (refs.length) {
    const historyIds = new Set(
      asList(c.frontmatter["x-animamesh-history"]).flatMap((h) => (typeof h === "object" && h !== null ? asList((h as Record<string, unknown>).sources).map(scalarText).filter((x): x is string => x !== null) : [])),
    );
    for (const [id, e] of byId) {
      const role = roleOf(e);
      if (role === "intent" || role === "guidance" || refs.includes(id) || historyIds.has(id)) continue;
      out.push({
        rule: "animamesh/uncited-source",
        message: `source \`${id}\` (${role ?? "untyped"}) is cited by no footnote: footnote the sentence it supports; if it only shaped the file, give it \`x-animamesh-role: guidance\`. Keep the source either way`,
      });
    }
  }
  // 3. a split candidate: footnoted sentences in groups that share no
  // lineage. Only where the contract is one topic per file: a dream page
  // (memory-layer: semantic), an outward output, a claims file. A record
  // that lists several facts with a document each is one topic with
  // disjoint sources, and notes and hub pages are many-sourced by nature;
  // sources alone cannot tell a topic apart there.
  const t = String(c.frontmatter.type ?? "");
  const oneTopic = c.frontmatter[MEMORY_LAYER_KEY] === "semantic" || t === "claims" || outwardTypes.includes(t);
  const big = oneTopic ? claimGroups(bundle, c, claims, byId).filter((g) => g.claims >= 2) : [];
  if (big.length >= 2) {
    out.push({
      rule: "animamesh/split-candidate",
      message: `its claims fall into ${big.length} groups that share no sources (${big.map((g) => g.ids.join(", ")).join(" | ")}): one file, one lineage - consider two files`,
    });
  }
  // 4. an outward output with no sources or no footnotes.
  if (outwardTypes.includes(String(c.frontmatter.type ?? "")) && (entries.length === 0 || refs.length === 0)) {
    out.push({
      rule: "animamesh/unsourced-output",
      message: entries.length === 0 ? "an outward output with no `sources`: say what it rests on" : "an outward output whose sentences carry no footnotes: footnote each claim to its source",
    });
  }
  // 5. intent is not support.
  for (const claim of claims) {
    const cited = claim.ids.map((id) => byId.get(id)).filter((e): e is Entry => e !== undefined);
    if (cited.length && cited.every((e) => roleOf(e) === "intent")) {
      out.push({
        rule: "animamesh/intent-only-claim",
        message: `claim ${claim.index} ("${claim.text.slice(0, 60)}") cites only intent sources, so its tier reads unknown: an ask is not support - cite the evidence or guidance it rests on (never relabel the ask as evidence)`,
      });
    }
  }
  return out;
}

/**
 * Footnoted claims grouped by shared lineage, over the support sources only
 * (`evidence`, `prior` and untyped; an ask or a style rule is never a
 * lineage of its own). Two sources belong together when one sentence cites
 * both, when one cites the other, or when both cite a common concept (in
 * the bundle, or the same external resource). A group counts toward a
 * split only when it holds an original (a non-`prior` source): a dream
 * page whose absorbed notes cite nothing in common is one topic, not many.
 */
function claimGroups(bundle: Bundle, c: Concept, claims: Claim[], allById: Map<string, Entry>): Array<{ ids: string[]; claims: number }> {
  const byId = new Map([...allById].filter(([, e]) => roleOf(e) !== "intent" && roleOf(e) !== "guidance"));
  const ids = [...byId.keys()];
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (x: string): string => {
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  for (const claim of claims) {
    const known = claim.ids.filter((id) => byId.has(id));
    for (const id of known.slice(1)) union(known[0]!, id);
  }
  const key = (e: Entry) => resolvePathField(bundle, c.relPath, e.resource) ?? `external:${e.resource.trim()}`;
  const upstreamOf = (k: string): Set<string> => {
    const target = k.startsWith("external:") ? null : getConcept(bundle, k);
    return new Set(target ? entriesOf(target).map((e) => resolvePathField(bundle, target.relPath, e.resource) ?? `external:${e.resource.trim()}`) : []);
  };
  const keys = new Map(ids.map((id) => [id, key(byId.get(id)!)]));
  const ups = new Map([...keys].map(([id, k]) => [id, upstreamOf(k)]));
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i]!, ids[j]!];
      const [ka, kb] = [keys.get(a)!, keys.get(b)!];
      const [ua, ub] = [ups.get(a)!, ups.get(b)!];
      if (ka === kb || ua.has(kb) || ub.has(ka) || [...ua].some((x) => ub.has(x))) union(a, b);
    }
  }
  const groups = new Map<string, { ids: string[]; claims: number }>();
  for (const claim of claims) {
    const known = claim.ids.filter((id) => byId.has(id));
    if (!known.length) continue;
    const root = find(known[0]!);
    const g = groups.get(root) ?? { ids: [], claims: 0 };
    g.claims++;
    for (const id of known) if (!g.ids.includes(id)) g.ids.push(id);
    groups.set(root, g);
  }
  // Every id in a group shares its root, so a group's sources are all its ids.
  for (const [root, g] of groups) for (const id of ids) if (find(id) === root && !g.ids.includes(id)) g.ids.push(id);
  return [...groups.values()].filter((g) => g.ids.some((id) => roleOf(byId.get(id)!) !== "prior"));
}

// ── tiers ──────────────────────────────────────────────────────────────────

export interface ClaimTierResult {
  claim: Claim;
  tier: ClaimTier;
  /** Who confirmed an inferred source this claim rests on (`x-animamesh-confirmed.by`). */
  confirmedBy: string[];
  /** Per footnote: the source and its tier. */
  sources: Array<{ id: string; resource: string; role: LineageRole | null; tier: ClaimTier | "no support" | "missing" }>;
}

/** The tier of one source entry, walking into an in-bundle concept (weakest wins). */
function entryTier(bundle: Bundle, from: Concept, e: Entry, memo: Map<string, ClaimTier>, visiting: Set<string>): ClaimTier {
  if (!isAbsent(e[PREMISES_KEY])) return "inferred";
  const author = parseActor(e.author);
  const target = resolvePathField(bundle, from.relPath, e.resource);
  let tier: ClaimTier;
  if (target) tier = conceptTier(bundle, target, memo, visiting);
  else if (/\s/.test(e.resource.trim())) tier = "unknown";
  else tier = isExternalResource(e.resource) ? "sourced" : "unknown";
  // A person's own words: stated, unless what they cite is weaker still.
  if (author?.kind === "human") tier = target ? weakest("stated", tier) : "stated";
  return tier;
}

/**
 * Concepts whose tier was worked out while a citation cycle was cut (an
 * ancestor still being visited stood in as "sourced"): their value is
 * provisional and never cached, so no answer depends on which claim was
 * asked first. The cycle's entry point itself is exact and is cached.
 */
const PROVISIONAL = new WeakMap<Map<string, ClaimTier>, Set<string>>();

/** A concept's tier: the weakest of its claims, else of its supporting sources; a record with no sources stands as sourced. */
export function conceptTier(bundle: Bundle, relPath: string, memo: Map<string, ClaimTier> = new Map(), visiting: Set<string> = new Set()): ClaimTier {
  const hit = memo.get(relPath);
  if (hit) return hit;
  const c = getConcept(bundle, relPath);
  if (!c || !isConcept(c)) return "sourced";
  let provisional = PROVISIONAL.get(memo);
  if (!provisional) PROVISIONAL.set(memo, (provisional = new Set()));
  if (visiting.has(relPath)) {
    // A cycle back to relPath: everything visited since it rests on its answer.
    const path = [...visiting];
    for (const p of path.slice(path.indexOf(relPath) + 1)) provisional.add(p);
    return "sourced";
  }
  visiting.add(relPath);
  const claims = claimsOf(c);
  let tier: ClaimTier = "sourced";
  if (claims.length) {
    for (const t of claims.map((cl) => claimTier(bundle, c, cl, memo, visiting).tier)) tier = weakest(tier, t);
  } else {
    for (const e of entriesOf(c)) if (roleOf(e) !== "intent" && roleOf(e) !== "prior") tier = weakest(tier, entryTier(bundle, c, e, memo, visiting));
  }
  visiting.delete(relPath);
  if (provisional.has(relPath)) provisional.delete(relPath);
  else memo.set(relPath, tier);
  return tier;
}

export function claimTier(bundle: Bundle, c: Concept, claim: Claim, memo: Map<string, ClaimTier> = new Map(), visiting: Set<string> = new Set()): ClaimTierResult {
  const byId = new Map(entriesOf(c).filter((e) => sourceIdOf(e) !== null).map((e) => [sourceIdOf(e)!, e]));
  const sources: ClaimTierResult["sources"] = [];
  const confirmedBy: string[] = [];
  let tier: ClaimTier | null = null;
  for (const id of claim.ids) {
    const e = byId.get(id);
    if (!e) {
      sources.push({ id, resource: "", role: null, tier: "missing" });
      continue;
    }
    const role = roleOf(e);
    if (role === "intent") {
      sources.push({ id, resource: e.resource, role, tier: "no support" });
      continue;
    }
    const t = entryTier(bundle, c, e, memo, visiting);
    sources.push({ id, resource: e.resource, role, tier: t });
    tier = tier === null ? t : weakest(tier, t);
    const conf = e[CONFIRMED_KEY];
    const by = typeof conf === "object" && conf !== null ? (conf as Record<string, unknown>).by : undefined;
    if (typeof by === "string" && !confirmedBy.includes(by)) confirmedBy.push(by);
  }
  return { claim, tier: tier ?? "unknown", confirmedBy, sources };
}

/** `okf lineage --claims <path>`: every claim with its tier. */
export function claimTiers(bundle: Bundle, relPath: string): ClaimTierResult[] | null {
  const c = getConcept(bundle, relPath);
  if (!c || !isConcept(c)) return null;
  const memo = new Map<string, ClaimTier>();
  return claimsOf(c).map((cl) => claimTier(bundle, c, cl, memo));
}

export function formatClaimTiers(relPath: string, title: string | undefined, results: ClaimTierResult[]): string {
  const lines = [`${relPath}${title ? ` - ${title}` : ""}: ${results.length} claim(s)`];
  const counts: Record<ClaimTier, number> = { unknown: 0, inferred: 0, stated: 0, sourced: 0 };
  for (const r of results) {
    counts[r.tier]++;
    lines.push(`  ${r.claim.index}. ${r.claim.text}`);
    lines.push(
      `     ${r.tier}${r.confirmedBy.length ? ` (confirmed by ${r.confirmedBy.join(", ")})` : ""} <- ` +
        r.sources.map((s) => `[^${s.id}] ${s.role ?? "source"}: ${s.resource || "(no such source)"} (${s.tier})`).join("; "),
    );
  }
  if (results.length) {
    const weakestTier = results.map((r) => r.tier).reduce(weakest);
    lines.push("", `weakest: ${weakestTier} (${counts.sourced} sourced, ${counts.stated} stated, ${counts.inferred} inferred, ${counts.unknown} unknown). Tiers are advisory: \`author\` is typed text.`);
  }
  return lines.join("\n");
}

// ── credit ─────────────────────────────────────────────────────────────────

export interface CreditRow {
  actor: string;
  kind: "person" | "agent" | "process" | "other";
  /** Footnotes in the output whose source this actor authored, or wrote. */
  footnotes: number;
  /** Concepts this actor wrote (`generated.by`), the output and everything it rests on. */
  wrote: string[];
  /** Source entries this actor authored (`sources[].author`), anywhere in the graph. */
  authored: number;
}

/**
 * `okf credit <path>`: who contributed what to one output, from the bundle
 * alone (never git): `sources[].author`, footnote counts per source, and
 * `generated.by` of the output and every concept upstream of it.
 */
export function credit(bundle: Bundle, relPath: string, maxDepth = 6): CreditRow[] | null {
  const root = getConcept(bundle, relPath);
  if (!root || !isConcept(root)) return null;
  const rows = new Map<string, CreditRow>();
  const row = (raw: string): CreditRow | null => {
    const a = parseActor(raw);
    if (!a) return null;
    const kind = a.kind === "human" ? "person" : a.kind === "agent" ? "agent" : a.kind === "process" ? "process" : "other";
    const r = rows.get(a.raw) ?? { actor: a.raw, kind, footnotes: 0, wrote: [], authored: 0 };
    rows.set(a.raw, r);
    return r;
  };
  const writer = (c: Concept): string | null => {
    const g = c.frontmatter.generated;
    const by = typeof g === "object" && g !== null && !Array.isArray(g) ? (g as Record<string, unknown>).by : undefined;
    return typeof by === "string" ? by : null;
  };
  // Footnotes in the output, credited to the source's author, else to whoever wrote the cited concept.
  const byId = new Map(entriesOf(root).filter((e) => sourceIdOf(e) !== null).map((e) => [sourceIdOf(e)!, e]));
  for (const m of proseOnly(root.body).matchAll(FOOTNOTE_REF_RE)) {
    const e = byId.get(m[1]!);
    if (!e) continue;
    const target = resolvePathField(bundle, root.relPath, e.resource);
    const who = typeof e.author === "string" ? e.author : target ? writer(getConcept(bundle, target)!) : null;
    const r = who ? row(who) : null;
    if (r) r.footnotes++;
  }
  // The graph: the output and everything upstream, cycle-safe and bounded.
  const seen = new Set<string>();
  let frontier = [relPath];
  for (let depth = 0; frontier.length && depth <= maxDepth; depth++) {
    const next: string[] = [];
    for (const p of frontier) {
      if (seen.has(p)) continue;
      seen.add(p);
      const c = getConcept(bundle, p);
      if (!c || !isConcept(c) || isReservedFile(p)) continue;
      const w = writer(c);
      const r = w ? row(w) : null;
      if (r && !r.wrote.includes(p)) r.wrote.push(p);
      for (const e of entriesOf(c)) {
        if (typeof e.author === "string") {
          const ra = row(e.author);
          if (ra) ra.authored++;
        }
        const t = resolvePathField(bundle, p, e.resource);
        if (t && !seen.has(t)) next.push(t);
      }
    }
    frontier = next;
  }
  return [...rows.values()].sort((a, b) => b.footnotes - a.footnotes || b.wrote.length - a.wrote.length || a.actor.localeCompare(b.actor));
}

export function formatCredit(relPath: string, rows: CreditRow[]): string {
  const lines = [`okf credit ${relPath} - from footnotes, sources[].author and generated.by (no git)`, "", "| Contributor | Kind | Footnotes | Wrote | Authored sources |", "|---|---|---|---|---|"];
  for (const r of rows) lines.push(`| ${r.actor} | ${r.kind} | ${r.footnotes} | ${r.wrote.length} | ${r.authored} |`);
  if (!rows.length) lines.push("| (nobody recorded) | | | | |");
  lines.push("", "Advisory: actors are typed text until identities are signed.");
  return lines.join("\n");
}
