import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept, isConcept } from "./bundle-core.js";
import { claimIdsOf, claimSectionsOf, claimTier, type ClaimTier } from "./claims.js";
import { resolvePathField, sourceIdOf } from "./facts.js";
import { asList, parseActor, scalarText } from "./trust.js";

/**
 * `okf claims answers` (v3.3, docs/lineage.md): the request, read from its
 * own side. Pure and Workers-safe.
 *
 * Claims are made for something: a request for proposals, an application
 * form, a posting, what a tax preparer asks for. Each claim says which part
 * of it the claim answers (its Serves line). This turns that around: for
 * each numbered point of the request, which claims answer it, whether an
 * output took one of them, and which points a person left out on purpose.
 * What is left is what nobody noticed.
 *
 * It reads ids and counts. Whether a claim really answers the point it
 * names is a reviewer's question (the claims skill), and so is whether the
 * request was written down whole.
 */

/** On the source entry that cites the request: the points a person decided to leave out. */
export const LEFT_OUT_KEY = "x-animamesh-left-out";

export interface RequestPoint {
  id: string;
  /** What the point asks, as the request says it. */
  text: string;
}

export interface PointClaim {
  id: string;
  file: string;
  tier: ClaimTier;
  /** The outputs that name this claim; empty when no output was asked about. */
  takenBy: string[];
}

/**
 * `answered`: a claim with something under it names the point, and an output took it.
 * `not-taken`: there is such a claim, and none of the outputs takes it.
 * `unsupported`: only claims with nothing under them name the point.
 * `left-out`: nobody answers it, and a named person decided so, with a reason.
 * `open`: nobody answers it and nobody said so.
 */
export type PointState = "answered" | "not-taken" | "unsupported" | "left-out" | "open";

export interface PointAnswer extends RequestPoint {
  state: PointState;
  claims: PointClaim[];
  leftOut?: { by: string; why: string; at?: string; in: string };
}

export interface ClaimsAnswers {
  path: string;
  title?: string;
  /** The outputs the claims were held against; empty when the question is only what the claims could answer. */
  outputs: string[];
  points: PointAnswer[];
  /** What looks like a point of the request and could not be counted as one. While there is any, nothing passes. */
  uncounted: string[];
  /** What a reader should know about the count: a range that answers nothing, an output that names no claims. */
  notes: string[];
}

type Entry = Record<string, unknown>;
const entriesOf = (c: Concept): Entry[] => asList(c.frontmatter.sources).filter((e): e is Entry => typeof e === "object" && e !== null && !Array.isArray(e));

// ── the points of a request ────────────────────────────────────────────────

/**
 * A point's id, as requests write them: `4.1`, `2.1.3`, `4.1A`, `4.1(b)`,
 * `3a`, `7(c)`, `Q3`, `B4a`, `REQ-12`, `FR-SEC-01`, `A.1`. Never a bare
 * number: a claim that serves "3" cannot be told from "within 3 weeks".
 */
const SUB = String.raw`(?:\([A-Za-z0-9]{1,3}\))`;
const ID = String.raw`(?:\d{1,4}(?:\.\d{1,4}){1,4}[A-Za-z]?${SUB}{0,3}|\d{1,4}(?:[a-z]|${SUB}{1,3})|[A-Za-z]{1,8}(?:[-.][A-Za-z]{1,8}){0,3}[-.]?\d{1,6}(?:\.\d{1,4}){0,4}[a-z]?${SUB}{0,3})`;
/** What an id may not run into: `4.1` is not in `4.12`, `4.1.2`, `4.1(b)` or `W3C`. */
const END = String.raw`(?![A-Za-z0-9]|[.\-]\d|\([A-Za-z0-9]{1,3}\))`;
/** The word a request may put before the number: "Requirement 4.2", "Question Q1", "§ 4.2". */
const KIND_WORDS = ["requirements?", "criteri(?:on|a)", "questions?", "points?", "items?", "sections?", "clauses?", "parts?", "lines?", "paragraphs?", "req\\.?", "ref\\.?", "nos?\\.?", "nr\\.?"];
const KIND = `(?:(?:${KIND_WORDS.map((w) => `[${w[0]!.toUpperCase()}${w[0]}]${w.slice(1)}`).join("|")})[ \\t]+|\u00a7[ \\t]*)?`;
/** 1 opening bold, 2 an id, 3 a bare number, 4 closing bold, 5 a stop. */
const LEAD = String.raw`(\*\*|__)?${KIND}(?:(${ID})${END}|(\d{1,4})(?![A-Za-z0-9]|[.(\-][A-Za-z0-9]))(\*\*|__)?([.:)])?(?:\*\*|__)?`;
const AFTER = String.raw`(?=\s|$|\*\*|__|[-\u2013\u2014])`;
const HEADING_RE = new RegExp(String.raw`^ {0,3}#{1,6}[ \t]+${LEAD}${AFTER}`);
const ITEM_RE = new RegExp(String.raw`^\s*(?:[-*+]|\d{1,3}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?${LEAD}${AFTER}`);
const PLAIN_RE = new RegExp(String.raw`^\s*${LEAD}${AFTER}`);
/** A first column that numbers its rows, by its header. An empty header counts: a wrong guess leaves a point open, never answered. */
const TABLE_HEAD_RE = /^(?:#|(?:ids?|refs?|references?|nos?|nr|num|numbers?|items?|points?|questions?|reqs?|requirements?|criteri(?:on|a)|sections?|clauses?|parts?|lines?|paragraphs?|paras?)\.?(?: ?(?:ids?|refs?|nos?|nr|numbers?|#)\.?)?)?$/i;

const CELL_RE = new RegExp(`^${KIND}(?:(${ID})|(\\d{1,4}))[.:)]?$`);

const plain = (s: string): string =>
  s
    .replace(/\[\^[^\]\s[]+\]/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The body's lines with code fences, HTML comments and quote marks taken off. A comment mark inside inline code is text. */
function linesOf(body: string): string[] {
  const out: string[] = [];
  let fence = false;
  let comment = false;
  for (const raw of body.split("\n")) {
    const line = raw.replace(/^\s*(?:>[ \t]?)+/, "");
    if (!comment && /^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      out.push("");
      continue;
    }
    if (fence) continue;
    const seen = line.replace(/`[^`]*`/g, (m) => "x".repeat(m.length));
    let kept = "";
    for (let i = 0; i <= line.length; ) {
      const at = seen.indexOf(comment ? "-->" : "<!--", i);
      if (at === -1) {
        if (!comment) kept += line.slice(i);
        break;
      }
      if (!comment) kept += line.slice(i, at);
      i = at + (comment ? 3 : 4);
      comment = !comment;
    }
    out.push(kept);
  }
  return out;
}

export interface RequestReading {
  points: RequestPoint[];
  /** Headings that only group others (`### 4.1 Content` over `4.1.1`): not points themselves. */
  groups: string[];
  /** Ids the request uses more than once: only the first is counted. */
  repeated: string[];
  /** Lines numbered in a way this cannot use (a bare `7`), as they stand. */
  unread: string[];
}

/**
 * The numbered points of a request: a heading that opens with an id, a list
 * item or a paragraph that does (in bold, with a stop after it, or before a
 * capital letter), or a row of a table whose first column is the number. A
 * point read that is not one stays open and somebody looks; a point not
 * read is gone. So where a line could be either, it is read, and a line
 * whose number cannot be used is handed back.
 */
export function requestPoints(c: Concept): RequestReading {
  const found: Array<RequestPoint & { heading: boolean }> = [];
  const repeated: string[] = [];
  const unread: string[] = [];
  const add = (id: string, text: string, heading = false) => {
    if (found.some((p) => p.id.toLowerCase() === id.toLowerCase())) repeated.push(id);
    else found.push({ id, text: text.trim(), heading });
  };
  let table: "none" | "points" | "other" = "none";
  // Whether a line may still belong to the point above it, whether that point was a plain line (then the next one
  // may be a point too), and whether a paragraph may begin here.
  let open = false;
  let wasPlain = false;
  let fresh = true;
  for (const line of linesOf(c.body)) {
    if (/^\s*\|/.test(line)) {
      open = false;
      const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map(plain);
      if (table === "none") table = TABLE_HEAD_RE.test(cells[0] ?? "") ? "points" : "other";
      else if (table === "points" && !/^:?-+:?$/.test(cells[0] ?? "")) {
        const at = CELL_RE.exec(cells[0] ?? "");
        // Rows counted 1, 2, 3 beside a column that holds the request's own ids.
        const next = at && !at[1] ? CELL_RE.exec(cells[1] ?? "") : null;
        if (at?.[1]) add(at[1], cells[1] ?? "");
        else if (next?.[1]) add(next[1], cells[2] ?? "");
        else if (at) unread.push(plain(line.replace(/\|/g, " ")));
      }
      continue;
    }
    table = "none";
    if (!line.trim()) {
      // A heading with only its number is still waiting for its words.
      open = open && found.at(-1)!.text === "";
      fresh = true;
      continue;
    }
    if (/^\s*\[\^[^\]\s[]+\]:/.test(line)) {
      open = false;
      continue;
    }
    const heading = HEADING_RE.exec(line);
    const item = heading ? null : ITEM_RE.exec(line);
    const lead = heading ?? item ?? (fresh || (open && wasPlain) ? PLAIN_RE.exec(line) : null);
    const isItem = /^\s*(?:[-*+]|\d{1,3}[.)])[ \t]/.test(line);
    if (lead) {
      const rest = line.slice(lead[0].length).replace(/^(?:\*\*|__|[.:)]|[ \t]|[-\u2013\u2014](?=\s))+/, "");
      const marked = !!lead[1] || !!lead[5];
      // Unmarked, a number opens a point before a capital letter; "4.1 million pages" is a sentence.
      const capital = /^["'(\u201c\u2018]?[A-Z]/.test(rest);
      if (heading || marked || capital) {
        if (lead[2]) {
          add(lead[2], plain(rest.replace(/[ \t]#+[ \t]*$/, "")), !!heading);
          open = true;
          wasPlain = !heading && !item;
          fresh = false;
          continue;
        }
        // `- **7** Why you?` is a point this cannot use. A heading `## 7. Annexes` numbers a chapter, a list ordinal is
        // layout, and `- **30 weeks** from the start` is a quantity.
        if (!heading && lead[1] && (lead[4] || lead[5] || capital)) unread.push(plain(line).replace(/^(?:[-*+]|\d{1,3}[.)]) /, ""));
      }
    }
    if (open && !heading && !isItem && !/^ {0,3}#{1,6}\s/.test(line)) {
      const last = found.at(-1)!;
      last.text = `${last.text} ${plain(line)}`.trim();
    } else open = false;
    fresh = false;
  }
  const under = (p: RequestPoint) => found.some((q) => q !== p && q.id.length > p.id.length && q.id.toLowerCase().startsWith(p.id.toLowerCase()) && /^[.(]/.test(q.id.slice(p.id.length)));
  const groups = found.filter((p) => p.heading && under(p));
  return {
    points: found.filter((p) => !groups.includes(p)).map(({ id, text }) => ({ id, text })),
    groups: groups.map((p) => p.id),
    repeated: [...new Set(repeated)],
    unread,
  };
}

// ── what a Serves line names ───────────────────────────────────────────────

const TOKEN_RE = new RegExp(String.raw`(?<![A-Za-z0-9.$\u20ac\u00a3\-])${ID}${END}`, "g");
const JOINED_RE = new RegExp(String.raw`(?<![A-Za-z0-9.\-])(${ID})(-{1,3})(?=${ID}${END})`, "g");
/** What joins the two ends of a range, with a word or a sign before the second number: "4.1 to 4.8", "4.1 up to and including requirement 4.8". */
const RANGE_RE = new RegExp(String.raw`^\s*(?:-{1,3}|[\u2010-\u2015\u2212]|\.{2,3}|\u2026|(?:all the way )?(?:up )?(?:to|through|thru|until|till)(?: to)?(?: and including)?)\s*(?:the )?${KIND}\s*$`, "i");
const RANGE_NUMBER_RE = /^\s*(?:-{1,3}|[\u2010-\u2015\u2212]|\.{2,3}|\u2026|(?:up )?(?:to|through|thru|until|till))\s*\d/i;
/** What makes a number a quantity or a quarter and not a point: "4.2 seconds", "4.5%", "Q3 of 2027". */
const QUANTITY_RE = /^\s*(?:%|percent\b|(?:million|billion|thousand|hundred|dozen|seconds?|minutes?|hours?|days?|weeks?|months?|years?|euros?|dollars?|pounds?|times|ms|gb|mb|km)\b|(?:of |in )?(?:19|20)\d\d\b)/i;

/**
 * The points named in a stretch of a Serves line. A range names none of
 * them: a claim that says it serves everything has not said what it
 * answers, and counting its ends would hide the very gap this looks for.
 */
function pointsNamed(stretch: string, points: readonly RequestPoint[], groups: readonly string[]): { ids: string[]; ranges: string[] } {
  const text = stretch.replace(/[*_\u00a7]/g, " ").replace(JOINED_RE, "$1 $2 ");
  const known = new Map(points.map((p) => [p.id.toLowerCase(), p.id]));
  const ours = (id: string) => known.has(id.toLowerCase()) || groups.some((g) => g.toLowerCase() === id.toLowerCase());
  const tokens = [...text.matchAll(TOKEN_RE)].map((m) => ({ id: m[0], at: m.index, end: m.index + m[0].length }));
  const inRange = new Set<number>();
  const ranges: string[] = [];
  tokens.forEach((t, i) => {
    const next = tokens[i + 1];
    if (next && RANGE_RE.test(text.slice(t.end, next.at)) && (ours(t.id) || ours(next.id))) {
      inRange.add(i).add(i + 1);
      ranges.push(text.slice(t.at, next.end).replace(/\s+/g, " "));
    } else if (ours(t.id) && RANGE_NUMBER_RE.test(text.slice(t.end))) {
      inRange.add(i);
      ranges.push(`${text.slice(t.at, t.end + 12).replace(/\s+/g, " ").trim()}`);
    }
  });
  const ids = tokens.filter((t, i) => !inRange.has(i) && !QUANTITY_RE.test(text.slice(t.end))).map((t) => known.get(t.id.toLowerCase()));
  return { ids: [...new Set(ids.filter((x): x is string => x !== undefined))], ranges };
}

/** A Serves line cut at its footnotes: each stretch belongs to the footnotes that follow it. The last one may have none. */
function stretches(raw: string): Array<{ text: string; ids: string[] }> {
  const out: Array<{ text: string; ids: string[] }> = [];
  let at = 0;
  for (const m of raw.matchAll(/(?:\[\^[^\]\s[]+\])+/g)) {
    out.push({ text: raw.slice(at, m.index), ids: [...m[0].matchAll(/\[\^([^\]\s[]+)\]/g)].map((x) => x[1]!) });
    at = m.index + m[0].length;
  }
  out.push({ text: raw.slice(at), ids: [] });
  return out.filter((x) => x.text.trim());
}

// ── the answers ────────────────────────────────────────────────────────────

/**
 * The request at `requestPath`, point by point, against every claims file
 * of the bundle that cites it. With `outputs`, a claim counts only when one
 * of them names it (`x-animamesh-claims`). Null when there is no concept at
 * the request's path, or at one of the outputs': an output that cannot be
 * read has answered nothing, and is never passed over.
 */
export function claimsAnswers(bundle: Bundle, requestPath: string, outputs: readonly string[] = []): ClaimsAnswers | null {
  const request = getConcept(bundle, requestPath);
  if (!request || !isConcept(request)) return null;
  const outs = [...new Set(outputs)].map((o) => getConcept(bundle, o));
  if (outs.some((c) => c === undefined || !isConcept(c))) return null;
  const outputConcepts = outs as Concept[];
  const { points, groups, repeated, unread } = requestPoints(request);
  const notes: string[] = [];

  const targetOf = (c: Concept, e: Entry): string | null => (typeof e.resource === "string" ? resolvePathField(bundle, c.relPath, e.resource) : null);
  const citing = (c: Concept): Entry[] => entriesOf(c).filter((e) => targetOf(c, e) === requestPath);

  // Which claims each output takes, by claims file.
  const taken = new Map<string, Map<string, string[]>>();
  for (const o of outputConcepts) {
    for (const e of entriesOf(o)) {
      const file = targetOf(o, e);
      const target = file ? getConcept(bundle, file) : undefined;
      if (!file || !target || target.frontmatter.type !== "claims") continue;
      const ids = claimIdsOf(e);
      if (!ids.length) notes.push(`${o.relPath} cites ${file} and does not say which claims it took (x-animamesh-claims): none of them is counted`);
      const byId = taken.get(file) ?? new Map<string, string[]>();
      for (const id of ids) byId.set(id, [...new Set([...(byId.get(id) ?? []), o.relPath])]);
      taken.set(file, byId);
    }
  }

  const memo = new Map<string, ClaimTier>();
  const numbered = new Map<string, boolean>();
  /** Whether another file a claims file cites has numbered points of its own, so a bare number could be one of those. */
  const alsoNumbered = (path: string): boolean => {
    let is = numbered.get(path);
    if (is === undefined) {
      const c = getConcept(bundle, path);
      numbered.set(path, (is = !!c && isConcept(c) && c.frontmatter.type !== "claims" && requestPoints(c).points.length > 0));
    }
    return is;
  };
  const serving = new Map<string, PointClaim[]>(points.map((p) => [p.id, []]));
  const claimsFiles = bundle.concepts.filter((c) => isConcept(c) && c.frontmatter.type === "claims" && c.frontmatter.status !== "deprecated" && c.relPath !== requestPath);
  for (const c of claimsFiles) {
    const cites = citing(c);
    if (!cites.length) continue;
    const sections = claimSectionsOf(c);
    if (!sections.length) notes.push(`${c.relPath} cites the request and has no claim sections, so what each of its claims answers cannot be read`);
    const requestIds = new Set(cites.map(sourceIdOf));
    const others = entriesOf(c).map((e) => targetOf(c, e)).filter((t): t is string => t !== null && t !== requestPath);
    for (const s of sections) {
      if (!s.servesRaw) continue;
      const ids = new Set<string>();
      const parts = stretches(s.servesRaw);
      const cited = parts.some((x) => x.ids.length);
      for (const part of parts) {
        // A number belongs to the source footnoted after it. With no footnote on the line it is this request's
        // only when the file cites nothing else with numbered points; after the last footnote it is nobody's.
        const mine = part.ids.length ? part.ids.some((id) => requestIds.has(id)) : !cited && !others.some(alsoNumbered);
        const named = pointsNamed(part.text, points, groups);
        if (!mine) {
          if (!part.ids.length && named.ids.length) notes.push(`${s.id} in ${c.relPath} serves ${named.ids.join(", ")} and does not say of which source (a footnote after the number): not counted`);
          continue;
        }
        for (const r of named.ranges) notes.push(`${s.id} in ${c.relPath} serves "${r}": a range answers nothing until it names each point`);
        for (const id of named.ids) ids.add(id);
      }
      if (!ids.size) continue;
      if (s.retired) {
        notes.push(`${s.id} in ${c.relPath} is retired and answers nothing now`);
        continue;
      }
      // The request says what was asked. It is never what makes an answer true, so it is no support here.
      const { tier } = claimTier(bundle, c, { index: 0, text: s.text, ids: s.ids.filter((id) => !requestIds.has(id)) }, memo);
      for (const id of ids) serving.get(id)!.push({ id: s.id, file: c.relPath, tier, takenBy: taken.get(c.relPath)?.get(s.id) ?? [] });
    }
  }

  // The points a person left out: on the outputs asked about and on the claims files those cite. With no output
  // named, wherever somebody wrote it down.
  const leftOut = new Map<string, NonNullable<PointAnswer["leftOut"]>>();
  const holders = outs.length ? [...outputConcepts, ...claimsFiles.filter((c) => taken.has(c.relPath))] : bundle.concepts.filter((x) => isConcept(x) && x.frontmatter.status !== "deprecated");
  const numbers = [...points.map((p) => p.id), ...groups];
  for (const c of holders) {
    for (const e of citing(c)) {
      for (const raw of asList(e[LEFT_OUT_KEY])) {
        const item: Entry = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Entry) : { point: raw };
        const said = scalarText(item.point) ?? "";
        const point = points.find((p) => p.id.toLowerCase() === said.toLowerCase());
        // Unquoted, YAML reads 4.10 as the number 4.1: which point it means cannot be told.
        const unsure = typeof item.point === "number" && numbers.some((id) => id !== point?.id && Number(id) === item.point);
        const where = `${c.relPath} leaves out ${said || "a point"}`;
        if (unsure) {
          notes.push(`${where}: put the number in quotes, it could be more than one point`);
          continue;
        }
        if (!point) {
          notes.push(`${where}, and the request has no such point`);
          continue;
        }
        const by = parseActor(item.by);
        const why = scalarText(item.why);
        if (by?.kind !== "human" || !why) {
          notes.push(`${where}, and ${by?.kind !== "human" ? "names no person who decided it (by: human:<id>)" : "gives no reason (why)"}: it still counts as open`);
          continue;
        }
        const at = scalarText(item.at);
        if (!leftOut.has(point.id)) leftOut.set(point.id, { by: by.raw, why, ...(at ? { at } : {}), in: c.relPath });
      }
    }
  }

  const title = typeof request.frontmatter.title === "string" ? request.frontmatter.title : undefined;
  return {
    path: requestPath,
    ...(title ? { title } : {}),
    outputs: outputConcepts.map((o) => o.relPath),
    points: points.map((p) => {
      const claims = serving.get(p.id)!;
      const held = claims.filter((x) => x.tier !== "unknown");
      const used = outs.length ? claims.filter((x) => x.takenBy.length) : claims;
      const out = leftOut.get(p.id);
      const state: PointState = used.some((x) => x.tier !== "unknown") ? "answered" : out ? "left-out" : outs.length && held.length ? "not-taken" : claims.length ? "unsupported" : "open";
      return { ...p, state, claims, ...(state === "left-out" && out ? { leftOut: out } : {}) };
    }),
    uncounted: [
      ...repeated.map((id) => `the request numbers more than one point ${id}, and only the first is counted: give the others an id of their own`),
      ...unread.map((x) => `"${x.length > 70 ? `${x.slice(0, 67).trimEnd()}...` : x}" has a bare number, which no claim can name: give it a letter (Q7) in the request's file`),
    ],
    notes: [...new Set(notes)],
  };
}

/** Points nobody answered and nobody left out on purpose. */
export const openPoints = (a: ClaimsAnswers): PointAnswer[] => a.points.filter((p) => p.state !== "answered" && p.state !== "left-out");

export function formatClaimsAnswers(a: ClaimsAnswers): string {
  const name = (p: string) => p.split("/").at(-1)!;
  const lines = [`okf claims answers ${a.path}${a.outputs.length ? ` in ${a.outputs.map(name).join(", ")}` : ""}${a.title ? ` - ${a.title}` : ""}: ${a.points.length} point(s)`];
  if (!a.points.length) {
    lines.push(
      "",
      ...a.uncounted.map((u) => `not counted: ${u}`),
      "NOTHING TO COUNT - the request has no numbered points this can read, so it cannot say whether everything was answered.",
      "Write each thing it asks as a line of its own with its number, as the request numbers it (`- **4.1** The site ...`), or give each an id with a letter in it (`- **Q1** Why ...`).",
    );
    return lines.join("\n");
  }
  const wide = Math.max(...a.points.map((p) => p.id.length));
  const clip = (s: string) => (s.length > 88 ? `${s.slice(0, 85).trimEnd()}...` : s);
  const ids = (xs: PointClaim[]) => xs.map((x) => x.id).join(", ");
  for (const p of a.points) {
    const word = p.state === "answered" ? "answered" : p.state === "left-out" ? "left out" : "OPEN";
    lines.push(`  ${p.id.padEnd(wide)}  ${word.padEnd(8)}  ${clip(p.text)}`);
    const pad = " ".repeat(wide + 14);
    if (p.state === "answered") lines.push(`${pad}${ids(a.outputs.length ? p.claims.filter((x) => x.takenBy.length) : p.claims)}`);
    else if (p.leftOut) lines.push(`${pad}by ${p.leftOut.by}${p.leftOut.at ? `, ${p.leftOut.at}` : ""}: ${p.leftOut.why}`);
    else if (p.state === "not-taken") lines.push(`${pad}${ids(p.claims.filter((x) => x.tier !== "unknown"))} would answer it, and ${a.outputs.map(name).join(", ")} does not take ${p.claims.length > 1 ? "them" : "it"}`);
    else if (p.state === "unsupported") lines.push(`${pad}${ids(p.claims)} names it, with no evidence of ours under it`);
    else lines.push(`${pad}no claim answers it`);
  }
  const count = (s: PointState) => a.points.filter((p) => p.state === s).length;
  const open = openPoints(a).length;
  if (a.uncounted.length) lines.push("", ...a.uncounted.map((u) => `not counted: ${u}`));
  if (a.notes.length) lines.push("", ...a.notes.map((n) => `note: ${n}`));
  lines.push(
    "",
    `${count("answered")} of ${a.points.length} answered, ${count("left-out")} left out on purpose, ${open} open`,
    open
      ? `FAIL - answer each open point from a claim, or have a person leave it out by name: \`${LEFT_OUT_KEY}: [{ point: "${openPoints(a)[0]!.id}", by: human:<id>, why: ... }]\` on the source entry that cites the request`
      : a.uncounted.length
        ? "CANNOT TELL - what it could count is answered, and the request has points it could not count (above)."
        : a.outputs.length
          ? "PASS - no point was missed. This reads which claim names which point; whether each one really answers it is the review step's call."
          : "EVERY POINT HAS A CLAIM, or was left out on purpose. Name the output to see whether it took them: `okf claims answers <request> <output>`.",
  );
  return lines.join("\n");
}

/** What the command exits with: 0 nothing was missed, 1 a point is open, 2 it could not tell. */
export const answersExit = (a: ClaimsAnswers): 0 | 1 | 2 => (openPoints(a).length ? 1 : !a.points.length || a.uncounted.length ? 2 : 0);
